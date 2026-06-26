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

- `Project.md`, `Task.md`, `coding.md`, `CLAUDE.md`
- `.editorconfig` (inherited from backend conventions)

Current tasks:

- Keep source-of-truth docs aligned after every significant change.
- Ensure new agents read `Project.md` first.

## Phase 1. Development Tooling

Status: `active`

Goal: standardize TypeScript type checking, ESLint, and build pipeline.

Tasks:

- [x] Configure Vite + React + TypeScript
- [x] Configure path alias (`@/` → `src/`)
- [x] Configure ESLint flat config (`eslint.config.js`)
- [x] Configure `npm run typecheck` (tsc -b)
- [x] Configure `npm run build` (typecheck + vite build)
- [ ] Add pre-commit hooks (lint-staged + husky)
- [ ] Set up Vitest + React Testing Library

## Phase 2. DeepSeek V4 Pro / AI Provider Switching UI

Status: `planned`

Goal: add provider switching UI in the frontend to support DeepSeek V4 Pro.

Reference: `docs/paln/active/DeepSeek_V4_Pro接入与AI提供商切换方案.md`

Tasks:

- [ ] Add provider selector component (ZhipuAI / DeepSeek toggle)
- [ ] Send provider choice in `POST /api/chat` request body
- [ ] Handle DeepSeek thinking mode (`reasoning_content`) in SSE stream display
- [ ] Show thinking/reasoning UI state in chat interface
- [ ] End-to-end testing with both providers

## Phase 3. Knowledge Graph Performance

Status: `planned`

Goal: migrate from D3 SVG to G6 Canvas/WebGL for 60fps rendering at scale.

Reference: `docs/paln/active/知识图谱全景性能优化方案.md`

Tasks:

- [ ] Quick wins: alphaDecay tuning, requestAnimationFrame batching
- [ ] Install `@antv/g6` in frontend
- [ ] Rewrite `KnowledgeGraphPanorama.tsx` with G6 Canvas
- [ ] Rewrite `KnowledgeGraph.tsx` (embedded) with G6 Canvas
- [ ] Enable G6 WebGL renderer for 500+ node graphs
- [ ] Add LOD strategy (zoom-level detail)
- [ ] Coordinate backend KG query optimizations

## Phase 4. Competition — 赛组三数字课程智能体

Status: `planned`

Goal: competition feature delivery across both repos. Backend plan is at `../backend/docs/临时文件夹/比赛-赛组三完善开发计划.md`.

Reference: `docs/paln/active/比赛-赛组三完善开发计划.md`

### 4a. Knowledge Graph Panorama + Learning Path (P1-P2)

- [ ] Replace `public/` JSON with new curriculum D3 JSON (信息科技课标 or 语文课标 Plan B)
- [ ] Rewrite `KnowledgeGraphPanorama.tsx`: D3 SVG → G6 Canvas (`@antv/g6`)
- [ ] Add learning-path UI: start/end node picker → `POST /api/kg/learning-path` → highlight path
- [ ] Rewrite `KnowledgeGraph.tsx` (embedded): D3 SVG → G6 Canvas

### 4b. Demo Mode — bypass auth (P3)

- [ ] Create `.env` with `VITE_DEMO_MODE=true`
- [ ] `src/App.tsx` `useEffect`: add demo branch to skip login gate
- [ ] `src/lib/session.ts` `getSession()`: return mock session when demo mode

### 4c. Dependency

- [ ] `package.json`: add `"@antv/g6": "^5.x"`

### Files NOT changed (reused as-is)

- `CrossDisciplinaryPrep.tsx`, `LoginPage.tsx`, `MyPrepPlans.tsx`, `CaseShowcase.tsx`
- `lib/agent.ts`, `lib/chat.ts`

### Backend coordination (in `../backend/`)

- `lib/kg_query.py`: + `find_learning_path()` + route
- `.env`: + `DEMO_MODE=true`
- `lib/runtime_config.py`: + `is_demo_mode()`
- `main.py`: plans demo bypass + `StaticFiles` mount
- `static/`: `npm run build` output copied here

## Phase 5. Code Quality

Status: `planned`

Goal: add test coverage, error boundaries, and loading states.

Tasks:

- [ ] Set up Vitest + React Testing Library
- [ ] Add tests for `src/lib/session.ts`
- [ ] Add tests for `src/lib/chat.ts` (mock API)
- [ ] Add tests for `src/lib/agent.ts` key flows
- [ ] Add error boundaries for each major section
- [ ] Add consistent loading/skeleton states
- [ ] Refactor `App.tsx` sidebar/nav into modular structure
