import { runCompetitorAnalysisAgent } from "@/lib/agents/agents/competitor-analysis";
import { runInnovationAgent } from "@/lib/agents/agents/innovation";
import { runProjectExistenceAgent } from "@/lib/agents/agents/project-existence";
import { runReportGenerationAgent } from "@/lib/agents/agents/report-generation";
import {
  runResearchCoordinatorAgent,
  type AgentRunResult,
} from "@/lib/agents/agents/research-coordinator";
import { runUserFeedbackAgent } from "@/lib/agents/agents/user-feedback";
import { buildEvidenceRegistry } from "@/lib/agents/evidence";
import { createLlmClient } from "@/lib/agents/llm/provider";
import type { LlmClient } from "@/lib/agents/llm/types";
import {
  NoOpResearchPersistence,
  type ResearchPersistenceRepository,
} from "@/lib/agents/persistence";
import type {
  AgentExecutionRecord,
  CompetitorAnalysisOutput,
  FinalReportOutput,
  InnovationOutput,
  ProjectBrief,
  ProjectExistenceOutput,
  ResearchOrchestrationResult,
  ResearchPlanOutput,
  UserFeedbackOutput,
} from "@/lib/agents/types";
import { runResearchSearch } from "@/lib/research/orchestrator";
import type {
  ConnectorResult,
  NormalizedSource,
  ResearchSearchRequest,
  ResearchSearchResponse,
  SelectableResearchSource,
} from "@/lib/research/types";
import type { ResearchAgentName } from "@/types/database";

export type ResearchSearchRunner = (
  request: ResearchSearchRequest
) => Promise<ResearchSearchResponse>;

export type OrchestratorOptions = {
  llmClient?: LlmClient;
  searchRunner?: ResearchSearchRunner;
  persistence?: ResearchPersistenceRepository;
  sourcesOverride?: SelectableResearchSource[];
  limitPerSource?: number;
  agentTimeoutMs?: number;
  env?: Record<string, string | undefined>;
};

function makeSkippedRecord<T>(
  agentName: ResearchAgentName,
  reason: string
): AgentExecutionRecord<T> {
  return {
    agentName,
    status: "skipped",
    output: null,
    error: { code: "SKIPPED", message: reason },
    startedAt: null,
    completedAt: null,
    durationMs: 0,
    attempts: 0,
    warnings: [],
  };
}

async function executeAgentOnce<T>(
  agentName: ResearchAgentName,
  executedAgents: Set<ResearchAgentName>,
  runner: () => Promise<AgentRunResult<T>>
): Promise<AgentExecutionRecord<T>> {
  if (executedAgents.has(agentName)) {
    return makeSkippedRecord<T>(
      agentName,
      `Duplicate execution prevented for ${agentName}.`
    );
  }
  executedAgents.add(agentName);

  const startedMs = Date.now();
  const startedAt = new Date(startedMs).toISOString();

  try {
    const result = await runner();
    const completedMs = Date.now();
    const completedAt = new Date(completedMs).toISOString();

    if (result.ok) {
      return {
        agentName,
        status: "completed",
        output: result.output,
        error: null,
        startedAt,
        completedAt,
        durationMs: completedMs - startedMs,
        attempts: result.attempts,
        warnings: result.warnings,
      };
    }

    return {
      agentName,
      status: "failed",
      output: null,
      error: result.error,
      startedAt,
      completedAt,
      durationMs: completedMs - startedMs,
      attempts: result.attempts,
      warnings: [],
    };
  } catch (error) {
    const completedMs = Date.now();
    return {
      agentName,
      status: "failed",
      output: null,
      error: {
        code: "AGENT_RUNTIME_ERROR",
        message:
          error instanceof Error
            ? error.message
            : `Unexpected failure in ${agentName}.`,
      },
      startedAt,
      completedAt: new Date(completedMs).toISOString(),
      durationMs: completedMs - startedMs,
      attempts: 1,
      warnings: [],
    };
  }
}

export async function runMultiAgentResearch(
  brief: ProjectBrief,
  options: OrchestratorOptions = {}
): Promise<ResearchOrchestrationResult> {
  const overallStartMs = Date.now();
  const overallStartedAt = new Date(overallStartMs).toISOString();

  const llm =
    options.llmClient ?? createLlmClient({ env: options.env });
  const searchRunner: ResearchSearchRunner =
    options.searchRunner ??
    ((req) => runResearchSearch(req, { env: options.env }));
  const persistence =
    options.persistence ?? new NoOpResearchPersistence();
  const limitPerSource = options.limitPerSource ?? 5;
  const agentTimeoutMs = options.agentTimeoutMs;

  const executedAgents = new Set<ResearchAgentName>();
  const persistenceRun = await persistence.createRun(brief.projectId);
  const runId = persistenceRun?.runId ?? null;
  const isPersisted =
    Boolean(runId) && !(persistence instanceof NoOpResearchPersistence);

  const persistenceNote = isPersisted
    ? "Research run persisted to Supabase."
    : "Results were not persisted to Supabase (apply the Phase 8 migration and ensure Supabase is active).";

  // Fail fast with a clear configuration error if no LLM API key is set.
  if (!llm.isConfigured()) {
    const configError = {
      code: "MISSING_CREDENTIALS",
      message:
        `LLM provider "${llm.provider}" is not configured. Set the required server-side API key (e.g., GEMINI_API_KEY) before running multi-agent research.`,
    };

    const coordinator = makeSkippedRecord<ResearchPlanOutput>(
      "research_coordinator",
      configError.message
    );
    coordinator.status = "failed";
    coordinator.error = configError;

    const completedMs = Date.now();
    if (persistenceRun) {
      await persistence.updateRunStatus(
        persistenceRun.runId,
        "failed",
        configError.message
      );
    }

    return {
      projectId: brief.projectId,
      status: "failed",
      provider: llm.provider,
      model: llm.model,
      startedAt: overallStartedAt,
      completedAt: new Date(completedMs).toISOString(),
      durationMs: completedMs - overallStartMs,
      partialFailure: false,
      plan: null,
      connectorResults: {},
      evidence: [],
      agents: {
        research_coordinator: coordinator,
        project_existence: makeSkippedRecord("project_existence", "LLM not configured."),
        competitor_analysis: makeSkippedRecord("competitor_analysis", "LLM not configured."),
        user_feedback: makeSkippedRecord("user_feedback", "LLM not configured."),
        innovation: makeSkippedRecord("innovation", "LLM not configured."),
        report_generation: makeSkippedRecord("report_generation", "LLM not configured."),
      },
      report: null,
      error: configError,
      runId,
      persisted: isPersisted,
      persistenceNote,
    };
  }

  if (persistenceRun) {
    await persistence.updateRunStatus(persistenceRun.runId, "running");
  }

  // Stage 1: Research Coordinator Agent creates plan.
  const coordinatorRecord = await executeAgentOnce<ResearchPlanOutput>(
    "research_coordinator",
    executedAgents,
    () =>
      runResearchCoordinatorAgent(brief, llm, {
        sourcesOverride: options.sourcesOverride,
        timeoutMs: agentTimeoutMs,
      })
  );

  if (persistenceRun) {
    await persistence.saveAgentOutput(persistenceRun.runId, coordinatorRecord);
  }

  if (coordinatorRecord.status !== "completed" || !coordinatorRecord.output) {
    const completedMs = Date.now();
    const err = coordinatorRecord.error ?? {
      code: "COORDINATOR_FAILED",
      message: "Research Coordinator Agent failed to produce a research plan.",
    };

    if (persistenceRun) {
      await persistence.updateRunStatus(
        persistenceRun.runId,
        "failed",
        err.message
      );
    }

    return {
      projectId: brief.projectId,
      status: "failed",
      provider: llm.provider,
      model: llm.model,
      startedAt: overallStartedAt,
      completedAt: new Date(completedMs).toISOString(),
      durationMs: completedMs - overallStartMs,
      partialFailure: false,
      plan: null,
      connectorResults: {},
      evidence: [],
      agents: {
        research_coordinator: coordinatorRecord,
        project_existence: makeSkippedRecord("project_existence", "Coordinator failed."),
        competitor_analysis: makeSkippedRecord("competitor_analysis", "Coordinator failed."),
        user_feedback: makeSkippedRecord("user_feedback", "Coordinator failed."),
        innovation: makeSkippedRecord("innovation", "Coordinator failed."),
        report_generation: makeSkippedRecord("report_generation", "Coordinator failed."),
      },
      report: null,
      error: err,
      runId,
      persisted: isPersisted,
      persistenceNote,
    };
  }

  const plan = coordinatorRecord.output;

  // Stage 2: Execute Phase 9 connectors across planned queries (merging into one verified registry).
  const collectedSources: NormalizedSource[] = [];
  const mergedConnectorResults: Record<string, ConnectorResult> = {};
  let anyConnectorFailure = false;

  const queryRuns = await Promise.allSettled(
    plan.searchQueries.map((query) =>
      searchRunner({
        query,
        sources: plan.selectedSources,
        limitPerSource,
      })
    )
  );

  for (const outcome of queryRuns) {
    if (outcome.status === "rejected") {
      anyConnectorFailure = true;
      continue;
    }

    const res = outcome.value;
    if (res.partialFailure) {
      anyConnectorFailure = true;
    }

    for (const [sourceKey, connResult] of Object.entries(res.resultsBySource)) {
      if (connResult.status === "ok") {
        collectedSources.push(...connResult.items);
      } else if (connResult.status !== "not_configured") {
        anyConnectorFailure = true;
      }

      const existing = mergedConnectorResults[sourceKey];
      if (!existing) {
        mergedConnectorResults[sourceKey] = {
          ...connResult,
          items: [...connResult.items],
        };
      } else {
        const mergedStatus =
          existing.status === "ok" || connResult.status === "ok"
            ? "ok"
            : existing.status;
        mergedConnectorResults[sourceKey] = {
          ...existing,
          status: mergedStatus,
          items: [...existing.items, ...connResult.items],
          durationMs: existing.durationMs + connResult.durationMs,
        };
      }
    }
  }

  const evidenceRegistry = buildEvidenceRegistry(collectedSources);
  if (persistenceRun && evidenceRegistry.items.length > 0) {
    await persistence.saveSources(persistenceRun.runId, evidenceRegistry.items);
  }

  // Stage 3: Run existence, competitor, and feedback agents concurrently (isolated).
  const [existenceRecord, competitorRecord, feedbackRecord] = await Promise.all([
    executeAgentOnce<ProjectExistenceOutput>(
      "project_existence",
      executedAgents,
      () =>
        runProjectExistenceAgent(brief, evidenceRegistry, llm, {
          instruction: plan.agentInstructions.project_existence,
          timeoutMs: agentTimeoutMs,
        })
    ),
    executeAgentOnce<CompetitorAnalysisOutput>(
      "competitor_analysis",
      executedAgents,
      () =>
        runCompetitorAnalysisAgent(brief, evidenceRegistry, llm, {
          instruction: plan.agentInstructions.competitor_analysis,
          timeoutMs: agentTimeoutMs,
        })
    ),
    executeAgentOnce<UserFeedbackOutput>(
      "user_feedback",
      executedAgents,
      () =>
        runUserFeedbackAgent(brief, evidenceRegistry, llm, {
          instruction: plan.agentInstructions.user_feedback,
          timeoutMs: agentTimeoutMs,
        })
    ),
  ]);

  if (persistenceRun) {
    await Promise.all([
      persistence.saveAgentOutput(persistenceRun.runId, existenceRecord),
      persistence.saveAgentOutput(persistenceRun.runId, competitorRecord),
      persistence.saveAgentOutput(persistenceRun.runId, feedbackRecord),
    ]);
  }

  // Stage 4: Innovation Agent synthesizes available upstream findings.
  const innovationRecord = await executeAgentOnce<InnovationOutput>(
    "innovation",
    executedAgents,
    () =>
      runInnovationAgent(
        brief,
        evidenceRegistry,
        llm,
        {
          existence: existenceRecord.output,
          competitors: competitorRecord.output,
          feedback: feedbackRecord.output,
        },
        {
          instruction: plan.agentInstructions.innovation,
          timeoutMs: agentTimeoutMs,
        }
      )
  );

  if (persistenceRun) {
    await persistence.saveAgentOutput(persistenceRun.runId, innovationRecord);
  }

  // Stage 5: Report Generation Agent produces final evidence-backed report.
  const reportRecord = await executeAgentOnce<FinalReportOutput>(
    "report_generation",
    executedAgents,
    () =>
      runReportGenerationAgent(
        brief,
        evidenceRegistry,
        llm,
        {
          plan,
          connectorResults: mergedConnectorResults,
          existence: existenceRecord,
          competitors: competitorRecord,
          feedback: feedbackRecord,
          innovation: innovationRecord,
        },
        {
          instruction: plan.agentInstructions.report_generation,
          timeoutMs: agentTimeoutMs,
        }
      )
  );

  if (persistenceRun) {
    await persistence.saveAgentOutput(persistenceRun.runId, reportRecord);
    if (reportRecord.output) {
      await persistence.saveReport(
        persistenceRun.runId,
        brief.projectId,
        reportRecord.output
      );
    }
  }

  const allAgentRecords = [
    coordinatorRecord,
    existenceRecord,
    competitorRecord,
    feedbackRecord,
    innovationRecord,
    reportRecord,
  ];
  const anyAgentFailed = allAgentRecords.some(
    (rec) => rec.status === "failed"
  );
  const partialFailure = anyAgentFailed || anyConnectorFailure;

  const overallStatus: ResearchOrchestrationResult["status"] =
    reportRecord.status !== "completed"
      ? "failed"
      : partialFailure
        ? "partial"
        : "completed";

  if (persistenceRun) {
    await persistence.updateRunStatus(
      persistenceRun.runId,
      overallStatus === "failed" ? "failed" : "completed",
      reportRecord.error?.message ?? null
    );
  }

  const completedMs = Date.now();

  return {
    projectId: brief.projectId,
    status: overallStatus,
    provider: llm.provider,
    model: llm.model,
    startedAt: overallStartedAt,
    completedAt: new Date(completedMs).toISOString(),
    durationMs: completedMs - overallStartMs,
    partialFailure,
    plan,
    connectorResults: mergedConnectorResults,
    evidence: evidenceRegistry.items,
    agents: {
      research_coordinator: coordinatorRecord,
      project_existence: existenceRecord,
      competitor_analysis: competitorRecord,
      user_feedback: feedbackRecord,
      innovation: innovationRecord,
      report_generation: reportRecord,
    },
    report: reportRecord.output,
    error: overallStatus === "failed" ? reportRecord.error ?? undefined : undefined,
    runId,
    persisted: isPersisted,
    persistenceNote,
  };
}
