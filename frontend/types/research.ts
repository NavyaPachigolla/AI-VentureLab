import type {
  AgentOutputStatus,
  JsonObject,
  ResearchAgentName,
  ResearchRunStatus,
  ResearchSourceType,
} from "@/types/database";

export type {
  AgentOutputStatus,
  JsonObject,
  ResearchAgentName,
  ResearchRunStatus,
  ResearchSourceType,
};

export const RESEARCH_RUN_STATUSES: readonly ResearchRunStatus[] = [
  "queued",
  "running",
  "completed",
  "failed",
] as const;

export const RESEARCH_AGENT_NAMES: readonly ResearchAgentName[] = [
  "research_coordinator",
  "project_existence",
  "competitor_analysis",
  "user_feedback",
  "innovation",
  "report_generation",
] as const;

export const RESEARCH_AGENT_LABELS: Record<ResearchAgentName, string> = {
  research_coordinator: "Research Coordinator Agent",
  project_existence: "Project Existence Agent",
  competitor_analysis: "Competitor Analysis Agent",
  user_feedback: "User Feedback Agent",
  innovation: "Innovation Agent",
  report_generation: "Report Generation Agent",
};

export const RESEARCH_SOURCE_TYPES: readonly ResearchSourceType[] = [
  "google_search",
  "github",
  "product_hunt",
  "reddit",
  "research_paper",
  "web",
  "other",
] as const;

export type ResearchRun = {
  id: string;
  projectId: string;
  status: ResearchRunStatus;
  startedAt: string | null;
  completedAt: string | null;
  errorMessage: string | null;
  createdAt: string;
  updatedAt: string;
};

export type AgentOutput = {
  id: string;
  researchRunId: string;
  agentName: ResearchAgentName;
  status: AgentOutputStatus;
  output: JsonObject;
  errorMessage: string | null;
  startedAt: string | null;
  completedAt: string | null;
  createdAt: string;
};

export type ResearchSource = {
  id: string;
  researchRunId: string;
  sourceType: ResearchSourceType;
  title: string;
  url: string;
  description: string | null;
  publishedAt: string | null;
  metadata: JsonObject;
  createdAt: string;
};

export type Report = {
  id: string;
  researchRunId: string;
  projectId: string;
  title: string;
  content: JsonObject;
  summary: string | null;
  createdAt: string;
  updatedAt: string;
};
