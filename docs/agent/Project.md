# Project.md

> Project-level source of truth. Keep this file readable, current, and UTF-8 encoded.

## 1. Project Positioning

This is the **frontend** for the GES (跨学科备课与案例交流) education intelligence platform. It's a React + TypeScript single-page application (SPA) built with Vite, serving:

- **跨学科备课区 (Prep)**: Multi-agent AI-powered lesson preparation workflow
- **人工智能案例展示交流区 (Cases)**: Teaching case browsing and sharing (admin only)
- **我的备课方案 (My Plans)**: Personal prep plan management
- **知识图谱全景 (Knowledge Graph)**: D3.js interactive knowledge graph visualization

The backend companion is `../backend/` (FastAPI + Python), a **separate repository**.

## 2. Architecture Overview

```
┌──────────────────────────────────────────────────────────┐
│                    App.tsx (Root)                         │
│  Navigation sidebar · Section routing · Auth lifecycle    │
├──────────────────────────────────────────────────────────┤
│  src/components/                                          │
│  ├── LoginPage.tsx           Auth & login form            │
│  ├── CrossDisciplinaryPrep.tsx  Multi-agent备课工作流     │
│  ├── MyPrepPlans.tsx        我的备课方案管理              │
│  ├── CaseShowcase.tsx       案例展示交流区 (admin)        │
│  ├── KnowledgeGraphPanorama.tsx  全景知识图谱 (D3 force) │
│  ├── KnowledgeGraph.tsx     嵌入式知识图谱 (D3 force)    │
│  ├── AgentCard.tsx           AI 智能体卡片组件            │
│  ├── EditUserDialog.tsx      编辑用户信息弹窗             │
│  └── ChangePasswordDialog.tsx 修改密码弹窗               │
├──────────────────────────────────────────────────────────┤
│  src/lib/                                                 │
│  ├── agent.ts       AI agent orchestration                │
│  ├── chat.ts        LLM API calls + prompts               │
│  ├── session.ts     Cookie-based session management       │
│  └── utils.ts       shadcn/ui utility                     │
├──────────────────────────────────────────────────────────┤
│  src/ui/ (shadcn/ui + Radix primitives)                   │
│  60+ components: button, dialog, card, tabs, select, …   │
├──────────────────────────────────────────────────────────┤
│  Data Flow                                                │
│  ┌──────────┐  /api/*    ┌──────────┐                    │
│  │  app2    │ ───proxy──→│ backend  │                    │
│  │ (Vite 3k)│ ←──JSON── │(FastAPI) │                    │
│  └──────────┘            └──────────┘                    │
└──────────────────────────────────────────────────────────┘
```

## 3. Key Control Points

| Concern | Primary Files |
|---------|--------------|
| App shell / routing | `src/App.tsx` — `activeSection` state + sidebar nav |
| User login | `src/components/LoginPage.tsx` |
| Session persistence | `src/lib/session.ts` — cookie-based |
| Multi-agent prep | `src/components/CrossDisciplinaryPrep.tsx` + `src/lib/agent.ts` |
| LLM calls | `src/lib/chat.ts` → `POST /api/chat` |
| Prep plans list | `src/components/MyPrepPlans.tsx` |
| Case showcase | `src/components/CaseShowcase.tsx` |
| Knowledge graph (full) | `src/components/KnowledgeGraphPanorama.tsx` — D3 v7 force |
| Knowledge graph (embedded) | `src/components/KnowledgeGraph.tsx` — D3 v7 force |
| UI primitives | `src/components/ui/*` — shadcn/ui + Radix |
| Static data | `src/data/cases.ts` — 6 car-themed teaching cases |
| Type definitions | `src/types/index.ts` — User, KnowledgeNode/Link, Agent, Case types |

## 4. Current Engineering Pain Points

- **Monolithic App.tsx**: All navigation, auth lifecycle, and routing in a single ~400-line file. Refactoring into React Router or a layout pattern would improve maintainability.
- **No test coverage**: Zero tests exist. Need Vitest + React Testing Library setup.
- **KG rendering performance**: D3 SVG force graph drops to 10fps with 500+ nodes. Plan to migrate to G6 Canvas/WebGL.
- **Agent prompt sprawl**: Prompts are defined as template literal functions in `chat.ts`. Growing organically — may need prompt management.
- **No loading/error boundaries**: Many API calls lack consistent loading states and error boundaries.
- **No build-time env vars**: `vite.config.ts` has no `define` for runtime configuration — all env is backend-driven.

## 5. Optimization Goals

### Engineering Goals

- Keep agent docs (`Project.md`, `Task.md`, `coding.md`, `CLAUDE.md`) readable and aligned.
- Add Vitest + React Testing Library for unit/component tests.
- Migrate KG rendering from D3 SVG to G6 Canvas/WebGL for 60fps at scale.
- Refactor App.tsx into modular routing structure.
- Add error boundaries and consistent loading states.

### Product Goals

- Stable, responsive lesson preparation workflow.
- Fast, smooth knowledge graph interaction.
- Intuitive case browsing and sharing.
- Maintainable codebase that future agents can navigate from files alone.

## 6. Upcoming Features (from plan docs)

| Plan | Doc |
|------|-----|
| DeepSeek V4 Pro integration | `docs/paln/active/DeepSeek_V4_Pro接入与AI提供商切换方案.md` |
| KG performance optimization | `docs/paln/active/知识图谱全景性能优化方案.md` |
| Curriculum KG construction tool | `docs/paln/active/课程标准知识图谱构建工具方案.md` |
| Competition phase 3 development | `docs/paln/active/比赛-赛组三完善开发计划.md` |
