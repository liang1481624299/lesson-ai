# SSE 流式响应长连接保活方案

> 2026-06-30 | 状态: 方案设计中，尚未实施

## 背景问题

当前 `POST /api/chat` 流式端点存在**前端超时早于 LLM 首 Token 到达**的问题：

```
时间轴:
  0s  ── 前端发起 POST /api/chat (fetchWithTimeout=30s)
  0s  ── 后端接收请求，调用 ZhipuAI SDK
  ...
  5s  ── LLM API 建立连接成功
  ...
 15s  ── LLM 仍在处理长 prompt（如含 KG 上下文的备课 prompt）
  ...
 30s  ── 前端 fetchWithTimeout 超时 → AbortError → 请求被取消
  ...
 35s  ── 后端 LLM 返回第一 chunk（但连接已断开，客户端收不到）
```

**核心矛盾**: 前端 `fetchWithTimeout` 需要收到**任意字节**来维持连接（Reset idle timer），但后端的 `generate_stream()` 在 LLM 返回首 Token 之前不会 yield 任何数据，存在 5-30+ 秒的"静默期"。

---

## 开源项目调研

### 模式一：SSE 注释心跳（最轻量，推荐）

**代表项目**: Ollama API、Vercel AI SDK、Open WebUI

**机制**: 在 SSE 流中定期发送注释行 `: heartbeat\n\n`，SSE 规范定义 `:` 开头的行是注释，客户端解析器会忽略，但能重置 TCP/HTTP 层面的空闲超时。

```
data: {"token": "你好"}    ← 正常内容

:                          ← 心跳注释（客户端不可见，仅 keepalive）

data: {"token": "世界"}    ← 正常内容
```

**Ollama 源码参考**:
- `ollama/server/routes.go`: 在 `GenerateHandler` 中，每 5 秒发送一次 `: \n` 作为 keepalive
- 使用 `time.Ticker` 在 goroutine 中定时发送

**Vercel AI SDK 参考**:
- `packages/core/core/generate-text/stream-text.ts`: 使用 `ReadableStream` controller 每 15 秒 enqueue 一个空 `Uint8Array` 

### 模式二：命名事件状态机

**代表项目**: LangChain LangServe、Dify

**机制**: 使用 SSE 的 `event:` 字段区分不同阶段，发送带状态信息的结构化事件。

```
event: status
data: {"phase": "thinking", "message": "正在分析您的问题..."}

event: token
data: {"content": "你好"}

event: status
data: {"phase": "done"}
```

**优势**: 前端可以展示具体状态（如 "正在搜索知识图谱..."）；
**劣势**: 需要前端配合解析 `event:` 字段，改动较大。

### 模式三：后台任务 + asyncio

**代表项目**: FastAPI 官方 SSE 示例、sse-starlette

**机制**: 使用 `asyncio.create_task()` 创建后台协程定期向 `asyncio.Queue` 推送心跳，主协程同时等待 LLM chunk 和 heartbeat。

```python
async def generate_with_heartbeat(message):
    queue = asyncio.Queue()
    
    async def heartbeat():
        while True:
            await asyncio.sleep(5)
            await queue.put(": heartbeat\n\n")
    
    async def stream_llm():
        response = client.chat.completions.create(stream=True, ...)
        for chunk in response:
            await queue.put(f"data: {chunk}\n\n")
        await queue.put("data: [DONE]\n\n")
    
    # 启动后台心跳
    heartbeat_task = asyncio.create_task(heartbeat())
    llm_task = asyncio.create_task(stream_llm())
    
    # 主循环：消费 queue
    while not llm_task.done():
        item = await asyncio.wait_for(queue.get(), timeout=10)
        yield item
    
    heartbeat_task.cancel()
```

**优势**: FastAPI `StreamingResponse` 原生支持 async generator；
**劣势**: 引入 `asyncio.Queue` 和 task 管理，复杂度增加。

### 模式四：Nginx / 反向代理层超时

**代表项目**: 生产部署的通用方案

**机制**: 不在应用层处理，而是在 Nginx 配置中增加 `proxy_read_timeout`。

```nginx
location /api/chat {
    proxy_read_timeout 120s;   # LLM 最长等 120 秒
    proxy_buffering off;       # SSE 需关闭缓冲
    chunked_transfer_encoding on;
}
```

**优势**: 零代码改动；
**劣势**: 仅解决反向代理层的超时，不解决浏览器/前端 fetch 超时。

### 对比总结

| 方案 | 改动量 | 前端感知 | 可靠性 | 推荐度 |
|------|:---:|------|:---:|:---:|
| SSE 注释心跳 | 小 | 无 | 高 | ⭐⭐⭐⭐⭐ |
| 命名事件状态机 | 中 | 需配合 | 高 | ⭐⭐⭐ |
| asyncio Queue | 大 | 无 | 高 | ⭐⭐⭐ |
| Nginx 超时 | 零 | 无 | 中（不解决前端超时） | ⭐⭐ |

---

## 推荐方案：SSE 注释心跳 + 状态事件

结合模式一和模式二的优点，分两阶段实施：

### 第一阶段（最小可行）：SSE 心跳注释

**改动范围**: `main.py` — `generate_stream()` 函数

**方案**:
1. 在函数开头立即 yield 一个 SSE 注释（让前端知道连接建立）
2. 使用 `threading.Timer` 或生成器包装，每 8 秒 yield 一个 `: heartbeat\n\n`
3. LLM 返回 chunk 时正常 yield `data:` 行

**伪代码**:
```python
import threading, time

def generate_stream(message, model="glm-4"):
    yield ": connected\n\n"  # 立即发送，重置前端空闲计时器
    
    last_heartbeat = [time.time()]
    heartbeat_interval = 8  # 秒
    
    try:
        api_key = get_api_key()
        client = ZhipuAI(api_key=api_key, timeout=120.0)
        
        response = client.chat.completions.create(
            model=model,
            messages=[{"role": "user", "content": message}],
            stream=True,
        )
        
        for chunk in response:
            now = time.time()
            if now - last_heartbeat[0] >= heartbeat_interval:
                yield ": heartbeat\n\n"
                last_heartbeat[0] = now
            
            if chunk.choices[0].delta.content:
                content = chunk.choices[0].delta.content
                yield f"data: {content}\n\n"
                last_heartbeat[0] = time.time()  # 有内容时重置心跳
        
        yield "data: [DONE]\n\n"
    except Exception as e:
        print(f"[SSE] 流式响应异常: {e}", flush=True)
        yield "data: [ERROR] 服务内部错误，请稍后重试\n\n"
```

**关键点**:
- `: connected\n\n` 在第 0 秒就发送，前端立即收到响应
- 每 8 秒发送 `: heartbeat\n\n`，比前端 30s 超时安全得多
- 心跳仅在无实际 chunk 时才发送（避免冗余）
- chunk 到达后重置心跳计时器

### 第二阶段（体验优化）：带状态的事件

在第一阶段稳定后，可以增加状态事件让前端展示进度：

```
event: status
data: {"phase": "embedding", "message": "正在进行语义分析..."}

event: status  
data: {"phase": "searching", "message": "检索知识图谱..."}

event: status
data: {"phase": "generating", "message": "正在生成回复..."}

data: 摩擦力是...

data: [DONE]
```

---

## 实施计划

### Step 1: 修改 `generate_stream()` 添加心跳

- [ ] 在 `main.py` `generate_stream()` 开头发送 `: connected\n\n`
- [ ] 在 LLM chunk 迭代循环中插入周期性 `: heartbeat\n\n`
- [ ] 确保 chunk 到达后不发送多余心跳

### Step 2: 同时调整前端超时（配合措施）

虽然后端心跳解决了大部分问题，但前端 `fetchWithTimeout` 的 30s 默认值对 LLM 仍偏短。建议在后端心跳方案实施后，将 `callLLM` 的超时调至 120s 作为保险。

- [ ] `src/lib/chat.ts`: `callLLM` 调用 `fetchWithTimeout` 时传入 `120000`

### Step 3: （可选）状态事件

- [ ] 定义 SSE 事件类型（status / token / error）
- [ ] 前端适配 `event:` 字段解析

### Step 4: 验证

- [ ] 启动完整服务栈
- [ ] 发送长 prompt（含 KG 上下文）
- [ ] 确认 30s+ 不超时，LLM 正常流式返回
- [ ] 确认 `: heartbeat\n\n` 不干扰现有前端 SSE 解析

---

## 风险评估

| 风险 | 等级 | 缓解 |
|------|:---:|------|
| 心跳行被前端误解析 | 低 | SSE 规范明确 `:` 行是注释，主流浏览器 EventSource 跳过 |
| 心跳频率过高消耗带宽 | 低 | 8s/次，每行~15 bytes，几乎可忽略 |
| LLM 迟迟不返回首 Token | 中 | 心跳只是延缓超时，若 LLM 真的卡死仍需 ZhipuAI SDK timeout 兜底 |
