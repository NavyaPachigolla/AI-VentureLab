# AI VentureLab — Deployment Guide (Vercel)

This guide covers deploying the `frontend/` Next.js 16 application to Vercel once your Supabase project and API keys are ready.

---

## 1. Prerequisites

- Git repository pushed to GitHub, GitLab, or Bitbucket (confirm `.env.local` is ignored and never committed).
- Active **Supabase** project (not paused).
- At least one **LLM provider API key** (Google Gemini free tier recommended).
- Optional external research connector credentials.

---

## 2. Supabase Setup & Migrations

1. Confirm your Supabase project status is **Active / Healthy** in the Supabase Dashboard.
2. In **SQL Editor** (or via Supabase CLI `supabase db push`), apply all three migrations in timestamp order:
   1. `frontend/supabase/migrations/20250815120000_create_projects_table.sql`
   2. `frontend/supabase/migrations/20260919120000_projects_user_ownership.sql`
   3. `frontend/supabase/migrations/20261229210000_create_research_tables.sql`
3. Verify RLS is **enabled** on all 5 tables (`projects`, `research_runs`, `agent_outputs`, `sources`, `reports`), with **zero** `anon`/public policies.
4. Under **Authentication → Sign In / Providers**, confirm **Email** is enabled.
5. Under **Authentication → URL Configuration**:
   - Set **Site URL** to your production origin (e.g., `https://your-app.vercel.app`).
   - Add Redirect URLs:
     - `http://localhost:3000/auth/callback`
     - `https://your-app.vercel.app/auth/callback`

---

## 3. Deploy Frontend to Vercel

1. In Vercel, click **Add New → Project** and import this repository.
2. Set **Root Directory** to `frontend`.
3. Framework Preset is automatically detected as **Next.js**.
4. Build settings (defaults work):
   - **Install Command:** `npm install`
   - **Build Command:** `npm run build`
   - **Output Directory:** `.next`
5. Add **Environment Variables** (see Section 4 below) for **Production** (and Preview if desired).
6. Click **Deploy**.

> **Note:** On Vercel's Hobby plan, Serverless Function duration limits apply. Multi-agent research runs call external APIs and 5–6 LLM requests sequentially/concurrently, so consider using fast models (e.g., `gemini-2.5-flash` or Groq Llama 3.3) and smaller `limitPerSource` values, or upgrade function timeout limits if needed.

---

## 4. Environment Variables

See `frontend/.env.example` for safe placeholder templates. Never prefix server-only secrets with `NEXT_PUBLIC_`.

### Required
| Variable | Scope | Notes |
| --- | --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | Client + Server | Exact Project URL from Supabase **Settings → API** (root URL, without `/rest/v1/`) |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Client + Server | Supabase publishable key (**never** use `service_role`) |

### LLM Provider (Required for Multi-Agent Research)
| Variable | Scope | Notes |
| --- | --- | --- |
| `LLM_PROVIDER` | Server only | `gemini` (default) or `openai_compatible` |
| `GEMINI_API_KEY` | Server only | Free tier available via Google AI Studio |
| `GEMINI_MODEL` | Server only | Optional; defaults to `gemini-2.5-flash` |
| `LLM_API_KEY` | Server only | Used when `LLM_PROVIDER=openai_compatible` (also accepts `GROQ_API_KEY` or `OPENAI_API_KEY`) |
| `LLM_BASE_URL` | Server only | Optional; defaults to `https://api.groq.com/openai/v1` |
| `LLM_MODEL` | Server only | Optional; defaults to `llama-3.3-70b-versatile` |

### Optional External Research Connectors
| Variable | Scope | Notes |
| --- | --- | --- |
| `GITHUB_TOKEN` | Server only | Optional; public GitHub search works without a key (~10 req/min). Token raises limits (~30 req/min). |
| `REDDIT_CLIENT_ID` | Server only | Required for Reddit OAuth2 discussions (app registration & API approval required) |
| `REDDIT_CLIENT_SECRET` | Server only | Required with `REDDIT_CLIENT_ID` |
| `REDDIT_USER_AGENT` | Server only | Descriptive user agent, e.g., `AI-VentureLab/0.1 (by /u/username)` |
| `PRODUCT_HUNT_API_TOKEN` | Server only | Developer Token from Product Hunt API Dashboard |
| `TAVILY_API_KEY` | Server only | Recommended web search API (free tier: 1,000 searches/month) |
| `GOOGLE_SEARCH_API_KEY` | Server only | Fallback Google Programmable Search API (100 free queries/day) |
| `GOOGLE_SEARCH_ENGINE_ID` | Server only | Required with `GOOGLE_SEARCH_API_KEY` |

*(arXiv research paper search requires **no** API key.)*

---

## 5. Production Verification Checklist

Run these checks manually after deploying and restoring Supabase:

1. **Public & Guarded Routes:**
   - `/` returns `200`
   - `/login` and `/signup` return `200`
   - `/dashboard`, `/dashboard/projects`, `/dashboard/reports`, `/dashboard/settings` redirect unauthenticated visitors to `/login?next=...`
   - `/api/projects`, `/api/research/search`, `/api/reports` return `401 AUTH_REQUIRED` when signed out
2. **Authentication:**
   - Sign up → email confirmation callback (`/auth/callback`) → lands on `/dashboard`
   - Log out → returns to `/` and blocks `/dashboard`
   - Log in → returns to `/dashboard`
3. **Project CRUD & RLS:**
   - Create, view, edit (verify no duplicate), delete (with confirmation), refresh
   - Confirm a second user cannot read, edit, delete, or run research on the first user's projects
4. **Multi-Agent Research & Reports:**
   - Click **Start Research** on a project detail page
   - Confirm `research_runs`, `agent_outputs`, `sources`, and `reports` populate in Supabase
   - Open `/dashboard/reports` and `/dashboard/reports/[reportId]` and verify clickable source links and honest `limitations`
