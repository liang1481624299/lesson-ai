# CLAUDE.md

你正在 GES 教育智能平台**前端**仓库（app2）中工作。先对齐文档，再开始改代码。

## 阅读顺序

阅读顺序和文档定位见 `AGENTS.md → Source Of Truth`。

## 最短执行路径

1. 确认问题属于哪个子系统（导航/侧栏 / 备课区 / 案例展示 / 知识图谱 / 认证）。
2. 只读取足够形成一个局部假设的上下文。
3. 从直接控制行为的文件开始做最小改动。
4. 第一处有效修改后立刻做最窄验证。
5. 若任务跨多个步骤，先读 `docs/paln/active/` 下对应的 plan 文档，确认不偏离已定方向。

## 读代码省钱策略

- 已知目标文件 → `read_file` 直接读（最省 token）
- 不确定文件 → `grep_search` 关键词搜索
- 完全不知道从哪下手 → 再用 `run_pipeline` 全量探索
- 同会话内重复读取的信息 → 用 `memory` 工具存下来，下次直接 view

## Debug 强制模板

调试或排障任务必须先写出：

```text
Subsystem:
Control plane:
Direct files:
Hypothesis:
Smallest edit:
Validation:
```

## 善用子代理

把研究、搜索、读文件等任务委托给子代理（`runSubagent` / `Explore` agent），能大幅节约主会话 Token。多个子代理可并行执行。

## 强约束

- **后端是独立仓库**（`../backend`），不要改动后端代码除非明确说跨仓库任务。
- 不要把真实 API Key、密码、令牌写入仓库。
- 所有 API 调用走 Vite proxy（`/api` → `localhost:8000`），前端不直接访问后端端口。
- 知识图谱 D3 渲染关注性能——500+ 节点时 D3 SVG 会掉帧，优先考虑 G6 Canvas 迁移方案。
- 不要移除 localStorage 会话持久化逻辑——这是前端用户状态的核心机制。
- shadcn/ui 组件在 `src/components/ui/` 下，不要手动修改 UI 基座组件除非必须。

## 常用命令

### 安装依赖

```powershell
npm install
```

### 启动开发服务器

```powershell
npm run dev
```

> 开发服务器运行在 `http://localhost:3000`，API 请求代理到 `http://localhost:8000`。

### 类型检查

```powershell
npm run typecheck
```

### 构建

```powershell
npm run build
```

### Lint 检查

```powershell
npm run lint
```
