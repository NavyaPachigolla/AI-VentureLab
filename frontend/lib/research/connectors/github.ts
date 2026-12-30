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

type GitHubRepositoryItem = {
  name?: unknown;
  full_name?: unknown;
  html_url?: unknown;
  description?: unknown;
  language?: unknown;
  stargazers_count?: unknown;
  forks_count?: unknown;
  topics?: unknown;
  updated_at?: unknown;
  pushed_at?: unknown;
  archived?: unknown;
  license?: { spdx_id?: unknown } | null;
};

type GitHubSearchPayload = {
  total_count?: unknown;
  items?: unknown;
};

export async function searchGitHub(
  query: string,
  options: ConnectorOptions = {}
): Promise<ConnectorResult> {
  const started = Date.now();
  const limit = clampLimit(options.limit);
  const trimmedQuery = query.trim();
  const provider = "github_rest_api";

  const token = getEnv(options.env, "GITHUB_TOKEN");
  const endpoint = new URL("https://api.github.com/search/repositories");
  endpoint.searchParams.set("q", trimmedQuery);
  endpoint.searchParams.set("sort", "stars");
  endpoint.searchParams.set("order", "desc");
  endpoint.searchParams.set("per_page", String(limit));

  const headers: Record<string, string> = {
    Accept: "application/vnd.github+json",
    "X-GitHub-Api-Version": "2022-11-28",
    "User-Agent": "AI-VentureLab/0.1",
  };

  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  try {
    const response = await fetchWithTimeout(
      endpoint.toString(),
      { method: "GET", headers },
      { timeoutMs: options.timeoutMs, fetchImpl: options.fetchImpl }
    );

    const remaining = response.headers.get("x-ratelimit-remaining");
    if (
      response.status === 429 ||
      (response.status === 403 && remaining === "0")
    ) {
      return {
        source: "github",
        status: "rate_limited",
        provider,
        items: [],
        durationMs: Date.now() - started,
        queryUsed: trimmedQuery,
        error: {
          code: "RATE_LIMITED",
          message:
            "GitHub API rate limit exceeded. Configure GITHUB_TOKEN or retry later.",
          status: response.status,
          retryAfterSeconds: parseRetryAfterSeconds(response.headers),
        },
      };
    }

    if (response.status === 401) {
      return {
        source: "github",
        status: "error",
        provider,
        items: [],
        durationMs: Date.now() - started,
        queryUsed: trimmedQuery,
        error: {
          code: "AUTH_ERROR",
          message: "GitHub API rejected the configured GITHUB_TOKEN.",
          status: 401,
        },
      };
    }

    if (!response.ok) {
      return {
        source: "github",
        status: "error",
        provider,
        items: [],
        durationMs: Date.now() - started,
        queryUsed: trimmedQuery,
        error: {
          code: "HTTP_ERROR",
          message: `GitHub API returned HTTP ${response.status}.`,
          status: response.status,
        },
      };
    }

    let payload: GitHubSearchPayload;
    try {
      payload = (await response.json()) as GitHubSearchPayload;
    } catch {
      return {
        source: "github",
        status: "error",
        provider,
        items: [],
        durationMs: Date.now() - started,
        queryUsed: trimmedQuery,
        error: {
          code: "INVALID_RESPONSE",
          message: "GitHub API returned malformed JSON.",
        },
      };
    }

    if (!payload || !Array.isArray(payload.items)) {
      return {
        source: "github",
        status: "error",
        provider,
        items: [],
        durationMs: Date.now() - started,
        queryUsed: trimmedQuery,
        error: {
          code: "INVALID_RESPONSE",
          message: "GitHub API response is missing the items array.",
        },
      };
    }

    const mapped: NormalizedSource[] = [];
    for (const raw of payload.items) {
      if (!raw || typeof raw !== "object") continue;
      const repo = raw as GitHubRepositoryItem;
      const title =
        sanitizeText(repo.full_name, 200) ?? sanitizeText(repo.name, 200);
      const url = sanitizeHttpUrl(repo.html_url);
      if (!title || !url) continue;

      const primaryLanguage = sanitizeText(repo.language, 64);
      const languages = primaryLanguage ? [primaryLanguage] : [];
      const topics = Array.isArray(repo.topics)
        ? repo.topics
            .map((topic) => sanitizeText(topic, 64))
            .filter((topic): topic is string => Boolean(topic))
            .slice(0, 15)
        : [];
      const stars =
        typeof repo.stargazers_count === "number" &&
        Number.isFinite(repo.stargazers_count)
          ? Math.max(0, Math.trunc(repo.stargazers_count))
          : 0;
      const forks =
        typeof repo.forks_count === "number" &&
        Number.isFinite(repo.forks_count)
          ? Math.max(0, Math.trunc(repo.forks_count))
          : 0;
      const updatedAt = parseSafeIsoDate(repo.updated_at ?? repo.pushed_at);
      const license =
        repo.license && typeof repo.license === "object"
          ? sanitizeText(repo.license.spdx_id, 64)
          : null;

      mapped.push({
        sourceType: "github",
        title,
        url,
        description: sanitizeText(repo.description, 500),
        publishedAt: updatedAt,
        metadata: {
          repositoryName: sanitizeText(repo.name, 140) ?? title,
          fullName: title,
          languages,
          primaryLanguage,
          stars,
          forks,
          topics,
          lastUpdated: updatedAt,
          archived: Boolean(repo.archived),
          license: license && license !== "NOASSERTION" ? license : null,
        },
      });
    }

    const { items } = deduplicateSources(mapped);
    const totalAvailable =
      typeof payload.total_count === "number" &&
      Number.isFinite(payload.total_count)
        ? Math.max(0, Math.trunc(payload.total_count))
        : undefined;

    return {
      source: "github",
      status: "ok",
      provider,
      items: items.slice(0, limit),
      durationMs: Date.now() - started,
      queryUsed: trimmedQuery,
      totalAvailable,
    };
  } catch (error) {
    if (isTimeoutError(error)) {
      return {
        source: "github",
        status: "timeout",
        provider,
        items: [],
        durationMs: Date.now() - started,
        queryUsed: trimmedQuery,
        error: {
          code: "TIMEOUT",
          message: "GitHub API request timed out.",
        },
      };
    }

    return {
      source: "github",
      status: "error",
      provider,
      items: [],
      durationMs: Date.now() - started,
      queryUsed: trimmedQuery,
      error: {
        code: "NETWORK_ERROR",
        message: "Unable to reach GitHub API.",
      },
    };
  }
}
