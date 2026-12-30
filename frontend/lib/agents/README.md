# Multi-Agent AI Research System (Phase 10)

Server-side, evidence-grounded orchestration of six specialized agents built on top of the Phase 9 external research connectors. Zero API keys are exposed to browser code (never prefix these env vars with `NEXT_PUBLIC_`).

## LLM Provider Configuration

Configure **one** provider on the server (`frontend/.env.local`):

### Option A — Google Gemini (Default, Recommended Free Tier)
- `LLM_PROVIDER=gemini` *(optional, default)*
- `GEMINI_API_KEY=<your-google-ai-studio-key>`
- `GEMINI_MODEL=gemini-2.5-flash` *(optional)*
- Uses the official Gemini REST endpoint (`generativelanguage.googleapis.com`). Google AI Studio provides a free tier with rate limits; paid billing applies only if you upgrade past free quotas.

### Option B — OpenAI-Compatible Provider (Groq Free Tier, OpenRouter, Ollama, OpenAI)
- `LLM_PROVIDER=openai_compatible`
- `LLM_API_KEY=<your-key>` *(also accepts `GROQ_API_KEY` or `OPENAI_API_KEY`)*
- `LLM_BASE_URL=https://api.groq.com/openai/v1` *(optional; default is Groq)*
- `LLM_MODEL=llama-3.3-70b-versatile` *(optional)*

If no API key is set, the system returns a clear `MISSING_CREDENTIALS` / `503 LLM_CONFIG_ERROR` response rather than fabricated AI output.

## Six Agents & Workflow

1. **`research_coordinator`** — creates search queries, picks Phase 9 sources, sets focus areas & per-agent guidance.
2. *(Phase 9 connectors execute concurrently via `runResearchSearch()` and deduplicate URLs into an `EvidenceRegistry` with `SRC-1`, `SRC-2`, … IDs.)*
3. **`project_existence`**, **`competitor_analysis`**, and **`user_feedback`** — run concurrently and independently on the verified evidence.
4. **`innovation`** — synthesizes upstream findings into differentiated feature recommendations.
5. **`report_generation`** — produces the final structured report separating `facts`, `analysis`, and `recommendations`, preserving verified source URLs, unavailable sources, and limitations.

## Citation & Accuracy Enforcement

- Every URL or `sourceId` returned by an LLM is verified against the Phase 9 `EvidenceRegistry`.
- Fabricated or unknown URLs are stripped and counted in `verification.droppedUnverifiedUrls`.
- Claims lacking verified sources are explicitly marked `unsupported` (for facts) or `inferred` (for analysis/recommendations).
- When a connector returns zero items (e.g., unconfigured Reddit), the corresponding agent reports `noEvidenceAvailable: true` without inventing quotes or competitors.

## API Endpoint

- **`POST /api/projects/[id]/research`**
  - Requires authenticated Supabase session (`401 AUTH_REQUIRED`).
  - Validates project UUID (`400`) and verifies project ownership via `getProjectById(id)` (`404`).
  - Optional JSON body: `{ "sources": ["github", "research_paper"], "limitPerSource": 5 }`.
  - Uses `NoOpResearchPersistence` while Supabase is paused (no writes to Phase 8 tables yet). Replace with a Supabase repository implementing `ResearchPersistenceRepository` once Phase 8 migrations are applied.
