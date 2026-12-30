import { searchResearchPapers } from "@/lib/research/connectors/arxiv";
import { searchGitHub } from "@/lib/research/connectors/github";
import { searchProductHunt } from "@/lib/research/connectors/product-hunt";
import { searchReddit } from "@/lib/research/connectors/reddit";
import { searchWeb } from "@/lib/research/connectors/web-search";
import { normalizeUrlForDedup } from "@/lib/research/http";
import type {
  ConnectorOptions,
  ConnectorResult,
  ResearchSearchRequest,
  ResearchSearchResponse,
  SelectableResearchSource,
} from "@/lib/research/types";

export type ConnectorFn = (
  query: string,
  options?: ConnectorOptions
) => Promise<ConnectorResult>;

export const RESEARCH_CONNECTORS: Record<SelectableResearchSource, ConnectorFn> = {
  github: searchGitHub,
  research_paper: searchResearchPapers,
  reddit: searchReddit,
  product_hunt: searchProductHunt,
  google_search: searchWeb,
};

export type OrchestratorOptions = ConnectorOptions & {
  connectors?: Partial<Record<SelectableResearchSource, ConnectorFn>>;
};

export async function runResearchSearch(
  request: ResearchSearchRequest,
  options: OrchestratorOptions = {}
): Promise<ResearchSearchResponse> {
  const { query, sources, limitPerSource } = request;
  const registry = { ...RESEARCH_CONNECTORS, ...options.connectors };

  const settled = await Promise.allSettled(
    sources.map((source) =>
      registry[source](query, {
        limit: limitPerSource,
        timeoutMs: options.timeoutMs,
        fetchImpl: options.fetchImpl,
        env: options.env,
      })
    )
  );

  const resultsBySource: Record<string, ConnectorResult> = {};
  const globalSeenUrls = new Set<string>();
  let totalResults = 0;
  let succeeded = 0;
  let failed = 0;
  let notConfigured = 0;
  let duplicatesRemoved = 0;

  settled.forEach((outcome, index) => {
    const source = sources[index];
    let result: ConnectorResult;

    if (outcome.status === "fulfilled") {
      result = outcome.value;
    } else {
      result = {
        source,
        status: "error",
        provider: source,
        items: [],
        durationMs: 0,
        queryUsed: query,
        error: {
          code: "NETWORK_ERROR",
          message: `Connector "${source}" failed unexpectedly.`,
        },
      };
    }

    if (result.status === "ok") {
      succeeded += 1;
      const uniqueItems = [];
      for (const item of result.items) {
        const key = normalizeUrlForDedup(item.url);
        if (globalSeenUrls.has(key)) {
          duplicatesRemoved += 1;
          continue;
        }
        globalSeenUrls.add(key);
        uniqueItems.push(item);
      }
      result = { ...result, items: uniqueItems };
      totalResults += uniqueItems.length;
    } else if (result.status === "not_configured") {
      notConfigured += 1;
    } else {
      failed += 1;
    }

    resultsBySource[source] = result;
  });

  const partialFailure =
    failed > 0 || (notConfigured > 0 && succeeded > 0);

  return {
    query,
    requestedSources: sources,
    resultsBySource,
    totalResults,
    partialFailure,
    summary: {
      succeeded,
      failed,
      notConfigured,
      duplicatesRemoved,
    },
  };
}
