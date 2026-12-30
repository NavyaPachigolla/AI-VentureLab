import type { JsonObject, ResearchSourceType } from "@/types/database";

export type SelectableResearchSource =
  | "github"
  | "research_paper"
  | "reddit"
  | "product_hunt"
  | "google_search";

export const SELECTABLE_RESEARCH_SOURCES: readonly SelectableResearchSource[] = [
  "github",
  "research_paper",
  "reddit",
  "product_hunt",
  "google_search",
] as const;

export type ResearchConnectorStatus =
  | "ok"
  | "not_configured"
  | "rate_limited"
  | "timeout"
  | "error";

export type ResearchConnectorErrorCode =
  | "MISSING_CREDENTIALS"
  | "RATE_LIMITED"
  | "TIMEOUT"
  | "NETWORK_ERROR"
  | "HTTP_ERROR"
  | "INVALID_RESPONSE"
  | "AUTH_ERROR";

export type NormalizedSource = {
  sourceType: ResearchSourceType;
  title: string;
  url: string;
  description: string | null;
  publishedAt: string | null;
  metadata: JsonObject;
};

export type ConnectorError = {
  code: ResearchConnectorErrorCode;
  message: string;
  status?: number;
  retryAfterSeconds?: number;
};

export type ConnectorResult = {
  source: SelectableResearchSource;
  status: ResearchConnectorStatus;
  provider: string;
  items: NormalizedSource[];
  error?: ConnectorError;
  durationMs: number;
  queryUsed: string;
  totalAvailable?: number;
  note?: string;
};

export type ResearchSearchRequest = {
  query: string;
  sources: SelectableResearchSource[];
  limitPerSource: number;
};

export type ResearchSearchResponse = {
  query: string;
  requestedSources: SelectableResearchSource[];
  resultsBySource: Record<string, ConnectorResult>;
  totalResults: number;
  partialFailure: boolean;
  summary: {
    succeeded: number;
    failed: number;
    notConfigured: number;
    duplicatesRemoved: number;
  };
};

export type FetchLike = (
  input: string | URL | Request,
  init?: RequestInit
) => Promise<Response>;

export type ConnectorOptions = {
  limit?: number;
  timeoutMs?: number;
  fetchImpl?: FetchLike;
  env?: Record<string, string | undefined>;
};
