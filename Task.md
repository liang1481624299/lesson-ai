# Task.md

> Phase backlog and current execution state. Keep this file aligned with `Project.md` and `coding.md`.

## Status Vocabulary

- `planned`: direction is known, not started.
- `active`: current priority.
- `in-progress`: partially implemented or under iteration.
- `done`: landed and integrated.
- `parked`: identified but intentionally deferred.

## Phase 0. Agent Documentation Baseline

Status: `active`

Goal: establish a file-first collaboration baseline so AI agents can navigate the project without chat history.

Delivered:

- `AGENTS.md`, `Project.md`, `Task.md`, `coding.md`, `CLAUDE.md`
- `.editorconfig`, `.pre-commit-config.yaml`
- `pyproject.toml` with ruff, mypy, pytest configs

Current tasks:

- Keep source-of-truth docs aligned after every significant change.
- Ensure new agents read `AGENTS.md` first.

## Phase 1. Development Tooling

Status: `active`

Goal: standardize linting, formatting, type checking, and pre-commit hooks.

Tasks:

- [x] Add `.editorconfig`
- [x] Configure ruff in `pyproject.toml`
- [x] Configure mypy in `pyproject.toml` (permissive start)
- [x] Configure pytest in `pyproject.toml`
- [x] Add `.pre-commit-config.yaml` (ruff + unittest)
- [x] Add dev dependencies to `pyproject.toml`
- [ ] Verify `uv sync --dev` works
- [ ] Run `pre-commit install` locally
- [ ] Fix any lint errors the new config surfaces

## Phase 2. DeepSeek V4 Pro Integration

Status: `planned`

Goal: add AI provider abstraction and DeepSeek V4 Pro support with thinking mode.

Reference: `docx/DeepSeek_V4_Pro接入与AI提供商切换方案.md`

Tasks:

- [ ] Create `lib/ai_provider.py` with `BaseAIProvider`, `ZhipuProvider`, `DeepSeekProvider`
- [ ] Add `DEEPSEEK_API_KEY` and `DEFAULT_AI_PROVIDER` env vars to `runtime_config.py`
- [ ] Refactor `POST /api/chat` to use provider abstraction
- [ ] Refactor `ai_generate()` to use provider abstraction
- [ ] Add provider switching UI to frontend (app2 repo)
- [ ] Handle DeepSeek thinking mode (reasoning_content) in SSE stream
- [ ] End-to-end testing

## Phase 3. Knowledge Graph Performance

Status: `planned`

Goal: migrate from D3 SVG to G6 Canvas/WebGL for 60fps rendering at scale.

Reference: `docx/知识图谱全景性能优化方案.md`

Tasks:

- [ ] Quick wins: alphaDecay tuning, requestAnimationFrame batching
- [ ] Install `@antv/g6` in app2 frontend
- [ ] Rewrite `KnowledgeGraphPanorama.tsx` with G6 Canvas
- [ ] Rewrite `KnowledgeGraph.tsx` (embedded) with G6 Canvas
- [ ] Enable G6 WebGL renderer for 500+ node graphs
- [ ] Add LOD strategy (zoom-level detail)
- [ ] Optimize backend KG query (connection pooling, caching)

## Phase 4. Code Quality

Status: `planned`

Goal: improve test coverage and type safety.

Tasks:

- [ ] Add tests for `POST /api/chat` (mock ZhipuAI)
- [ ] Add tests for `lib/kg_query.py` key functions
- [ ] Add tests for `POST /api/kg/query`
- [ ] Gradually increase mypy strictness
- [ ] Split `main.py` into FastAPI routers
