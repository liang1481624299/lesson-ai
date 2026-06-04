# CLAUDE.md

你正在 GES 教育智能平台后端仓库中工作。先对齐文档，再开始改代码。

## 阅读顺序

阅读顺序和文档定位见 `AGENTS.md → Source Of Truth`。

## 最短执行路径

1. 确认问题属于哪个子系统（聊天 / 知识图谱 / 认证 / 备课方案 / 教学案例）。
2. 只读取足够形成一个局部假设的上下文。
3. 从直接控制行为的文件开始做最小改动。
4. 第一处有效修改后立刻做最窄验证。
5. 若任务跨多个步骤，先读 `docx/` 下对应的 plan 文档，确认不偏离已定方向。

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

- 不要动前端（`../app2`）除非明确说跨仓库任务。
- 不要把真实 API Key、密码、数据库连接串写入仓库。
- 不要移除 embedding 的 ZhipuAI 回退链——SiliconFlow 是主选，ZhipuAI 是保底。
- 不要假设 Neo4j 一定可用，先查 `NEO4J_REQUIRED` env var。
- 不用改环境变量就先不动 `.env` 和 `runtime_config.py`。
- 新增 AI 提供商不直接改 `main.py`，走计划的 `lib/ai_provider.py` 抽象层。

## 常用命令

### 安装依赖

```powershell
uv sync
```

### 运行后端

```powershell
uv run uvicorn main:app --host 127.0.0.1 --port 8000
```

### 运行测试

```powershell
uv run python -m unittest discover -s tests -p "test_*.py" -v
```

### Lint 检查

```powershell
uvx ruff check main.py lib/ tests/
```

### 类型检查

```powershell
uvx mypy main.py lib/ --ignore-missing-imports
```
