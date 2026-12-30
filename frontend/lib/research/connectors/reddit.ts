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

type CachedToken = {
  accessToken: string;
  expiresAtMs: number;
  clientId: string;
};

let cachedToken: CachedToken | null = null;

type RedditPostData = {
  title?: unknown;
  permalink?: unknown;
  url?: unknown;
  subreddit?: unknown;
  subreddit_name_prefixed?: unknown;
  selftext?: unknown;
  score?: unknown;
  num_comments?: unknown;
  created_utc?: unknown;
  over_18?: unknown;
};

type RedditListingPayload = {
  data?: {
    children?: Array<{ data?: RedditPostData }>;
  };
};

async function fetchRedditAccessToken(
  clientId: string,
  clientSecret: string,
  userAgent: string,
  options: ConnectorOptions
): Promise<
  | { ok: true; accessToken: string }
  | { ok: false; status: ConnectorResult["status"]; error: NonNullable<ConnectorResult["error"]> }
> {
  const canUseCache = !options.fetchImpl && !options.env;
  if (
    canUseCache &&
    cachedToken &&
    cachedToken.clientId === clientId &&
    cachedToken.expiresAtMs > Date.now() + 60_000
  ) {
    return { ok: true, accessToken: cachedToken.accessToken };
  }

  const basic = Buffer.from(`${clientId}:${clientSecret}`).toString("base64");
  const body = new URLSearchParams({ grant_type: "client_credentials" });

  const tokenResponse = await fetchWithTimeout(
    "https://www.reddit.com/api/v1/access_token",
    {
      method: "POST",
      headers: {
        Authorization: `Basic ${basic}`,
        "Content-Type": "application/x-www-form-urlencoded",
        "User-Agent": userAgent,
      },
      body: body.toString(),
    },
    { timeoutMs: options.timeoutMs, fetchImpl: options.fetchImpl }
  );

  if (tokenResponse.status === 429) {
    return {
      ok: false,
      status: "rate_limited",
      error: {
        code: "RATE_LIMITED",
        message: "Reddit OAuth rate limit exceeded.",
        status: 429,
        retryAfterSeconds: parseRetryAfterSeconds(tokenResponse.headers),
      },
    };
  }

  if (tokenResponse.status === 401 || tokenResponse.status === 403) {
    return {
      ok: false,
      status: "error",
      error: {
        code: "AUTH_ERROR",
        message: "Reddit API credentials were rejected.",
        status: tokenResponse.status,
      },
    };
  }

  if (!tokenResponse.ok) {
    return {
      ok: false,
      status: "error",
      error: {
        code: "HTTP_ERROR",
        message: `Reddit OAuth token endpoint returned HTTP ${tokenResponse.status}.`,
        status: tokenResponse.status,
      },
    };
  }

  let payload: { access_token?: unknown; expires_in?: unknown };
  try {
    payload = (await tokenResponse.json()) as {
      access_token?: unknown;
      expires_in?: unknown;
    };
  } catch {
    return {
      ok: false,
      status: "error",
      error: {
        code: "INVALID_RESPONSE",
        message: "Reddit OAuth endpoint returned malformed JSON.",
      },
    };
  }

  if (typeof payload.access_token !== "string" || !payload.access_token) {
    return {
      ok: false,
      status: "error",
      error: {
        code: "INVALID_RESPONSE",
        message: "Reddit OAuth response is missing access_token.",
      },
    };
  }

  const expiresInSeconds =
    typeof payload.expires_in === "number" && payload.expires_in > 0
      ? payload.expires_in
      : 3600;

  if (canUseCache) {
    cachedToken = {
      accessToken: payload.access_token,
      expiresAtMs: Date.now() + expiresInSeconds * 1000,
      clientId,
    };
  }

  return { ok: true, accessToken: payload.access_token };
}

export async function searchReddit(
  query: string,
  options: ConnectorOptions = {}
): Promise<ConnectorResult> {
  const started = Date.now();
  const limit = clampLimit(options.limit);
  const trimmedQuery = query.trim();
  const provider = "reddit_oauth_api";

  const clientId = getEnv(options.env, "REDDIT_CLIENT_ID");
  const clientSecret = getEnv(options.env, "REDDIT_CLIENT_SECRET");
  const userAgent = getEnv(options.env, "REDDIT_USER_AGENT");

  if (!clientId || !clientSecret || !userAgent) {
    return {
      source: "reddit",
      status: "not_configured",
      provider,
      items: [],
      durationMs: Date.now() - started,
      queryUsed: trimmedQuery,
      error: {
        code: "MISSING_CREDENTIALS",
        message:
          "Reddit API is not configured. Set REDDIT_CLIENT_ID, REDDIT_CLIENT_SECRET, and REDDIT_USER_AGENT on the server.",
      },
    };
  }

  try {
    const tokenResult = await fetchRedditAccessToken(
      clientId,
      clientSecret,
      userAgent,
      options
    );
    if (!tokenResult.ok) {
      return {
        source: "reddit",
        status: tokenResult.status,
        provider,
        items: [],
        durationMs: Date.now() - started,
        queryUsed: trimmedQuery,
        error: tokenResult.error,
      };
    }

    const endpoint = new URL("https://oauth.reddit.com/search");
    endpoint.searchParams.set("q", trimmedQuery);
    endpoint.searchParams.set("sort", "relevance");
    endpoint.searchParams.set("t", "year");
    endpoint.searchParams.set("type", "link");
    endpoint.searchParams.set("limit", String(limit));
    endpoint.searchParams.set("raw_json", "1");

    const response = await fetchWithTimeout(
      endpoint.toString(),
      {
        method: "GET",
        headers: {
          Authorization: `Bearer ${tokenResult.accessToken}`,
          "User-Agent": userAgent,
          Accept: "application/json",
        },
      },
      { timeoutMs: options.timeoutMs, fetchImpl: options.fetchImpl }
    );

    if (response.status === 429) {
      return {
        source: "reddit",
        status: "rate_limited",
        provider,
        items: [],
        durationMs: Date.now() - started,
        queryUsed: trimmedQuery,
        error: {
          code: "RATE_LIMITED",
          message: "Reddit API rate limit exceeded.",
          status: 429,
          retryAfterSeconds: parseRetryAfterSeconds(response.headers),
        },
      };
    }

    if (response.status === 401 || response.status === 403) {
      return {
        source: "reddit",
        status: "error",
        provider,
        items: [],
        durationMs: Date.now() - started,
        queryUsed: trimmedQuery,
        error: {
          code: "AUTH_ERROR",
          message: "Reddit API rejected the OAuth access token.",
          status: response.status,
        },
      };
    }

    if (!response.ok) {
      return {
        source: "reddit",
        status: "error",
        provider,
        items: [],
        durationMs: Date.now() - started,
        queryUsed: trimmedQuery,
        error: {
          code: "HTTP_ERROR",
          message: `Reddit API returned HTTP ${response.status}.`,
          status: response.status,
        },
      };
    }

    let payload: RedditListingPayload;
    try {
      payload = (await response.json()) as RedditListingPayload;
    } catch {
      return {
        source: "reddit",
        status: "error",
        provider,
        items: [],
        durationMs: Date.now() - started,
        queryUsed: trimmedQuery,
        error: {
          code: "INVALID_RESPONSE",
          message: "Reddit API returned malformed JSON.",
        },
      };
    }

    const children = payload?.data?.children;
    if (!Array.isArray(children)) {
      return {
        source: "reddit",
        status: "error",
        provider,
        items: [],
        durationMs: Date.now() - started,
        queryUsed: trimmedQuery,
        error: {
          code: "INVALID_RESPONSE",
          message: "Reddit API response is missing data.children array.",
        },
      };
    }

    const mapped: NormalizedSource[] = [];
    for (const child of children) {
      const post = child?.data;
      if (!post || typeof post !== "object" || post.over_18 === true) continue;

      const title = sanitizeText(post.title, 300);
      const permalinkUrl =
        typeof post.permalink === "string" && post.permalink.startsWith("/")
          ? `https://www.reddit.com${post.permalink}`
          : post.url;
      const url = sanitizeHttpUrl(permalinkUrl);
      if (!title || !url) continue;

      const subreddit =
        sanitizeText(post.subreddit, 80) ??
        sanitizeText(post.subreddit_name_prefixed, 80)?.replace(/^r\//i, "") ??
        null;
      const excerpt = sanitizeText(post.selftext, 600);
      const score =
        typeof post.score === "number" && Number.isFinite(post.score)
          ? Math.trunc(post.score)
          : 0;
      const commentsCount =
        typeof post.num_comments === "number" &&
        Number.isFinite(post.num_comments)
          ? Math.max(0, Math.trunc(post.num_comments))
          : 0;

      mapped.push({
        sourceType: "reddit",
        title,
        url,
        description: excerpt,
        publishedAt: parseSafeIsoDate(post.created_utc),
        metadata: {
          subreddit,
          score,
          commentsCount,
          excerpt,
        },
      });
    }

    const { items } = deduplicateSources(mapped);

    return {
      source: "reddit",
      status: "ok",
      provider,
      items: items.slice(0, limit),
      durationMs: Date.now() - started,
      queryUsed: trimmedQuery,
    };
  } catch (error) {
    if (isTimeoutError(error)) {
      return {
        source: "reddit",
        status: "timeout",
        provider,
        items: [],
        durationMs: Date.now() - started,
        queryUsed: trimmedQuery,
        error: {
          code: "TIMEOUT",
          message: "Reddit API request timed out.",
        },
      };
    }

    return {
      source: "reddit",
      status: "error",
      provider,
      items: [],
      durationMs: Date.now() - started,
      queryUsed: trimmedQuery,
      error: {
        code: "NETWORK_ERROR",
        message: "Unable to reach Reddit API.",
      },
    };
  }
}
