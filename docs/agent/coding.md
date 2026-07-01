# coding.md

> Repository-level coding and validation rules. Read after `Project.md` and `Task.md`.

## 1. Core Principles

- Identify which subsystem you're changing before reading code (chat, KG, auth, plans, cases).
- Start from the file that directly controls the behavior.
- Prefer root-cause fixes over surface patches.
- Make the smallest useful change.
- Do not perform unrelated refactors.
- After the first meaningful edit, run the narrowest useful validation.

Minimum pre-edit note for agents:

```text
Subsystem:
Control plane:
Direct files:
Hypothesis:
Smallest edit:
Validation:
```

## 2. Repository Boundaries

- Backend logic stays in `main.py` and `lib/`.
- Frontend is a separate repository (`../app2`). Do not touch it from this repo.
- Configuration goes through `lib/runtime_config.py` → env vars, never hardcoded.
- Data scripts (`tools/add.py`, `tools/build_kg_chroma.py`, etc.) are one-off tools, not runtime code.

## 3. Python / FastAPI Rules

- Keep type hints where they clarify request/response or business logic.
- Use `lib/runtime_config.py` for all env var access — provide a function with a default.
- For startup-sensitive checks, wrap test setup in `with TestClient(app) as client:` so lifespan is not bypassed.
- Do not print real secrets, API keys, or database URLs to logs.
- Streaming responses use SSE format (`text/event-stream`). Non-streaming use JSON.

### Chat / AI Rules

- All ZhipuAI SDK calls go through `get_api_key()` from `lib/runtime_config.py`.
- The `POST /api/chat` endpoint is the single frontend-facing chat interface.
- `generate_stream()` handles SSE; `ai_generate()` handles non-streaming resource generation.
- New AI providers must go through the planned `lib/ai_provider.py` abstraction layer.

### KG Query Rules

- Embedding priority: SiliconFlow → ZhipuAI fallback. Never remove the fallback.
- Chroma collection names: `knowledge_graph` (nodes+relationships), `cypher_queries` (Cypher templates).
- Neo4j queries use hop-1 to hop-2 subgraph expansion around center nodes.
- Nodes are deduplicated by `id`; relationships by `(source, target, type)` tuple.

### Auth Rules

- Passwords are hashed with argon2 via `passlib`.
- Sessions have TTL (default 168 hours) enforced at query time.
- Admin status is checked on admin-only routes.

### Database Rules

- Chroma has two separate PersistentClient instances: KG (`chroma_kg_db/`) and Resource (`chroma_excel_db/`).
- MongoDB stores `prep_plans` and `teaching_cases` collections.
- Neo4j is optional. Check `is_neo4j_required()` before assuming connectivity.
- SQLite (`user_auth.db`) is the auth store. It's local-only, not shared.

## 4. Testing Rules

- Framework: `unittest` (standard library).
- Run: `uv run python -m unittest discover -s tests -p "test_*.py" -v`.
- Test files go in `tests/`, named `test_*.py`.
- Mock external services (ZhipuAI, Neo4j, MongoDB) — never hit real services in unit tests.

## 5. Tooling Rules

- **Lint**: `uvx ruff check` — focuses on bugs (F, E, W, B rules), not style.
- **Format**: `uvx ruff format` — double quotes, no config disputes.
- **Type check**: `uvx mypy` — permissive mode (ignore missing imports, skip untyped defs).
- **Pre-commit**: `.pre-commit-config.yaml` runs ruff + unittest on commit.
- **Editor**: `.editorconfig` enforces LF, UTF-8, 4-space indent.

## 6. Environment Variables

All env vars are documented in `lib/runtime_config.py`. Key ones:

| Variable | Required | Purpose |
|----------|----------|---------|
| `ZHIPUAI_API_KEY` | ✅ Yes | ZhipuAI chat + embedding fallback |
| `SILICONFLOW_API_KEY` | No | Primary embedding provider |
| `DEEPSEEK_API_KEY` | No (planned) | DeepSeek V4 Pro |
| `NEO4J_URI/USERNAME/PASSWORD` | Only if `NEO4J_REQUIRED=true` | Graph database |
| `MONGODB_URI` | No (defaults to localhost) | Prep plans + cases |
