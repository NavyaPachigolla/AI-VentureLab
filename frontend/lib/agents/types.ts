import type {
  ConnectorResult,
  NormalizedSource,
  SelectableResearchSource,
} from "@/lib/research/types";
import type {
  AgentOutputStatus,
  ResearchAgentName,
  ResearchSourceType,
} from "@/types/database";

export type EvidenceStatus = "supported" | "inferred" | "unsupported";

export type ProjectBrief = {
  projectId: string;
  projectName: string;
  projectType: string;
  industry: string | null;
  shortDescription: string;
  problemStatement: string;
  solutionIdea: string;
  currentAlternative: string | null;
  primaryTargetUsers: string;
  userTypes: string[];
  targetGeography: string | null;
  researchGoals: string[];
  projectStage: string;
  knownCompetitors: string | null;
  technologiesConsidered: string | null;
  additionalNotes: string | null;
};

export type EvidenceItem = {
  id: string; // e.g., "SRC-1"
  sourceType: ResearchSourceType;
  title: string;
  url: string;
  description: string | null;
  publishedAt: string | null;
  metadata: Record<string, unknown>;
};

export type VerifiedCitation = {
  sourceId: string | null;
  url: string;
  title: string;
  sourceType: ResearchSourceType;
};

export type ClaimWithEvidence = {
  statement: string;
  kind: "fact" | "analysis" | "recommendation";
  evidenceStatus: EvidenceStatus;
  sourceIds: string[];
  urls: string[];
};

export type ResearchPlanOutput = {
  summary: string;
  selectedSources: SelectableResearchSource[];
  searchQueries: string[];
  focusAreas: string[];
  agentInstructions: Partial<Record<ResearchAgentName, string>>;
};

export type SimilarProject = {
  name: string;
  url: string | null;
  sourceId: string | null;
  sourceType: string;
  matchLevel: "high" | "medium" | "low";
  similarityReason: string;
  differences: string[];
  evidenceStatus: EvidenceStatus;
};

export type ProjectExistenceOutput = {
  summary: string;
  noEvidenceAvailable: boolean;
  existingSolutionLevel: "saturated" | "moderate" | "emerging" | "unknown";
  similarProjects: SimilarProject[];
  keyFindings: ClaimWithEvidence[];
  limitations: string[];
};

export type CompetitorEntry = {
  name: string;
  url: string | null;
  sourceId: string | null;
  category: "product" | "open_source" | "web_solution" | "other";
  features: string[];
  strengths: string[];
  weaknesses: string[];
  positioningSummary: string;
  evidenceStatus: EvidenceStatus;
};

export type CompetitorAnalysisOutput = {
  summary: string;
  noEvidenceAvailable: boolean;
  competitors: CompetitorEntry[];
  featureComparison: Array<{
    feature: string;
    notes: string;
    supportedBySourceIds: string[];
    evidenceStatus: EvidenceStatus;
  }>;
  keyFindings: ClaimWithEvidence[];
  limitations: string[];
};

export type FeedbackItem = {
  painPoint: string;
  category: "complaint" | "unmet_need" | "workflow_friction" | "pricing" | "other";
  evidenceQuote: string | null;
  interpretation: string;
  sourceId: string | null;
  url: string | null;
  evidenceStatus: EvidenceStatus;
};

export type UserFeedbackOutput = {
  summary: string;
  noEvidenceAvailable: boolean;
  actualEvidenceCount: number;
  painPoints: FeedbackItem[];
  unmetNeeds: string[];
  limitations: string[];
};

export type InnovationRecommendation = {
  title: string;
  description: string;
  whyUseful: string;
  priority: "high" | "medium" | "low";
  basedOn: string[];
  supportingSourceIds: string[];
  evidenceStatus: EvidenceStatus;
};

export type InnovationOutput = {
  summary: string;
  missingFeatures: string[];
  opportunities: string[];
  recommendations: InnovationRecommendation[];
  limitations: string[];
};

export type FinalReportOutput = {
  title: string;
  executiveSummary: string;
  facts: ClaimWithEvidence[];
  analysis: ClaimWithEvidence[];
  recommendations: InnovationRecommendation[];
  similarProjects: SimilarProject[];
  competitors: CompetitorEntry[];
  userPainPoints: FeedbackItem[];
  sources: VerifiedCitation[];
  unavailableSources: Array<{
    source: SelectableResearchSource;
    status: ConnectorResult["status"];
    reason: string;
  }>;
  limitations: string[];
  verification: {
    totalEvidenceSources: number;
    verifiedCitationsCount: number;
    droppedUnverifiedUrls: number;
    unsupportedClaimsCount: number;
  };
};

export type AgentExecutionStatus = AgentOutputStatus | "skipped";

export type AgentExecutionError = {
  code: string;
  message: string;
  status?: number;
};

export type AgentExecutionRecord<TOutput = unknown> = {
  agentName: ResearchAgentName;
  status: AgentExecutionStatus;
  output: TOutput | null;
  error: AgentExecutionError | null;
  startedAt: string | null;
  completedAt: string | null;
  durationMs: number;
  attempts: number;
  warnings: string[];
};

export type ResearchOrchestrationResult = {
  projectId: string;
  status: "completed" | "partial" | "failed";
  provider: string;
  model: string | null;
  startedAt: string;
  completedAt: string;
  durationMs: number;
  partialFailure: boolean;
  plan: ResearchPlanOutput | null;
  connectorResults: Record<string, ConnectorResult>;
  evidence: EvidenceItem[];
  agents: {
    research_coordinator: AgentExecutionRecord<ResearchPlanOutput>;
    project_existence: AgentExecutionRecord<ProjectExistenceOutput>;
    competitor_analysis: AgentExecutionRecord<CompetitorAnalysisOutput>;
    user_feedback: AgentExecutionRecord<UserFeedbackOutput>;
    innovation: AgentExecutionRecord<InnovationOutput>;
    report_generation: AgentExecutionRecord<FinalReportOutput>;
  };
  report: FinalReportOutput | null;
  error?: AgentExecutionError;
  runId: string | null;
  persisted: boolean;
  persistenceNote: string;
};

export type SourceCollectionSummary = {
  items: NormalizedSource[];
  connectorResults: Record<string, ConnectorResult>;
  duplicatesRemoved: number;
};
