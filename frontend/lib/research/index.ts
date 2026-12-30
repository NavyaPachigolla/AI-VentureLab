export { searchGitHub } from "@/lib/research/connectors/github";
export { searchResearchPapers } from "@/lib/research/connectors/arxiv";
export { searchReddit } from "@/lib/research/connectors/reddit";
export { searchProductHunt } from "@/lib/research/connectors/product-hunt";
export { searchWeb } from "@/lib/research/connectors/web-search";
export { runResearchSearch, RESEARCH_CONNECTORS } from "@/lib/research/orchestrator";
export { validateSearchRequest } from "@/lib/research/validate-search-request";
export type {
  ConnectorError,
  ConnectorOptions,
  ConnectorResult,
  FetchLike,
  NormalizedSource,
  ResearchConnectorErrorCode,
  ResearchConnectorStatus,
  ResearchSearchRequest,
  ResearchSearchResponse,
  SelectableResearchSource,
} from "@/lib/research/types";
