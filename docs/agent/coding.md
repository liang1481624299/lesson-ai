# coding.md

> Repository-level coding and validation rules for the frontend. Read after `Project.md` and `Task.md`.

## 1. Core Principles

- Identify which subsystem you're changing before reading code (navigation/auth, 备课区, 案例展示, 知识图谱, 备课方案管理).
- Start from the component or lib file that directly controls the behavior.
- Prefer root-cause fixes over surface patches.
- Make the smallest useful change.
- Do not perform unrelated refactors.
- After the first meaningful edit, run the narrowest useful validation (browser dev console, typecheck, lint).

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

- **This is the frontend** (`app2/`). Backend is `../backend` (FastAPI + Python), a separate repository.
- All API communication goes through Vite proxy (`/api` → `localhost:8000`), configured in `vite.config.ts`.
- Never call backend APIs directly with absolute URLs — always use relative `/api/...` paths.
- Configuration is in source code (environment variables are handled post-build or via the backend).

## 3. React / TypeScript Rules

- Use functional components with hooks. No class components.
- Keep type hints for all props, state, and API responses. Define shared types in `src/types/`.
- Use the `@/` path alias for imports (e.g., `@/components/LoginPage`), configured in `vite.config.ts`.
- Use `@/lib/` for business logic (API calls, session management, agent orchestration).
- Use `@/components/ui/` for shadcn/ui primitives — do not modify these unless strictly necessary.
- Use `@/data/` for static data files (e.g., `cases.ts`).

### Component Patterns

- Page-level components go in `src/components/` (e.g., `LoginPage.tsx`, `CrossDisciplinaryPrep.tsx`).
- Navigation state is managed in `App.tsx` via `activeSection` state + `localStorage` persistence.
- Sidebar items define which sections are visible based on `user.is_admin`.
- Toast notifications use the `sonner` library (import `toast` from `sonner`).

### Session / Auth Rules

- Session is stored in a cookie (`user_session`) via `src/lib/session.ts`.
- `getSession()` / `saveSession()` / `clearSession()` are the only session access methods.
- Session validation calls `GET /api/auth/validate` via `validateSession()`.
- `LoginPage.tsx` handles login, `EditUserDialog.tsx` and `ChangePasswordDialog.tsx` handle profile management.

### AI Agent Rules

- Agent orchestration lives in `src/lib/agent.ts` — calls `src/lib/chat.ts` for LLM API requests.
- All LLM calls go through `POST /api/chat` (backend proxy), never call any LLM provider directly.
- Prompts are defined as template functions in `src/lib/chat.ts` (the `agentPrompts` object).
- Knowledge graph queries use `POST /api/kg/query` via `invokeChromaQuery()`.

### Knowledge Graph Rules

- D3.js v7 is the current KG renderer. Force simulation is configured in `KnowledgeGraphPanorama.tsx` and `KnowledgeGraph.tsx`.
- KG data comes from the backend and has types `KnowledgeNode` and `KnowledgeLink` in `src/types/`.
- For 500+ nodes, D3 SVG performance degrades — eventual migration target is `@antv/g6` Canvas/WebGL.

### Styling Rules

- **Tailwind CSS** is the styling framework. Config in `tailwind.config.js`.
- Use `class-variance-authority` (cva) and `clsx` for conditional class merging.
- shadcn/ui base components are under `src/components/ui/`. They use Radix UI primitives.
- CSS custom properties for theming are in `src/index.css`.
- Avoid inline styles unless absolutely necessary.

## 4. Testing Rules

- (Planned) Testing framework: Vitest + React Testing Library.
- Test files go in `src/__tests__/` or co-located as `*.test.tsx`.
- Mock API calls — never hit real backend services in unit tests.

## 5. Tooling Rules

- **Dev server**: `npm run dev` — Vite on port 3000.
- **Type check**: `npm run typecheck` — TypeScript via `tsc -b` (strict mode in `tsconfig.app.json`).
- **Lint**: `npm run lint` — ESLint with flat config (`eslint.config.js`).
- **Build**: `npm run build` — runs typecheck first, then Vite build.
- **Editor**: `.editorconfig` (inherited from backend conventions).
- **Docker**: `Dockerfile` at root, `deploy/compose/docker-compose.prod.yml` for production deployment.

## 6. Key API Endpoints (Backend)

All APIs are proxied through Vite. The backend (`../backend`) exposes:

| Endpoint | Purpose | Frontend Caller |
|----------|---------|----------------|
| `POST /api/chat` | LLM chat proxy | `src/lib/chat.ts` → `callLLM()` |
| `POST /api/kg/query` | Knowledge graph query | `src/lib/chat.ts` → `invokeChromaQuery()` |
| `POST /api/resource/query-national-resources` | Resource query | `src/lib/chat.ts` → `queryNationalResources()` |
| `POST /api/auth/login` | User login | `LoginPage.tsx` |
| `POST /api/auth/logout` | User logout | `App.tsx` → `logoutUser()` |
| `GET /api/auth/validate` | Session validation | `src/lib/session.ts` → `validateSession()` |
| `GET/POST/PUT/DELETE /api/plans` | Prep plans CRUD | `CrossDisciplinaryPrep.tsx`, `MyPrepPlans.tsx` |
| `GET/POST/PUT/DELETE /api/cases` | Teaching cases CRUD | `CaseShowcase.tsx` |
