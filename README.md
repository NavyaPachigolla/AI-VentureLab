# AI VentureLab

AI-Powered Multi-Agent Startup & Project Research Assistant built with **Next.js 16 (App Router, Turbopack)**, **React 19**, **TypeScript**, **Tailwind CSS 4**, and **Supabase**.

## Features Implemented (Phases 1–11)

- **Landing Page (`/`)**: Responsive marketing site with dark/light mode and auth-aware navigation.
- **Authentication (`/login`, `/signup`, `/auth/callback`)**: Email/password signup, login, email confirmation callback, logout, and middleware-enforced route protection.
- **Project CRUD (`/dashboard`, `/dashboard/projects`, `/dashboard/projects/new`, `/dashboard/projects/[id]`, `/dashboard/projects/[id]/edit`)**:
  - 5-step wizard reused for both creating and editing projects (**Idea → Problem → Users → Research → Review**).
  - Full `GET`/`POST /api/projects` and `GET`/`PATCH`/`DELETE /api/projects/[id]` APIs with UUID/payload validation and per-user ownership checks.
  - Native `<dialog>` delete confirmation modal.
  - Real dashboard statistics, recent activity, and validation overview computed from Supabase (no hardcoded demo stats).
- **Research Database Schema & RLS (`frontend/supabase/migrations/`)**:
  - `public.projects` (ownership + RLS)
  - `public.research_runs`, `public.agent_outputs`, `public.sources`, `public.reports` (Phase 8 migration with composite FKs, constraints, indexes, and 16 user-scoped RLS policies).
- **External Research Source Connectors (Phase 9 — `frontend/lib/research/`)**:
  - GitHub REST API, arXiv Atom API, Reddit OAuth2 API, Product Hunt GraphQL v2, and Web Search (Tavily / Google Custom Search).
  - Normalized source format, request timeouts, rate-limit handling, URL sanitization, deduplication, and `POST /api/research/search`.
- **Six-Agent AI System (Phase 10 — `frontend/lib/agents/`)**:
  - `research_coordinator`, `project_existence`, `competitor_analysis`, `user_feedback`, `innovation`, and `report_generation`.
  - Configurable server-side LLM layer (Google Gemini free tier default or any OpenAI-compatible provider such as Groq).
  - Strict citation verification stripping unverified/hallucinated URLs and marking unsupported claims honestly.
- **Execution UI, Progress, History & Reports (Phase 11)**:
  - **Start Research** runner on `/dashboard/projects/[id]` with live 6-agent status polling, duplicate-run protection (`409`), research history list, and 11-section responsive report dashboard (`/dashboard/reports` & `/dashboard/reports/[reportId]`).
  - `SupabaseResearchPersistence` using only the authenticated user's client (never a service-role key).

## Quick Start

```bash
cd frontend
npm install
cp .env.example .env.local
# Edit .env.local with your own Supabase URL, publishable key, and LLM API key
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

## Scripts (run inside `frontend/`)

| Command | Description |
| --- | --- |
| `npm run dev` | Start Next.js development server on port 3000 |
| `npm run build` | Build for production & run TypeScript checks |
| `npm run start` | Run compiled production build |
| `npm run lint` | Run ESLint |
| `npm run test:research` | Run mocked Phase 9 connector tests (13 tests) |
| `npm run test:agents` | Run mocked Phase 10 multi-agent tests (10 tests) |
| `npm run test:runs` | Run mocked Phase 11 persistence & run tests (6 tests) |

> **Tip:** Stop `npm run dev` before running `npm run build` in the same `frontend/` directory so `.next/` manifests do not collide.

## Documentation

- **Deployment & Environment Variables:** [DEPLOYMENT.md](./DEPLOYMENT.md)
- **External Research Connectors:** [frontend/lib/research/README.md](./frontend/lib/research/README.md)
- **Multi-Agent AI Architecture:** [frontend/lib/agents/README.md](./frontend/lib/agents/README.md)

## Security Notes

- Row Level Security (RLS) is enforced on all Supabase tables via `auth.uid()`.
- Anonymous access (`anon`) is revoked on all project and research tables.
- Never commit `frontend/.env.local`, use `service_role` keys in frontend code, or prefix server API keys with `NEXT_PUBLIC_`.
