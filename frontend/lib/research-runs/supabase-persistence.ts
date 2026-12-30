import type { SupabaseClient } from "@supabase/supabase-js";

import type { ResearchPersistenceRepository } from "@/lib/agents/persistence";
import type {
  AgentExecutionRecord,
  EvidenceItem,
  FinalReportOutput,
} from "@/lib/agents/types";
import { RESEARCH_AGENT_NAMES } from "@/types/research";
import type {
  AgentOutputStatus,
  Database,
  JsonObject,
  ResearchRunStatus,
} from "@/types/database";

type SupabaseDbClient = SupabaseClient<Database>;

export type PersistenceOptions = {
  supabase: SupabaseDbClient;
  userId: string;
};

function mapAgentStatusToDb(status: AgentExecutionRecord["status"]): AgentOutputStatus {
  if (status === "skipped") return "failed";
  return status;
}

/**
 * Supabase-backed implementation of ResearchPersistenceRepository.
 * Always uses the authenticated user's Supabase client (never a service-role key),
 * enforcing ownership through both explicit user_id checks and Phase 8 RLS policies.
 */
export class SupabaseResearchPersistence implements ResearchPersistenceRepository {
  private readonly supabase: SupabaseDbClient;
  private readonly userId: string;
  private runProjectMap = new Map<string, string>();
  public readonly errors: string[] = [];

  constructor(options: PersistenceOptions) {
    this.supabase = options.supabase;
    this.userId = options.userId;
  }

  private recordError(operation: string, message: string) {
    this.errors.push(`${operation}: ${message}`);
  }

  async createRun(projectId: string): Promise<{ runId: string } | null> {
    try {
      // Confirm ownership explicitly before creating a run.
      const { data: project, error: ownerError } = await this.supabase
        .from("projects")
        .select("id")
        .eq("id", projectId)
        .eq("user_id", this.userId)
        .maybeSingle();

      if (ownerError) {
        this.recordError("createRun(ownership)", ownerError.message);
        return null;
      }

      if (!project) {
        this.recordError("createRun(ownership)", "Project not found or not owned by user.");
        return null;
      }

      const { data: run, error: runError } = await this.supabase
        .from("research_runs")
        .insert({
          project_id: projectId,
          status: "queued",
        })
        .select("id")
        .single();

      if (runError || !run) {
        this.recordError(
          "createRun(insert)",
          runError?.message ?? "Failed to create research run."
        );
        return null;
      }

      this.runProjectMap.set(run.id, projectId);

      // Seed all 6 agent_outputs rows as queued so polling displays real initial status.
      const initialOutputs = RESEARCH_AGENT_NAMES.map((agentName) => ({
        research_run_id: run.id,
        agent_name: agentName,
        status: "queued" as const,
        output: {} as JsonObject,
      }));

      const { error: seedError } = await this.supabase
        .from("agent_outputs")
        .upsert(initialOutputs, { onConflict: "research_run_id,agent_name" });

      if (seedError) {
        this.recordError("createRun(seed_agents)", seedError.message);
      }

      return { runId: run.id };
    } catch (error) {
      this.recordError(
        "createRun",
        error instanceof Error ? error.message : "Unknown persistence error."
      );
      return null;
    }
  }

  async updateRunStatus(
    runId: string,
    status: ResearchRunStatus,
    errorMessage?: string | null
  ): Promise<void> {
    try {
      const now = new Date().toISOString();
      const updatePayload: Database["public"]["Tables"]["research_runs"]["Update"] = {
        status,
        error_message: errorMessage ?? null,
      };

      if (status === "running") {
        updatePayload.started_at = now;
      } else if (status === "completed" || status === "failed") {
        updatePayload.completed_at = now;
      }

      const { error } = await this.supabase
        .from("research_runs")
        .update(updatePayload)
        .eq("id", runId);

      if (error) {
        this.recordError("updateRunStatus", error.message);
        return;
      }

      const projectId = this.runProjectMap.get(runId);
      if (projectId) {
        const projectStatus =
          status === "running" || status === "queued"
            ? "Analyzing"
            : status === "completed"
              ? "Completed"
              : "Draft";

        const { error: projErr } = await this.supabase
          .from("projects")
          .update({ status: projectStatus })
          .eq("id", projectId)
          .eq("user_id", this.userId);

        if (projErr) {
          this.recordError("updateProjectStatus", projErr.message);
        }
      }
    } catch (error) {
      this.recordError(
        "updateRunStatus",
        error instanceof Error ? error.message : "Unknown persistence error."
      );
    }
  }

  async saveAgentOutput(
    runId: string,
    record: AgentExecutionRecord
  ): Promise<void> {
    try {
      const outputPayload: JsonObject =
        record.output && typeof record.output === "object"
          ? {
              ...(record.output as JsonObject),
              warnings: record.warnings,
              attempts: record.attempts,
            }
          : {
              skipped: record.status === "skipped",
              warnings: record.warnings,
              attempts: record.attempts,
            };

      const { error } = await this.supabase.from("agent_outputs").upsert(
        {
          research_run_id: runId,
          agent_name: record.agentName,
          status: mapAgentStatusToDb(record.status),
          output: outputPayload,
          error_message: record.error?.message ?? null,
          started_at: record.startedAt,
          completed_at: record.completedAt,
        },
        { onConflict: "research_run_id,agent_name" }
      );

      if (error) {
        this.recordError(`saveAgentOutput(${record.agentName})`, error.message);
      }
    } catch (error) {
      this.recordError(
        `saveAgentOutput(${record.agentName})`,
        error instanceof Error ? error.message : "Unknown persistence error."
      );
    }
  }

  async saveSources(runId: string, sources: EvidenceItem[]): Promise<void> {
    if (sources.length === 0) return;

    try {
      const rows = sources.map((source) => ({
        research_run_id: runId,
        source_type: source.sourceType,
        title: source.title,
        url: source.url,
        description: source.description,
        published_at: source.publishedAt,
        metadata: {
          ...source.metadata,
          sourceId: source.id,
        } as JsonObject,
      }));

      const { error } = await this.supabase
        .from("sources")
        .upsert(rows, { onConflict: "research_run_id,url" });

      if (error) {
        this.recordError("saveSources", error.message);
      }
    } catch (error) {
      this.recordError(
        "saveSources",
        error instanceof Error ? error.message : "Unknown persistence error."
      );
    }
  }

  async saveReport(
    runId: string,
    projectId: string,
    report: FinalReportOutput
  ): Promise<void> {
    try {
      const { error } = await this.supabase.from("reports").upsert(
        {
          research_run_id: runId,
          project_id: projectId,
          title: report.title,
          summary: report.executiveSummary,
          content: report as unknown as JsonObject,
        },
        { onConflict: "research_run_id" }
      );

      if (error) {
        this.recordError("saveReport", error.message);
      }
    } catch (error) {
      this.recordError(
        "saveReport",
        error instanceof Error ? error.message : "Unknown persistence error."
      );
    }
  }
}
