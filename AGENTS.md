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

1. This is a **single-page React + TypeScript frontend project** built with Vite. The frontend lives in this repo (`app2/`). Do not create unrelated sub-app directories.
2. The **backend is a separate repository** at `../backend` (FastAPI + Python). When tasks span both repos, clearly mark the boundary and do not silently change one to fix an issue in the other.
3. All API calls go through Vite proxy (`/api` → `localhost:8000`). Never call backend APIs directly with absolute URLs.
4. AI chat uses **ZhipuAI (GLM)** by default via the backend proxy at `POST /api/chat`. DeepSeek V4 Pro integration is planned in `docs/paln/active/DeepSeek_V4_Pro接入与AI提供商切换方案.md`.
5. Knowledge graph rendering uses **D3.js v7** force simulation. Migration to `@antv/g6` (Canvas/WebGL) is planned — see `docs/paln/active/知识图谱全景性能优化方案.md`.
6. User session is **cookie-based** (`user_session`), managed in `src/lib/session.ts`. Session validation calls `GET /api/auth/validate`.
7. The UI uses **Tailwind CSS** with **shadcn/ui** primitives (Radix UI). Base components in `src/components/ui/` should not be modified unless strictly necessary.
8. The project uses **npm** as the package manager. Use `npm install` to install dependencies, `npm run dev` to develop.
9. Prefer the **smallest useful change**. Do not restructure unrelated code.
10. After the first real edit, run the **narrowest validation** you can (typecheck, lint, dev console). Do not batch many edits and validate only at the end.
11. Docs-only or repo-meta changes (`.editorconfig`, `AGENTS.md`, `docs/agent/Project.md`, etc.) usually do not need runtime validation unless the user explicitly asks. Runtime code changes do.
12. For project-scoped work, keep `docs/agent/Project.md`, `docs/agent/Task.md`, and `docs/agent/coding.md` aligned so the next agent session can resume from files instead of chat history.

## Quick Repo Map

- `src/App.tsx`: Root application shell (navigation sidebar, section routing, auth lifecycle)
- `src/components/`: Page-level components
  - `LoginPage.tsx`: Auth and login form
  - `CrossDisciplinaryPrep.tsx`: Multi-agent lesson preparation workflow
  - `MyPrepPlans.tsx`: Personal prep plan management
  - `CaseShowcase.tsx`: Teaching case showcase (admin only)
  - `KnowledgeGraphPanorama.tsx`: Full knowledge graph (D3 force)
  - `KnowledgeGraph.tsx`: Embedded knowledge graph (D3 force)
  - `AgentCard.tsx`: AI agent card component
- `src/lib/`: Business logic
  - `agent.ts`: AI agent orchestration
  - `chat.ts`: LLM API calls and prompt templates
  - `session.ts`: Cookie-based session management
  - `utils.ts`: shadcn/ui utility (cn function)
- `src/components/ui/`: 60+ shadcn/ui primitives (unchanged base components)
- `src/types/`: TypeScript type definitions
- `src/data/`: Static data files (e.g., teaching cases)
- `docs/`: Documentation (agent docs in `docs/agent/`, plans in `docs/paln/active/`)
- `deploy/`: Production deployment configs (compose, nginx)

## Start Here For Common Tasks

### Layout / Navigation Issues

Start with:
- `src/App.tsx`: `activeSection` state, sidebar rendering, auth lifecycle
- `src/components/ui/`: sidebar, sheet, navigation-menu for UI primitives

### AI Chat / Agent Issues

Start with:
- `src/lib/agent.ts`: agent orchestration flow
- `src/lib/chat.ts`: `callLLM()`, `invokeChromaQuery()`, prompt templates
- `src/components/CrossDisciplinaryPrep.tsx`: multi-agent UI

### Knowledge Graph Issues

Start with:
- `src/components/KnowledgeGraphPanorama.tsx`: full-page KG rendering
- `src/components/KnowledgeGraph.tsx`: embedded KG rendering
- `src/lib/chat.ts`: `invokeChromaQuery()` for data fetching
- `src/types/index.ts`: `KnowledgeNode`, `KnowledgeLink` types

### Auth / Login Issues

Start with:
- `src/components/LoginPage.tsx`: login form UI
- `src/lib/session.ts`: session persistence and validation
- `src/components/EditUserDialog.tsx`, `ChangePasswordDialog.tsx`: profile management

### Prep Plan Issues

Start with:
- `src/components/CrossDisciplinaryPrep.tsx`: prep workflow
- `src/components/MyPrepPlans.tsx`: plan list management

### Case Showcase Issues

Start with:
- `src/components/CaseShowcase.tsx`: case browsing and sharing
- `src/data/cases.ts`: static case data

## vexp <!-- vexp v2.0.33 -->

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
