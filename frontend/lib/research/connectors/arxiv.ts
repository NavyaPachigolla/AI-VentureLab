import {
  clampLimit,
  deduplicateSources,
  fetchWithTimeout,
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

function stripCdata(raw: string): string {
  return raw.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1");
}

function extractTagContent(block: string, tagName: string): string | null {
  const regex = new RegExp(`<${tagName}(?:\\s[^>]*)?>([\\s\\S]*?)</${tagName}>`, "i");
  const match = block.match(regex);
  if (!match) return null;
  return stripCdata(match[1]);
}

function extractAuthors(entryXml: string): string[] {
  const authors: string[] = [];
  const authorBlockRegex = /<author\b[^>]*>([\s\S]*?)<\/author>/gi;
  let match: RegExpExecArray | null;

  while ((match = authorBlockRegex.exec(entryXml)) !== null) {
    const name = sanitizeText(extractTagContent(match[1], "name"), 120);
    if (name) authors.push(name);
    if (authors.length >= 20) break;
  }

  return authors;
}

function extractCategories(entryXml: string): string[] {
  const categories = new Set<string>();
  const categoryRegex = /<(?:arxiv:primary_)?category\b[^>]*\bterm="([^"]+)"[^>]*\/?>/gi;
  let match: RegExpExecArray | null;

  while ((match = categoryRegex.exec(entryXml)) !== null) {
    const term = sanitizeText(match[1], 64);
    if (term) categories.add(term);
    if (categories.size >= 15) break;
  }

  return Array.from(categories);
}

function extractPaperUrl(entryXml: string): string | null {
  const linkRegex = /<link\b([^>]+)\/?>/gi;
  let match: RegExpExecArray | null;

  while ((match = linkRegex.exec(entryXml)) !== null) {
    const attrs = match[1];
    const isAlternate = /\brel=["']alternate["']/i.test(attrs);
    const hrefMatch = attrs.match(/\bhref=["']([^"']+)["']/i);
    if (isAlternate && hrefMatch) {
      const upgraded = hrefMatch[1].replace(/^http:\/\/arxiv\.org\//i, "https://arxiv.org/");
      const valid = sanitizeHttpUrl(upgraded);
      if (valid) return valid;
    }
  }

  const idValue = extractTagContent(entryXml, "id");
  if (!idValue) return null;
  const upgradedId = idValue.trim().replace(/^http:\/\/arxiv\.org\//i, "https://arxiv.org/");
  return sanitizeHttpUrl(upgradedId);
}

function parseArxivAtomFeed(xml: string): {
  valid: boolean;
  totalResults?: number;
  entries: NormalizedSource[];
} {
  if (!/<feed\b/i.test(xml) || !/<\/feed>/i.test(xml)) {
    return { valid: false, entries: [] };
  }

  const totalRaw = extractTagContent(xml, "opensearch:totalResults");
  const totalParsed = totalRaw ? Number.parseInt(totalRaw.trim(), 10) : NaN;
  const totalResults =
    Number.isFinite(totalParsed) && totalParsed >= 0 ? totalParsed : undefined;

  const entries: NormalizedSource[] = [];
  const entryRegex = /<entry\b[^>]*>([\s\S]*?)<\/entry>/gi;
  let match: RegExpExecArray | null;

  while ((match = entryRegex.exec(xml)) !== null) {
    const block = match[1];
    const title = sanitizeText(extractTagContent(block, "title"), 300);
    const url = extractPaperUrl(block);
    if (!title || !url) continue;

    const abstract = sanitizeText(extractTagContent(block, "summary"), 1200);
    const authors = extractAuthors(block);
    const categories = extractCategories(block);
    const publishedAt = parseSafeIsoDate(extractTagContent(block, "published"));
    const updatedAt = parseSafeIsoDate(extractTagContent(block, "updated"));

    entries.push({
      sourceType: "research_paper",
      title,
      url,
      description: abstract,
      publishedAt,
      metadata: {
        authors,
        abstract,
        categories,
        updatedAt,
        provider: "arxiv",
      },
    });
  }

  return { valid: true, totalResults, entries };
}

export async function searchResearchPapers(
  query: string,
  options: ConnectorOptions = {}
): Promise<ConnectorResult> {
  const started = Date.now();
  const limit = clampLimit(options.limit);
  const trimmedQuery = query.trim();
  const provider = "arxiv_api";

  const endpoint = new URL("https://export.arxiv.org/api/query");
  endpoint.searchParams.set("search_query", `all:${trimmedQuery}`);
  endpoint.searchParams.set("sortBy", "relevance");
  endpoint.searchParams.set("sortOrder", "descending");
  endpoint.searchParams.set("start", "0");
  endpoint.searchParams.set("max_results", String(limit));

  try {
    const response = await fetchWithTimeout(
      endpoint.toString(),
      {
        method: "GET",
        headers: {
          Accept: "application/atom+xml, application/xml, text/xml",
          "User-Agent": "AI-VentureLab/0.1 (research-paper-connector)",
        },
      },
      { timeoutMs: options.timeoutMs, fetchImpl: options.fetchImpl }
    );

    if (response.status === 429 || response.status === 503) {
      return {
        source: "research_paper",
        status: "rate_limited",
        provider,
        items: [],
        durationMs: Date.now() - started,
        queryUsed: trimmedQuery,
        error: {
          code: "RATE_LIMITED",
          message: "arXiv API is temporarily rate limiting requests. Retry shortly.",
          status: response.status,
          retryAfterSeconds: parseRetryAfterSeconds(response.headers),
        },
      };
    }

    if (!response.ok) {
      return {
        source: "research_paper",
        status: "error",
        provider,
        items: [],
        durationMs: Date.now() - started,
        queryUsed: trimmedQuery,
        error: {
          code: "HTTP_ERROR",
          message: `arXiv API returned HTTP ${response.status}.`,
          status: response.status,
        },
      };
    }

    const xml = await response.text();
    const parsed = parseArxivAtomFeed(xml);

    if (!parsed.valid) {
      return {
        source: "research_paper",
        status: "error",
        provider,
        items: [],
        durationMs: Date.now() - started,
        queryUsed: trimmedQuery,
        error: {
          code: "INVALID_RESPONSE",
          message: "arXiv API returned an invalid Atom XML feed.",
        },
      };
    }

    const { items } = deduplicateSources(parsed.entries);

    return {
      source: "research_paper",
      status: "ok",
      provider,
      items: items.slice(0, limit),
      durationMs: Date.now() - started,
      queryUsed: trimmedQuery,
      totalAvailable: parsed.totalResults,
    };
  } catch (error) {
    if (isTimeoutError(error)) {
      return {
        source: "research_paper",
        status: "timeout",
        provider,
        items: [],
        durationMs: Date.now() - started,
        queryUsed: trimmedQuery,
        error: {
          code: "TIMEOUT",
          message: "arXiv API request timed out.",
        },
      };
    }

    return {
      source: "research_paper",
      status: "error",
      provider,
      items: [],
      durationMs: Date.now() - started,
      queryUsed: trimmedQuery,
      error: {
        code: "NETWORK_ERROR",
        message: "Unable to reach arXiv API.",
      },
    };
  }
}
