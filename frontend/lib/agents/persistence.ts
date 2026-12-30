import type {
  AgentExecutionRecord,
  EvidenceItem,
  FinalReportOutput,
} from "@/lib/agents/types";
import type { ResearchRunStatus } from "@/types/database";

/**
 * Persistence abstraction decoupling multi-agent orchestration from Supabase.
 * Connect a Supabase implementation in Phase 11 after applying the Phase 8 migration.
 */
export interface ResearchPersistenceRepository {
  createRun(projectId: string): Promise<{ runId: string } | null>;
  updateRunStatus(
    runId: string,
    status: ResearchRunStatus,
    errorMessage?: string | null
  ): Promise<void>;
  saveAgentOutput(
    runId: string,
    record: AgentExecutionRecord
  ): Promise<void>;
  saveSources(runId: string, sources: EvidenceItem[]): Promise<void>;
  saveReport(
    runId: string,
    projectId: string,
    report: FinalReportOutput
  ): Promise<void>;
}

export class NoOpResearchPersistence implements ResearchPersistenceRepository {
  async createRun(): Promise<null> {
    return null;
  }

  async updateRunStatus(): Promise<void> {}

  async saveAgentOutput(): Promise<void> {}

  async saveSources(): Promise<void> {}

  async saveReport(): Promise<void> {}
}
