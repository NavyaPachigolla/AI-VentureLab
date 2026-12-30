# External Research Connectors (Phase 9)

Server-side connectors that collect real, normalized evidence from official public APIs. No HTML scraping is used, and no API keys are exposed to browser code (never prefix these variables with `NEXT_PUBLIC_`).

## Connector Status & Environment Variables

| Source key | Provider | Credentials required? | Server-side env vars | Free tier / access notes |
| --- | --- | --- | --- | --- |
| `github` | GitHub REST Search API (`api.github.com`) | Optional | `GITHUB_TOKEN` (optional) | Public search works without a key (~10 req/min). A fine-grained/classic read-only token increases limits (~30 req/min). |
| `research_paper` | arXiv Atom API (`export.arxiv.org`) | No | None | Public, free academic API. Respect rate limits (avoid rapid burst polling). |
| `reddit` | Reddit OAuth2 API (`oauth.reddit.com`) | **Yes** | `REDDIT_CLIENT_ID`, `REDDIT_CLIENT_SECRET`, `REDDIT_USER_AGENT` | Register an app at `https://www.reddit.com/prefs/apps`. Reddit requires API approval for commercial/automated apps and a descriptive `User-Agent` (e.g., `AI-VentureLab/0.1 (by /u/yourname)`). |
| `product_hunt` | Product Hunt GraphQL API v2 (`api.producthunt.com/v2/api/graphql`) | **Yes** | `PRODUCT_HUNT_API_TOKEN` | Create a Developer Token in the Product Hunt API Dashboard (`https://www.producthunt.com/v2/oauth/applications`). Note: v2 `posts` does not provide native full-text search, so this connector filters the latest top posts by keyword. |
| `google_search` | **Tavily Search API** (primary) or **Google Programmable Search JSON API** (fallback) | **Yes** | `TAVILY_API_KEY` *(recommended)* **or** `GOOGLE_SEARCH_API_KEY` + `GOOGLE_SEARCH_ENGINE_ID` | Tavily offers a free tier (1,000 searches/month, paid plans above quota). Google Programmable Search offers 100 free queries/day (paid billing required beyond 100/day). |

## API Endpoint

- **`POST /api/research/search`** (requires authenticated Supabase session; returns `401 AUTH_REQUIRED` otherwise).
- Request body:
  ```json
  {
    "query": "AI study planner for college students",
    "sources": ["github", "research_paper", "reddit", "product_hunt", "google_search"],
    "limitPerSource": 5
  }
  ```
- Returns normalized results grouped by source (`resultsBySource`), counts (`summary`), and `partialFailure` without losing successful sources when another source fails or is unconfigured.
- **Note:** Phase 9 does **not** persist results to Supabase yet.

## Behavior When Unconfigured

If credentials are missing for `reddit`, `product_hunt`, or `google_search`, the connector returns `status: "not_configured"` with `error.code: "MISSING_CREDENTIALS"` and `items: []`. Results are never fabricated.
