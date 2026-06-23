# AGENTS.md

> AI coding agents should read this file first. Humans looking for setup or usage should read `README.md`.

## Source Of Truth

Read these files in this order before making repo-level changes:

1. `.github/copilot-instructions.md`
2. `docs/agent/Project.md`
3. `docs/agent/Task.md`
4. `docs/agent/coding.md`
5. `docs/agent/CLAUDE.md`
6. `README.md`
7. `docs/paln/` when examining plan documents for upcoming features

Use them with a clear split:

- `AGENTS.md`: quick entrypoint and mandatory rules
- `.github/copilot-instructions.md`: vexp tooling, repository layout, editing scope
- `docs/agent/Project.md`: project goals, architecture, and key control points
- `docs/agent/Task.md`: phase-based execution backlog and current status
- `docs/agent/coding.md`: repository coding conventions and validation order
- `docs/agent/CLAUDE.md`: short operational entrypoint for Claude-style agents

> **Maintenance note**: This is the single source of truth for agent document reading order. When adding or removing an agent-facing document, update this list first — no other doc maintains its own copy.

## Sub-Agent Guidance

When the active tool policy and the user permit delegation, use sub-agents for bounded sidecar work instead of manually chaining large context-gathering sessions.

Good uses:

- independent codebase questions with a precise target
- research-only tasks that do not block the immediate local step
- parallel validation of a hypothesis

Do not delegate the current blocker when your next action depends on the result. Do not let multiple agents edit the same files.

## Mandatory Rules

1. This is a **single-backend FastAPI project**. The backend lives in the repo root (`main.py` + `lib/`). Do not create unrelated sub-service directories.
2. The frontend is a separate repository at `../app2`. When tasks span both repos, clearly mark the boundary and do not silently change one to fix an issue in the other.
3. AI chat uses **ZhipuAI (GLM)** by default. All chat calls go through `POST /api/chat`. DeepSeek V4 Pro integration is planned in `docs/paln/active/DeepSeek_V4_Pro接入与AI提供商切换方案.md`.
4. Knowledge graph queries use **SiliconFlow embedding → Chroma → Neo4j**. The core flow is in `lib/kg_query.py`.
5. Embedding has a priority chain: SiliconFlow first, ZhipuAI fallback. Do not break this fallback.
6. User auth is **SQLite-backed** (`user_auth.db`) with argon2 hashing, managed in `lib/user_auth.py`.
7. MongoDB stores prep plans and teaching cases. Chroma has two instances: KG (`chroma_kg_db/`) and Resources (`chroma_excel_db/`).
8. Neo4j is optional (controlled by `NEO4J_REQUIRED` env var). Do not assume it's available unless the env var is set.
9. The project uses **uv** as the package manager. Dependencies are in `pyproject.toml`. Use `uv sync` to install.
10. Environment variables are loaded from `.env` via `python-dotenv`. `ZHIPUAI_API_KEY` is the only strictly required one.
11. Prefer the smallest useful change. Do not restructure unrelated code.
12. After the first real edit, run the narrowest validation you can. Do not batch many edits and validate only at the end.
13. Docs-only or repo-meta changes (`.editorconfig`, `AGENTS.md`, `docs/agent/Project.md`, etc.) usually do not need runtime validation unless the user explicitly asks. Runtime code changes do.
14. For project-scoped work, keep `docs/agent/Project.md`, `docs/agent/Task.md`, and `docs/agent/coding.md` aligned so the next agent session can resume from files instead of chat history.

## Quick Repo Map

- `main.py`: FastAPI application entrypoint (40+ routes)
- `lib/`: business logic modules
  - `kg_query.py`: knowledge graph query orchestration (embedding → Chroma → Neo4j)
  - `neo4j_client.py`: Neo4j connection management (lazy singleton)
  - `user_auth.py`: SQLite-backed auth with argon2 hashing
  - `runtime_config.py`: environment variable parsing with defaults
- `tests/`: unittest-based test suite
- `data/`: Neo4j semantic text JSONL data files
- `docs/`: documentation (agent docs in `docs/agent/`, plans in `docs/paln/`)
- `deploy/`: production deployment configs (compose, nginx)
- `ops/`: operational runbooks and database stacks

## Start Here For Common Tasks

### AI Chat / ZhipuAI Issues

Start with:
- `main.py`: `generate_stream()`, `POST /api/chat`, `ai_generate()`
- `lib/runtime_config.py`: `get_api_key()`, env var parsing

### Knowledge Graph Issues

Start with:
- `lib/kg_query.py`: full KG query pipeline
- `main.py`: `POST /api/kg/query`, `POST /api/kg/query/single`
- `lib/neo4j_client.py`: Neo4j driver management

### Prep Plan / MongoDB Issues

Start with:
- `main.py`: `POST /api/plans` through `DELETE /api/plans/{plan_id}`
- MongoDB connection class in `main.py` (singleton pattern)

### Auth Issues

Start with:
- `lib/user_auth.py`: `UserAuthManager`
- `main.py`: auth routes (`/api/auth/*`)
- `lib/runtime_config.py`: `get_user_auth_db_path()`


## vexp <!-- vexp v2.0.32 -->

**MANDATORY: use `run_pipeline` - do NOT grep or glob the codebase.**
vexp returns pre-indexed, graph-ranked context in a single call.

### Workflow
1. `run_pipeline` with your task description - ALWAYS FIRST (replaces all other tools)
2. Make targeted changes based on the context returned
3. `run_pipeline` again only if you need more context

### Available MCP tools
- `run_pipeline` - **PRIMARY TOOL**. Runs capsule + impact + memory in 1 call.
  Auto-detects intent. Includes file content. Example: `run_pipeline({ "task": "fix auth bug" })`
- `get_skeleton` - compact file structure
- `index_status` - indexing status
- `expand_vexp_ref` - expand V-REF placeholders in v2 output

### Agentic search
- Do NOT use built-in file search, grep, or codebase indexing - always call `run_pipeline` first
- If you spawn sub-agents or background tasks, pass them the context from `run_pipeline`
  rather than letting them search the codebase independently

### Smart Features
Intent auto-detection, hybrid ranking, session memory, auto-expanding budget.

### Multi-Repo
`run_pipeline` auto-queries all indexed repos. Use `repos: ["alias"]` to scope. Run `index_status` to see aliases.
<!-- /vexp -->