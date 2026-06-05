# DeepSeek V4 Pro 接入与 AI 提供商切换方案

> **状态**: 计划阶段 | **分支**: `plan/deepseek-integration-kg-optimization` | **日期**: 2026-06-01

---

## 一、背景与目标

### 1.1 现状

当前系统全部 AI 能力由**智谱 AI (ZhipuAI / GLM)** 提供，调用点分散在 3 处：

| 调用场景 | 位置 | 模型 | 流式 |
|----------|------|------|------|
| 流式聊天（SSE） | `main.py` `generate_stream()` | `glm-4` | ✅ |
| 非流式聊天 | `main.py` `POST /api/chat` | 请求参数 `model` (默认 `glm-4`) | ❌ |
| AI 资源生成 | `main.py` `ai_generate()` | `glm-4`, `temperature=0.7` | ❌ |
| Embedding 回退 | `lib/kg_query.py` `get_embedding()` | `embedding-3` | N/A |

API Key 通过环境变量 `ZHIPUAI_API_KEY` 注入，前端不感知具体模型提供商。

### 1.2 目标

在备课（Prep）流程中新增 **AI 模型切换按钮**，用户可在以下两者间自由切换：

- **智谱 GLM-4**（现有，保持兼容）
- **DeepSeek V4 Pro**（新增）

DeepSeek 模式下启用：
- **思考模式**（`thinking: { type: "enabled" }`）
- **推理深度 MAX**（`reasoning_effort: "high"`）
- **上下文窗口 1M tokens**
- 覆盖所有原本由 ZhipuAI 承担的对话、资源生成工作

### 1.3 DeepSeek API 关键信息

| 项目 | 值 |
|------|-----|
| Base URL (OpenAI 兼容) | `https://api.deepseek.com` |
| 模型名 | `deepseek-v4-pro` |
| 上下文长度 | 1M tokens |
| 最大输出 | 384K tokens |
| 思考模式 | `"thinking": {"type": "enabled"}` |
| 推理力度 | `"reasoning_effort": "high"` (可选: `minimal/low/medium/high`) |
| 计费 (输入 cache miss) | $1.74/1M tokens (75% off 至 2026/05/31, 之后 $0.435) |
| 计费 (输出) | $3.48/1M tokens (75% off 后 $0.87) |
| 并发限制 | 500 |
| API 格式 | 完全兼容 OpenAI SDK（可直接用 `openai` Python 库） |

---

## 二、后端改造方案

### 2.1 新增 AI Provider 抽象层

新建 `lib/ai_provider.py`，统一封装不同 AI 提供商的调用接口：

```python
# lib/ai_provider.py 结构设计

from abc import ABC, abstractmethod
from enum import Enum

class AIProviderType(Enum):
    ZHIPU = "zhipu"
    DEEPSEEK = "deepseek"

class ChatConfig:
    model: str
    temperature: float = 0.7
    max_tokens: int | None = None
    thinking: bool = False           # DeepSeek 思考模式
    reasoning_effort: str | None = None  # minimal/low/medium/high

class BaseAIProvider(ABC):
    @abstractmethod
    def chat_sync(self, messages: list[dict], config: ChatConfig) -> str: ...
    @abstractmethod
    def chat_stream(self, messages: list[dict], config: ChatConfig) -> Generator[str]: ...

class ZhipuProvider(BaseAIProvider):    # 封装现有 zhipuai SDK
class DeepSeekProvider(BaseAIProvider): # 使用 openai SDK，指向 api.deepseek.com

def get_provider(provider_type: AIProviderType) -> BaseAIProvider:
    """工厂函数，根据类型返回对应 provider 实例"""
```

> **依赖**: 需要在 `pyproject.toml` 的 `[project] dependencies` 中新增 `"openai>=1.0.0"`（DeepSeek 走 OpenAI 兼容接口），`dev` 组不需要。
> **消息格式**：当前 `generate_stream()` 接收 `message: str`；抽象层 `chat_stream()` 统一接收 `messages: list[dict]`。
>   ZhipuProvider 内部将单条 `message: str` 包装为 `[{"role": "user", "content": message}]`，DeepSeekProvider 直接透传已有 messages。

### 2.2 环境变量

新增文件 `.env` / `docker-compose.yml` 需添加：

```bash
# DeepSeek API (新增)
DEEPSEEK_API_KEY=sk-xxxxxxxxxxxxxxxx

# 原有 ZhipuAI 保持不变
ZHIPUAI_API_KEY=xxxxxxxxxxxxxxxx

# AI 提供商默认值（可选，默认 zhipu 保持向后兼容）
DEFAULT_AI_PROVIDER=zhipu   # 可选值: zhipu | deepseek
```

`lib/runtime_config.py` 新增：

```python
def get_deepseek_api_key() -> str: ...
def get_default_ai_provider() -> str: ...  # 从 DEFAULT_AI_PROVIDER 环境变量读取
```

### 2.3 Chat API 改造

**`POST /api/chat`** 请求体扩展：

```json
{
  "message": "...",
  "model": "glm-4",          // 保留，用于智谱模式
  "stream": true,
  "provider": "zhipu"        // 新增字段: "zhipu" | "deepseek"
}
```

> **路由规则**：`provider` 字段是路由的**唯一依据**，`model` 字段只透传给下游 API 的 `model` 参数。
> 当 `provider=deepseek` 时，无论 `model` 值是什么，都路由到 DeepSeekProvider；`model` 仅作为请求参数传给 DeepSeek API。
```

后端路由逻辑：

```python
@app.post("/api/chat")
async def chat(request: ChatRequest):
    # 如果未指定 provider，使用环境变量默认值（向后兼容）
    provider_type = AIProviderType(request.provider or get_default_ai_provider())
    provider = get_provider(provider_type)

    if request.stream:
        return StreamingResponse(
            provider.chat_stream(request.message, ...),
            media_type="text/event-stream"
        )
    else:
        return {"content": provider.chat_sync(request.message, ...)}
```

### 2.4 AI 资源生成改造

`main.py` 中 `ai_generate()` 函数改为接受 `provider` 参数：

```python
def ai_generate(prompt: str, provider_type: AIProviderType = AIProviderType.ZHIPU) -> str:
    provider = get_provider(provider_type)
    return provider.chat_sync([{"role": "user", "content": prompt}], ...)
```

调用方（`POST /api/resource/query-national-resources`）需透传 provider 参数。

### 2.5 Embedding 保持不变

当前 embedding 采用 SiliconFlow → ZhipuAI 回退链，与 LLM 对话独立。DeepSeek 目前不提供专用 Embedding 模型，**Embedding 层不做改动**。

> ⚠️ **注意**：若用户只配置 `DEEPSEEK_API_KEY` 而不配置 `SILICONFLOW_API_KEY` 和 `ZHIPUAI_API_KEY`，
>   `get_embedding()` 会因找不到可用 API Key 而报错。因此需至少保证 **SiliconFlow** 或 **ZhipuAI** 其中之一有 Key 用于 embedding。
>   建议在 `_required_env_status()` 中：当 `DEFAULT_AI_PROVIDER=deepseek` 时条件性放宽 `ZHIPUAI_API_KEY` 的必填要求，
>   改为检查 `SILICONFLOW_API_KEY or ZHIPUAI_API_KEY`。

### 2.6 DeepSeek 思考模式实现要点

DeepSeek V4 Pro 的思考模式通过 OpenAI 兼容接口调用：

```python
from openai import OpenAI

client = OpenAI(
    api_key="sk-xxx",
    base_url="https://api.deepseek.com",
)

response = client.chat.completions.create(
    model="deepseek-v4-pro",
    messages=[
        {"role": "system", "content": "You are a helpful assistant."},
        {"role": "user", "content": "..."},
    ],
    extra_body={
        "thinking": {"type": "enabled"},
    },
    # reasoning_effort 目前通过 extra_body 传递
    # 详细参数以官方最新文档为准
    stream=True,
)
```

**注意**：思考模式下响应会包含 `reasoning_content` 字段（思考链），前端展示时需区分处理。流式输出中思考内容与最终回答交替出现，前端需做 UI 适配（如折叠/展开思考过程）。

---

## 三、前端改造方案（`app2` 仓库）

> 本节涉及的所有文件均位于 **前端 `app2` 仓库**（`../app2`），与本后端仓库独立。
> 以下代码变更需在 `app2` 仓库中操作。

### 3.1 UI 变更点

在 **备课页面** (`CrossDisciplinaryPrep.tsx`) 的首步（`start` 阶段）或全局顶部工具栏中，新增 **AI 模型切换控件**：

```
┌──────────────────────────────────────────────┐
│  🧠 AI 模型：[ 智谱 GLM-4 ▾ ]              │
│                                              │
│  或                                          │
│                                              │
│  🧠 AI 模型：[⚡DeepSeek V4 Pro ▾]          │
│  ┌─────────────────────────────────────┐     │
│  │  ☑ 启用深度思考 (思考模式 MAX)      │     │
│  │  📊 上下文: 1M tokens               │     │
│  └─────────────────────────────────────┘     │
└──────────────────────────────────────────────┘
```

**具体实现**：
- 使用 Radix UI 的 `Select` 组件做下拉切换
- 选中 DeepSeek 时展示思考模式说明卡片（灰色 info box）
- 切换后状态存入 `localStorage` 的 `crossDisciplinaryPrepState` 中

### 3.2 状态管理

在 `PrepState` 类型中新增字段：

```typescript
// types/index.ts
interface PrepState {
  // ...existing fields
  aiProvider: 'zhipu' | 'deepseek';   // 当前选用的 AI 提供商
  deepseekThinking: boolean;           // DeepSeek 思考模式开关
}
```

### 3.3 API 调用适配

`lib/chat.ts` 中 `callLLM()` 函数需要透传 provider：

```typescript
// lib/chat.ts
export async function callLLM(
  model: string,
  messages: string,
  options?: {
    provider?: 'zhipu' | 'deepseek';
    stream?: boolean;
  }
): Promise<string> {
  const response = await fetch('/api/chat', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      message: messages,
      model: options?.provider === 'deepseek' ? 'deepseek-v4-pro' : model,
      stream: options?.stream ?? false,
      provider: options?.provider ?? 'zhipu',
    }),
  });
  // ...
}
```

### 3.4 思考内容展示

DeepSeek 思考模式下，流式响应可能包含思考链。前端 SSE 解析需扩展以区分：

- `reasoning_content` → 灰色斜体折叠区（思考过程）
- `content` → 正常白色文本（最终回答）

可在流式处理中检测 `[THINKING]` / `[/THINKING]` 标记或解析 JSON chunk 中的 `reasoning_content` 字段。

### 3.5 涉及修改的文件清单

| 文件（`app2` 仓库） | 改动内容 |
|------|----------|
| `src/types/index.ts` | `PrepState` 新增 `aiProvider`, `deepseekThinking` |
| `src/components/CrossDisciplinaryPrep.tsx` | 首步添加 AI 切换 UI，读取/写入 provider 状态 |
| `src/lib/chat.ts` | `callLLM()` 支持 `provider` 参数透传 |
| `src/lib/agent.ts` | 所有 agent 调用透传当前 provider |

---

## 四、兼容性 & 风险

### 4.1 向后兼容

- 默认 provider 为 `zhipu`，未配置 DeepSeek 时系统行为与当前完全一致
- 不传 `provider` 字段的旧版前端请求仍正常工作
- `ZHIPUAI_API_KEY` 依然为必填（除非 `DEFAULT_AI_PROVIDER=deepseek`）
- `_required_env_status()` 需更新：当 `DEFAULT_AI_PROVIDER=deepseek` 时改为检查 `DEEPSEEK_API_KEY` 而非 `ZHIPUAI_API_KEY`；embedding 链需要至少 `SILICONFLOW_API_KEY` 或 `ZHIPUAI_API_KEY` 之一
- `GET /ready` 的 `_build_readiness_payload()` 可补充返回当前默认 AI 提供商信息，便于前端诊断

### 4.2 风险点

| 风险 | 缓解措施 |
|------|----------|
| DeepSeek API 不稳定/限流 | 前端保留切换回智谱的能力，一键恢复 |
| 思考模式下响应格式变化 | 充分测试 SSE 解析，做好 fallback |
| 成本高于预期 | 前端展示 token 用量统计（后续迭代），先用后付 |
| `reasoning_effort` 参数 API 变动 | 关注官方文档更新，参数设计为可配置 |
| DeepSeek 对教育领域中文内容质量 | AB 对比测试，收集用户反馈 |

### 4.3 不建议做的事

- ❌ 不同时为两个提供商维护不同的 prompt 模板
- ❌ 不将 provider 切换逻辑放到每个 agent 内部——统一在 `callLLM` 入口处理
- ❌ 不修改 Embedding 链路（DeepSeek 无专用 Embedding API）

---

## 五、实施步骤（概要）

| 阶段 | 仓库 | 内容 | 预估工作量 |
|------|------|------|-----------|
| **Phase 1** | `backend` | 后端 `lib/ai_provider.py` 抽象层 + DeepSeek Provider 实现 | 1-2 天 |
| **Phase 2** | `backend` | `POST /api/chat` 改造支持 provider 切换 | 0.5 天 |
| **Phase 3** | `backend` | 资源生成 `ai_generate()` 改造 | 0.5 天 |
| **Phase 4** | `backend` | 环境变量 & 配置 (`runtime_config.py`) 更新 | 0.5 天 |
| **Phase 5** | `app2` | 前端 Prep UI 切换控件 | 1 天 |
| **Phase 6** | `app2` | 前端 SSE 思考内容解析 + UI 适配 | 1 天 |
| **Phase 7** | 联调 | 流式/非流式/思考模式/错误处理（两端配合） | 1-2 天 |
| **Phase 8** | `backend` | 更新部署配置：`docker-compose.yml`、`docker-compose.dev.yml`、`.env.example` 加入 `DEEPSEEK_API_KEY` 和 `DEFAULT_AI_PROVIDER`；更新 `AGENTS.md`、`Project.md`、`coding.md` 等源码文档对齐 | 0.5 天 |

**总计预估**: 5-7 个工作日

---

## 六、参考资料

- [DeepSeek API 官方文档](https://api-docs.deepseek.com/)
- [DeepSeek 模型与定价](https://api-docs.deepseek.com/quick_start/pricing)
- [DeepSeek Thinking Mode 说明](https://api-docs.deepseek.com/guides/thinking_mode)
- [OpenAI Python SDK](https://github.com/openai/openai-python)
- [FastAPI StreamingResponse](https://fastapi.tiangolo.com/advanced/custom-response/#streamingresponse)

