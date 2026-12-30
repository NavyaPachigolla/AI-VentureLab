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

const PRODUCT_HUNT_QUERY = `
  query RecentPosts($first: Int!) {
    posts(first: $first, order: VOTES) {
      edges {
        node {
          id
          name
          tagline
          description
          url
          website
          votesCount
          createdAt
          featuredAt
          topics(first: 5) {
            edges {
              node {
                name
                slug
              }
            }
          }
        }
      }
    }
  }
`;

type ProductHuntNode = {
  id?: unknown;
  name?: unknown;
  tagline?: unknown;
  description?: unknown;
  url?: unknown;
  website?: unknown;
  votesCount?: unknown;
  createdAt?: unknown;
  featuredAt?: unknown;
  topics?: {
    edges?: Array<{ node?: { name?: unknown; slug?: unknown } }>;
  };
};

type ProductHuntPayload = {
  data?: {
    posts?: {
      edges?: Array<{ node?: ProductHuntNode }>;
    };
  };
  errors?: Array<{ message?: unknown }>;
};

function matchesKeywords(
  terms: string[],
  fields: Array<string | null | undefined>
): boolean {
  if (terms.length === 0) return true;
  const haystack = fields
    .filter((value): value is string => Boolean(value))
    .join(" ")
    .toLowerCase();
  return terms.some((term) => haystack.includes(term));
}

export async function searchProductHunt(
  query: string,
  options: ConnectorOptions = {}
): Promise<ConnectorResult> {
  const started = Date.now();
  const limit = clampLimit(options.limit);
  const trimmedQuery = query.trim();
  const provider = "product_hunt_graphql_v2";

  const token = getEnv(options.env, "PRODUCT_HUNT_API_TOKEN");
  if (!token) {
    return {
      source: "product_hunt",
      status: "not_configured",
      provider,
      items: [],
      durationMs: Date.now() - started,
      queryUsed: trimmedQuery,
      error: {
        code: "MISSING_CREDENTIALS",
        message:
          "Product Hunt API is not configured. Set PRODUCT_HUNT_API_TOKEN on the server.",
      },
    };
  }

  try {
    const fetchCount = Math.min(30, Math.max(limit * 4, 20));
    const response = await fetchWithTimeout(
      "https://api.producthunt.com/v2/api/graphql",
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
          Accept: "application/json",
        },
        body: JSON.stringify({
          query: PRODUCT_HUNT_QUERY,
          variables: { first: fetchCount },
        }),
      },
      { timeoutMs: options.timeoutMs, fetchImpl: options.fetchImpl }
    );

    if (response.status === 429) {
      return {
        source: "product_hunt",
        status: "rate_limited",
        provider,
        items: [],
        durationMs: Date.now() - started,
        queryUsed: trimmedQuery,
        error: {
          code: "RATE_LIMITED",
          message: "Product Hunt API rate limit exceeded.",
          status: 429,
          retryAfterSeconds: parseRetryAfterSeconds(response.headers),
        },
      };
    }

    if (response.status === 401 || response.status === 403) {
      return {
        source: "product_hunt",
        status: "error",
        provider,
        items: [],
        durationMs: Date.now() - started,
        queryUsed: trimmedQuery,
        error: {
          code: "AUTH_ERROR",
          message:
            "Product Hunt API rejected the configured PRODUCT_HUNT_API_TOKEN.",
          status: response.status,
        },
      };
    }

    if (!response.ok) {
      return {
        source: "product_hunt",
        status: "error",
        provider,
        items: [],
        durationMs: Date.now() - started,
        queryUsed: trimmedQuery,
        error: {
          code: "HTTP_ERROR",
          message: `Product Hunt API returned HTTP ${response.status}.`,
          status: response.status,
        },
      };
    }

    let payload: ProductHuntPayload;
    try {
      payload = (await response.json()) as ProductHuntPayload;
    } catch {
      return {
        source: "product_hunt",
        status: "error",
        provider,
        items: [],
        durationMs: Date.now() - started,
        queryUsed: trimmedQuery,
        error: {
          code: "INVALID_RESPONSE",
          message: "Product Hunt API returned malformed JSON.",
        },
      };
    }

    if (Array.isArray(payload.errors) && payload.errors.length > 0) {
      const firstMessage =
        sanitizeText(payload.errors[0]?.message, 200) ??
        "Product Hunt GraphQL returned an error.";
      return {
        source: "product_hunt",
        status: "error",
        provider,
        items: [],
        durationMs: Date.now() - started,
        queryUsed: trimmedQuery,
        error: {
          code: "INVALID_RESPONSE",
          message: firstMessage,
        },
      };
    }

    const edges = payload?.data?.posts?.edges;
    if (!Array.isArray(edges)) {
      return {
        source: "product_hunt",
        status: "error",
        provider,
        items: [],
        durationMs: Date.now() - started,
        queryUsed: trimmedQuery,
        error: {
          code: "INVALID_RESPONSE",
          message: "Product Hunt response is missing data.posts.edges.",
        },
      };
    }

    const keywords = trimmedQuery
      .toLowerCase()
      .split(/\s+/)
      .filter((word) => word.length >= 2);

    const mapped: NormalizedSource[] = [];
    for (const edge of edges) {
      const node = edge?.node;
      if (!node || typeof node !== "object") continue;

      const name = sanitizeText(node.name, 200);
      const url = sanitizeHttpUrl(node.url ?? node.website);
      if (!name || !url) continue;

      const tagline = sanitizeText(node.tagline, 300);
      const fullDescription = sanitizeText(node.description, 600);
      const topics = Array.isArray(node.topics?.edges)
        ? node.topics.edges
            .map((topicEdge) => sanitizeText(topicEdge?.node?.name, 64))
            .filter((topic): topic is string => Boolean(topic))
        : [];

      if (
        !matchesKeywords(keywords, [name, tagline, fullDescription, ...topics])
      ) {
        continue;
      }

      const votesCount =
        typeof node.votesCount === "number" && Number.isFinite(node.votesCount)
          ? Math.max(0, Math.trunc(node.votesCount))
          : 0;
      const launchedAt = parseSafeIsoDate(node.featuredAt ?? node.createdAt);

      mapped.push({
        sourceType: "product_hunt",
        title: name,
        url,
        description: tagline ?? fullDescription,
        publishedAt: launchedAt,
        metadata: {
          tagline,
          website: sanitizeHttpUrl(node.website),
          topics,
          votesCount,
          createdAt: parseSafeIsoDate(node.createdAt),
          featuredAt: parseSafeIsoDate(node.featuredAt),
        },
      });
    }

    const { items } = deduplicateSources(mapped);

    return {
      source: "product_hunt",
      status: "ok",
      provider,
      items: items.slice(0, limit),
      durationMs: Date.now() - started,
      queryUsed: trimmedQuery,
      note: "Product Hunt GraphQL v2 posts endpoint does not support native full-text search; results are filtered by keyword from the latest top posts.",
    };
  } catch (error) {
    if (isTimeoutError(error)) {
      return {
        source: "product_hunt",
        status: "timeout",
        provider,
        items: [],
        durationMs: Date.now() - started,
        queryUsed: trimmedQuery,
        error: {
          code: "TIMEOUT",
          message: "Product Hunt API request timed out.",
        },
      };
    }

    return {
      source: "product_hunt",
      status: "error",
      provider,
      items: [],
      durationMs: Date.now() - started,
      queryUsed: trimmedQuery,
      error: {
        code: "NETWORK_ERROR",
        message: "Unable to reach Product Hunt API.",
      },
    };
  }
}
