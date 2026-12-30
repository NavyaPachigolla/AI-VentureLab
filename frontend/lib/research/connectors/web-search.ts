import {
  clampLimit,
  deduplicateSources,
  fetchWithTimeout,
  getEnv,
  isTimeoutError,
  parseRetryAfterSeconds,
  parseSafeIsoDate,
  sanitizeHttpUrl,
  sanitizeText,
} from "@/lib/research/http";
import type {
  ConnectorOptions,
  ConnectorResult,
  NormalizedSource,
} from "@/lib/research/types";

function extractDomain(url: string): string | null {
  try {
    return new URL(url).hostname.replace(/^www\./i, "").toLowerCase();
  } catch {
    return null;
  }
}

async function searchWithTavily(
  query: string,
  apiKey: string,
  limit: number,
  options: ConnectorOptions,
  started: number
): Promise<ConnectorResult> {
  const provider = "tavily_search_api";

  const response = await fetchWithTimeout(
    "https://api.tavily.com/search",
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        query,
        max_results: limit,
        search_depth: "basic",
        include_answer: false,
      }),
    },
    { timeoutMs: options.timeoutMs, fetchImpl: options.fetchImpl }
  );

  if (response.status === 429) {
    return {
      source: "google_search",
      status: "rate_limited",
      provider,
      items: [],
      durationMs: Date.now() - started,
      queryUsed: query,
      error: {
        code: "RATE_LIMITED",
        message: "Tavily Search API rate limit exceeded.",
        status: 429,
        retryAfterSeconds: parseRetryAfterSeconds(response.headers),
      },
    };
  }

  if (response.status === 401 || response.status === 403) {
    return {
      source: "google_search",
      status: "error",
      provider,
      items: [],
      durationMs: Date.now() - started,
      queryUsed: query,
      error: {
        code: "AUTH_ERROR",
        message: "Tavily Search API rejected the configured TAVILY_API_KEY.",
        status: response.status,
      },
    };
  }

  if (!response.ok) {
    return {
      source: "google_search",
      status: "error",
      provider,
      items: [],
      durationMs: Date.now() - started,
      queryUsed: query,
      error: {
        code: "HTTP_ERROR",
        message: `Tavily Search API returned HTTP ${response.status}.`,
        status: response.status,
      },
    };
  }

  let payload: {
    results?: Array<{
      title?: unknown;
      url?: unknown;
      content?: unknown;
      published_date?: unknown;
      score?: unknown;
    }>;
  };
  try {
    payload = (await response.json()) as typeof payload;
  } catch {
    return {
      source: "google_search",
      status: "error",
      provider,
      items: [],
      durationMs: Date.now() - started,
      queryUsed: query,
      error: {
        code: "INVALID_RESPONSE",
        message: "Tavily Search API returned malformed JSON.",
      },
    };
  }

  if (!payload || !Array.isArray(payload.results)) {
    return {
      source: "google_search",
      status: "error",
      provider,
      items: [],
      durationMs: Date.now() - started,
      queryUsed: query,
      error: {
        code: "INVALID_RESPONSE",
        message: "Tavily Search API response is missing the results array.",
      },
    };
  }

  const mapped: NormalizedSource[] = [];
  for (const row of payload.results) {
    if (!row || typeof row !== "object") continue;
    const title = sanitizeText(row.title, 250);
    const url = sanitizeHttpUrl(row.url);
    if (!title || !url) continue;

    mapped.push({
      sourceType: "google_search",
      title,
      url,
      description: sanitizeText(row.content, 500),
      publishedAt: parseSafeIsoDate(row.published_date),
      metadata: {
        domain: extractDomain(url),
        provider: "tavily",
        score:
          typeof row.score === "number" && Number.isFinite(row.score)
            ? row.score
            : null,
      },
    });
  }

  const { items } = deduplicateSources(mapped);

  return {
    source: "google_search",
    status: "ok",
    provider,
    items: items.slice(0, limit),
    durationMs: Date.now() - started,
    queryUsed: query,
  };
}

async function searchWithGoogleCustomSearch(
  query: string,
  apiKey: string,
  engineId: string,
  limit: number,
  options: ConnectorOptions,
  started: number
): Promise<ConnectorResult> {
  const provider = "google_custom_search_api";
  const endpoint = new URL("https://www.googleapis.com/customsearch/v1");
  endpoint.searchParams.set("key", apiKey);
  endpoint.searchParams.set("cx", engineId);
  endpoint.searchParams.set("q", query);
  endpoint.searchParams.set("num", String(Math.min(10, limit)));

  const response = await fetchWithTimeout(
    endpoint.toString(),
    {
      method: "GET",
      headers: { Accept: "application/json" },
    },
    { timeoutMs: options.timeoutMs, fetchImpl: options.fetchImpl }
  );

  if (response.status === 429) {
    return {
      source: "google_search",
      status: "rate_limited",
      provider,
      items: [],
      durationMs: Date.now() - started,
      queryUsed: query,
      error: {
        code: "RATE_LIMITED",
        message: "Google Custom Search API daily quota or rate limit exceeded.",
        status: 429,
        retryAfterSeconds: parseRetryAfterSeconds(response.headers),
      },
    };
  }

  if (response.status === 401 || response.status === 403) {
    return {
      source: "google_search",
      status: "error",
      provider,
      items: [],
      durationMs: Date.now() - started,
      queryUsed: query,
      error: {
        code: "AUTH_ERROR",
        message:
          "Google Custom Search API rejected credentials or quota is exhausted.",
        status: response.status,
      },
    };
  }

  if (!response.ok) {
    return {
      source: "google_search",
      status: "error",
      provider,
      items: [],
      durationMs: Date.now() - started,
      queryUsed: query,
      error: {
        code: "HTTP_ERROR",
        message: `Google Custom Search API returned HTTP ${response.status}.`,
        status: response.status,
      },
    };
  }

  let payload: {
    searchInformation?: { totalResults?: unknown };
    items?: Array<{
      title?: unknown;
      link?: unknown;
      snippet?: unknown;
      displayLink?: unknown;
    }>;
  };
  try {
    payload = (await response.json()) as typeof payload;
  } catch {
    return {
      source: "google_search",
      status: "error",
      provider,
      items: [],
      durationMs: Date.now() - started,
      queryUsed: query,
      error: {
        code: "INVALID_RESPONSE",
        message: "Google Custom Search API returned malformed JSON.",
      },
    };
  }

  // Google omits `items` when a search succeeds with 0 results.
  const rawItems = payload?.items === undefined ? [] : payload.items;
  if (!Array.isArray(rawItems)) {
    return {
      source: "google_search",
      status: "error",
      provider,
      items: [],
      durationMs: Date.now() - started,
      queryUsed: query,
      error: {
        code: "INVALID_RESPONSE",
        message: "Google Custom Search API response has an invalid items field.",
      },
    };
  }

  const mapped: NormalizedSource[] = [];
  for (const row of rawItems) {
    if (!row || typeof row !== "object") continue;
    const title = sanitizeText(row.title, 250);
    const url = sanitizeHttpUrl(row.link);
    if (!title || !url) continue;

    mapped.push({
      sourceType: "google_search",
      title,
      url,
      description: sanitizeText(row.snippet, 500),
      publishedAt: null,
      metadata: {
        domain: sanitizeText(row.displayLink, 120) ?? extractDomain(url),
        provider: "google_custom_search",
      },
    });
  }

  const { items } = deduplicateSources(mapped);
  const totalRaw = payload?.searchInformation?.totalResults;
  const totalParsed =
    typeof totalRaw === "string" ? Number.parseInt(totalRaw, 10) : NaN;

  return {
    source: "google_search",
    status: "ok",
    provider,
    items: items.slice(0, limit),
    durationMs: Date.now() - started,
    queryUsed: query,
    totalAvailable:
      Number.isFinite(totalParsed) && totalParsed >= 0
        ? totalParsed
        : undefined,
  };
}

export async function searchWeb(
  query: string,
  options: ConnectorOptions = {}
): Promise<ConnectorResult> {
  const started = Date.now();
  const limit = clampLimit(options.limit);
  const trimmedQuery = query.trim();

  const tavilyKey = getEnv(options.env, "TAVILY_API_KEY");
  const googleKey = getEnv(options.env, "GOOGLE_SEARCH_API_KEY");
  const googleEngineId = getEnv(options.env, "GOOGLE_SEARCH_ENGINE_ID");

  if (!tavilyKey && (!googleKey || !googleEngineId)) {
    return {
      source: "google_search",
      status: "not_configured",
      provider: "web_search",
      items: [],
      durationMs: Date.now() - started,
      queryUsed: trimmedQuery,
      error: {
        code: "MISSING_CREDENTIALS",
        message:
          "Web search API is not configured. Set TAVILY_API_KEY (recommended free tier) or both GOOGLE_SEARCH_API_KEY and GOOGLE_SEARCH_ENGINE_ID on the server.",
      },
    };
  }

  try {
    if (tavilyKey) {
      return await searchWithTavily(
        trimmedQuery,
        tavilyKey,
        limit,
        options,
        started
      );
    }

    return await searchWithGoogleCustomSearch(
      trimmedQuery,
      googleKey!,
      googleEngineId!,
      limit,
      options,
      started
    );
  } catch (error) {
    if (isTimeoutError(error)) {
      return {
        source: "google_search",
        status: "timeout",
        provider: tavilyKey ? "tavily_search_api" : "google_custom_search_api",
        items: [],
        durationMs: Date.now() - started,
        queryUsed: trimmedQuery,
        error: {
          code: "TIMEOUT",
          message: "Web search API request timed out.",
        },
      };
    }

    return {
      source: "google_search",
      status: "error",
      provider: tavilyKey ? "tavily_search_api" : "google_custom_search_api",
      items: [],
      durationMs: Date.now() - started,
      queryUsed: trimmedQuery,
      error: {
        code: "NETWORK_ERROR",
        message: "Unable to reach web search API.",
      },
    };
  }
}
