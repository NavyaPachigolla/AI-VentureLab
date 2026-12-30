"use client";

import { AlertCircle, FileText, Loader2, Play, Sparkles } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";

import {
  AgentProgressPanel,
  type AgentProgressItem,
} from "@/components/research/agent-progress-panel";
import { ResearchHistoryList } from "@/components/research/research-history-list";
import { ResearchReportView } from "@/components/research/research-report-view";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import type {
  AgentExecutionRecord,
  FinalReportOutput,
  ResearchOrchestrationResult,
} from "@/lib/agents/types";
import type { ResearchRunWithDetails } from "@/lib/research-runs/repository";
import {
  SELECTABLE_RESEARCH_SOURCES,
  type SelectableResearchSource,
} from "@/lib/research/types";
import { RESEARCH_AGENT_NAMES } from "@/types/research";

const SOURCE_LABELS: Record<SelectableResearchSource, string> = {
  github: "GitHub",
  research_paper: "Research Papers (arXiv)",
  reddit: "Reddit",
  product_hunt: "Product Hunt",
  google_search: "Web Search",
};

type ProjectResearchRunnerProps = {
  projectId: string;
  projectName: string;
  projectIndustry: string | null;
  projectType: string;
  projectStage: string;
  initialRuns: ResearchRunWithDetails[];
  initialSchemaUnavailable?: boolean;
};

function runOutputsToProgress(
  run: ResearchRunWithDetails | null
): AgentProgressItem[] {
  if (!run) {
    return RESEARCH_AGENT_NAMES.map((agentName) => ({
      agentName,
      status: "not_started",
      startedAt: null,
      completedAt: null,
      errorMessage: null,
    }));
  }

  return run.agentOutputs.map((output) => ({
    agentName: output.agent_name,
    status: output.status,
    startedAt: output.started_at,
    completedAt: output.completed_at,
    errorMessage: output.error_message,
  }));
}

function orchestrationToProgress(
  result: ResearchOrchestrationResult
): AgentProgressItem[] {
  return RESEARCH_AGENT_NAMES.map((agentName) => {
    const rec = result.agents[agentName] as AgentExecutionRecord;
    return {
      agentName,
      status: rec.status,
      startedAt: rec.startedAt,
      completedAt: rec.completedAt,
      errorMessage: rec.error?.message ?? null,
    };
  });
}

export function ProjectResearchRunner({
  projectId,
  projectName,
  projectIndustry,
  projectType,
  projectStage,
  initialRuns,
  initialSchemaUnavailable = false,
}: ProjectResearchRunnerProps) {
  const router = useRouter();
  const [runs, setRuns] = useState<ResearchRunWithDetails[]>(initialRuns);
  const [schemaUnavailable, setSchemaUnavailable] = useState(
    initialSchemaUnavailable
  );
  const [selectedSources, setSelectedSources] = useState<
    SelectableResearchSource[]
  >([...SELECTABLE_RESEARCH_SOURCES]);
  const [isStarting, setIsStarting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [lastResult, setLastResult] = useState<
    (ResearchOrchestrationResult & { reportId?: string | null }) | null
  >(null);

  const submittingRef = useRef(false);

  const activeRun =
    runs.find((r) => r.status === "queued" || r.status === "running") ?? null;
  const latestRun = runs[0] ?? null;

  // Poll status endpoint only when an active run exists.
  useEffect(() => {
    if (!activeRun || schemaUnavailable) return;

    const intervalId = window.setInterval(async () => {
      try {
        const res = await fetch(
          `/api/projects/${encodeURIComponent(projectId)}/research`,
          { cache: "no-store" }
        );
        if (!res.ok) return;
        const data = (await res.json()) as {
          runs?: ResearchRunWithDetails[];
          activeRun?: ResearchRunWithDetails | null;
        };
        if (Array.isArray(data.runs)) {
          setRuns(data.runs);
        }
        if (!data.activeRun) {
          router.refresh();
        }
      } catch {
        // Ignore transient polling hiccups.
      }
    }, 3000);

    return () => {
      window.clearInterval(intervalId);
    };
  }, [activeRun, projectId, router, schemaUnavailable]);

  function toggleSource(source: SelectableResearchSource, checked: boolean) {
    setSelectedSources((current) => {
      if (checked) {
        return current.includes(source) ? current : [...current, source];
      }
      return current.filter((item) => item !== source);
    });
  }

  async function handleStartResearch() {
    if (submittingRef.current || isStarting || activeRun) return;
    if (selectedSources.length === 0) {
      setError("Select at least one research source before starting.");
      return;
    }

    submittingRef.current = true;
    setIsStarting(true);
    setError(null);
    setNotice(null);

    try {
      const response = await fetch(
        `/api/projects/${encodeURIComponent(projectId)}/research`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            sources: selectedSources,
            limitPerSource: 5,
          }),
        }
      );

      let payload: Record<string, unknown> = {};
      try {
        payload = (await response.json()) as Record<string, unknown>;
      } catch {
        setError("Unexpected response from the research API.");
        return;
      }

      if (!response.ok) {
        const message = [payload.error, payload.details]
          .filter((v): v is string => typeof v === "string" && v.trim().length > 0)
          .join(" ");
        setError(message || "Unable to start research right now.");
        return;
      }

      const result = payload as unknown as ResearchOrchestrationResult & {
        reportId?: string | null;
      };
      setLastResult(result);
      setNotice(
        result.persistenceNote ||
          (result.persisted
            ? "Research completed and saved to your workspace."
            : "Research completed, but results were not saved to Supabase.")
      );

      // Refresh persisted history if the run was saved.
      if (result.persisted) {
        try {
          const histRes = await fetch(
            `/api/projects/${encodeURIComponent(projectId)}/research`,
            { cache: "no-store" }
          );
          if (histRes.ok) {
            const histData = (await histRes.json()) as {
              runs?: ResearchRunWithDetails[];
            };
            if (Array.isArray(histData.runs)) {
              setRuns(histData.runs);
              setSchemaUnavailable(false);
            }
          }
        } catch {
          // Ignore refresh error; report is already displayed.
        }
        router.refresh();
      }
    } catch {
      setError("Network error while running research. Please try again.");
    } finally {
      setIsStarting(false);
      submittingRef.current = false;
    }
  }

  const progressItems = lastResult
    ? orchestrationToProgress(lastResult)
    : runOutputsToProgress(latestRun);
  const progressStatus = lastResult
    ? lastResult.status
    : isStarting
      ? "running"
      : latestRun?.status ?? null;

  return (
    <div className="space-y-6">
      <Card className="border-border/70">
        <CardHeader>
          <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
            <div className="space-y-1">
              <CardTitle className="flex items-center gap-2 text-base">
                <Sparkles className="size-4 text-primary" aria-hidden="true" />
                Run Multi-Agent Research
              </CardTitle>
              <CardDescription>
                Collect real evidence from selected sources and coordinate all
                six AI research agents for this project.
              </CardDescription>
            </div>

            <div className="flex shrink-0 items-center gap-2">
              {lastResult?.reportId ? (
                <Link
                  href={`/dashboard/reports/${lastResult.reportId}`}
                  className={buttonVariants({ variant: "outline" })}
                >
                  <FileText className="size-4" aria-hidden="true" />
                  View Report
                </Link>
              ) : null}
              <Button
                type="button"
                onClick={handleStartResearch}
                disabled={isStarting || Boolean(activeRun)}
              >
                {isStarting || activeRun ? (
                  <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                ) : (
                  <Play className="size-4" aria-hidden="true" />
                )}
                {isStarting
                  ? "Running Research..."
                  : activeRun
                    ? "Research In Progress"
                    : "Start Research"}
              </Button>
            </div>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          <div>
            <p className="mb-2 text-xs font-medium uppercase text-muted-foreground">
              Sources to Query
            </p>
            <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
              {SELECTABLE_RESEARCH_SOURCES.map((source) => {
                const checked = selectedSources.includes(source);
                const id = `research-source-${source}`;
                return (
                  <label
                    key={source}
                    htmlFor={id}
                    className="flex cursor-pointer items-center gap-2.5 rounded-lg border border-border/70 bg-background/70 px-3 py-2 text-sm"
                  >
                    <Checkbox
                      id={id}
                      checked={checked}
                      disabled={isStarting || Boolean(activeRun)}
                      onCheckedChange={(val) => toggleSource(source, val === true)}
                    />
                    <span>{SOURCE_LABELS[source]}</span>
                  </label>
                );
              })}
            </div>
          </div>

          {error ? (
            <div
              className="flex items-start gap-2 rounded-xl border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm text-destructive"
              role="alert"
            >
              <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
              <span>{error}</span>
            </div>
          ) : null}

          {notice ? (
            <p
              className="rounded-xl border border-border/70 bg-muted/40 px-4 py-3 text-sm text-foreground"
              role="status"
            >
              {notice}
            </p>
          ) : null}
        </CardContent>
      </Card>

      <AgentProgressPanel
        runStatus={progressStatus}
        items={progressItems}
        description={
          isStarting
            ? "Executing coordinator, external source connectors, and analysis agents…"
            : activeRun
              ? "Polling saved agent statuses every 3 seconds…"
              : latestRun || lastResult
                ? "Status reported from the most recent research run."
                : "No research run has been started for this project yet."
        }
      />

      {lastResult?.report && !lastResult.reportId ? (
        <div className="space-y-3">
          <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
            Generated Report Preview (Not Persisted)
          </p>
          <ResearchReportView
            report={lastResult.report as FinalReportOutput}
            project={{
              name: projectName,
              industry: projectIndustry,
              projectType,
              projectStage,
            }}
            existenceOutput={lastResult.agents.project_existence.output}
            competitorOutput={lastResult.agents.competitor_analysis.output}
            innovationOutput={lastResult.agents.innovation.output}
          />
        </div>
      ) : null}

      <ResearchHistoryList
        runs={runs}
        schemaUnavailable={schemaUnavailable}
      />
    </div>
  );
}
