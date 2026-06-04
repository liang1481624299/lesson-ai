# Project.md

> Project-level source of truth. Keep this file readable, current, and UTF-8 encoded.

## 1. Project Positioning

This is the **backend** for the GES (跨学科备课与案例交流) education intelligence platform. It's a single FastAPI monolith serving:

- AI-powered lesson preparation (备课) with multi-agent orchestration
- Knowledge graph visualization and semantic search
- Teaching case sharing and collaboration
- User authentication and session management

The frontend companion is `app2/` (React + TypeScript + Vite + D3.js), a **separate repository**.

## 2. Architecture Overview

```
┌─────────────────────────────────────────────────────┐
│                    FastAPI (main.py)                 │
│  40+ routes: chat, kg, auth, plans, cases, chroma    │
├─────────────────────────────────────────────────────┤
│  lib/                                                │
│  ├── kg_query.py      KG embedding+Chroma+Neo4j      │
│  ├── neo4j_client.py  Neo4j connection (lazy)        │
│  ├── user_auth.py     SQLite + argon2                │
│  └── runtime_config.py  Env parsing + defaults       │
├─────────────────────────────────────────────────────┤
│  Data Stores                                        │
│  ├── Chroma (kg_db)   Vector embeddings              │
│  ├── Chroma (excel_db) Resource embeddings           │
│  ├── Neo4j            Graph relationships            │
│  ├── MongoDB          Prep plans + cases             │
│  └── SQLite           User auth + sessions           │
└─────────────────────────────────────────────────────┘
```

## 3. Key Control Points

| Concern | Primary Files |
|---------|--------------|
| AI Chat (ZhipuAI) | `main.py` lines 320-485 (`generate_stream()`, `POST /api/chat`) |
| AI Resource Gen | `main.py` `ai_generate()` + `POST /api/resource/query-national-resources` |
| KG Query Pipeline | `lib/kg_query.py` → `query_knowledge_graph()` |
| Embedding | `lib/kg_query.py` → `get_embedding()` (SiliconFlow → ZhipuAI) |
| User Auth | `lib/user_auth.py` → `UserAuthManager` |
| Prep Plans CRUD | `main.py` → `POST/GET/PUT/DELETE /api/plans` |
| Teaching Cases | `main.py` → `GET/POST/PUT/DELETE /api/cases` |
| Health/Readiness | `GET /health`, `GET /ready` |

## 4. Current Engineering Pain Points

- **Monolithic main.py**: All 40+ routes in a single file. Refactoring into routers would improve maintainability but is not urgent.
- **No AI provider abstraction**: ZhipuAI is hardcoded in 3 places. The `docx/` DeepSeek plan addresses this.
- **KG rendering performance**: D3 SVG force graph drops to 10fps with 500+ nodes. The `docx/` KG optimization plan addresses this.
- **No type checking**: mypy is not configured. Adding it with the loosest settings is a low-cost safety net.
- **Test coverage is thin**: Only 2 test files (`test_runtime_config.py`, `test_user_auth.py`). Core chat and KG paths have no tests.

## 5. Optimization Goals

### Engineering Goals

- Keep agent docs (`AGENTS.md`, `Project.md`, `Task.md`, `coding.md`, `CLAUDE.md`) readable and aligned.
- Add type checking and linting to CI for early bug detection.
- Abstract AI providers so switching from ZhipuAI to DeepSeek is a config change, not a code rewrite.
- Migrate KG rendering from D3 SVG to G6 Canvas/WebGL for 60fps at scale.

### Product Goals

- Stable, fast lesson preparation workflow.
- High-performance knowledge graph visualization.
- Reliable AI chat with provider fallback.
- Maintainable codebase that future agents can navigate from files alone.

## 6. Upcoming Features (from plan docs)

| Plan | Doc | Branch |
|------|-----|--------|
| DeepSeek V4 Pro integration | `docx/DeepSeek_V4_Pro接入与AI提供商切换方案.md` | `plan/deepseek-integration-kg-optimization` |
| KG performance optimization | `docx/知识图谱全景性能优化方案.md` | `plan/deepseek-integration-kg-optimization` |
