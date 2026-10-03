# AI VentureLab

Multi-Agent AI Startup Research, Validation & Product Planning Platform.

## Technology Stack

- **Next.js** 16 (App Router)
- **React** 19
- **TypeScript** 5
- **Tailwind CSS** 4
- **shadcn/ui** (base-nova)
- **Supabase** (PostgreSQL persistence and Auth)

## Current Phase

**Phase 6 — Supabase Authentication** — email/password auth, protected dashboard routes, and per-user project ownership.

## Environment Variables

Copy `.env.example` to `.env.local` and set:

- `NEXT_PUBLIC_SUPABASE_URL`
- `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`

Use only the Supabase publishable key in the frontend. Never commit real credentials or the service-role key.

## Database Migrations

SQL migrations live in `supabase/migrations/`. Apply them in the Supabase SQL editor (or CLI) in timestamp order before using persistence and auth-scoped projects.

Phase 6 ownership policies are in `20260919120000_projects_user_ownership.sql`.

## Authentication

Enable Email authentication in the Supabase dashboard. Add these Redirect URLs:

- `http://localhost:3000/auth/callback`
- your production origin + `/auth/callback`

Set the Site URL to your app origin. Email confirmation is supported: after signup, users must confirm before signing in unless confirmation is disabled in the dashboard.

## Local Development

From the `frontend` directory:

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) in your browser.
