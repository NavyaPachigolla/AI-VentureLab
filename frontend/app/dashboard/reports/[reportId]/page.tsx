import { AlertCircle, ArrowLeft, FolderKanban } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";

import { DashboardShell } from "@/components/dashboard/dashboard-shell";
import { ResearchReportView } from "@/components/research/research-report-view";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type {
  CompetitorAnalysisOutput,
  FinalReportOutput,
  InnovationOutput,
  ProjectExistenceOutput,
} from "@/lib/agents/types";
import { isValidProjectId } from "@/lib/projects/validate-project-payload";
import {
  getReportViewById,
  isResearchSchemaMissingError,
  type FullReportView,
} from "@/lib/research-runs/repository";
import { classifyProjectError } from "@/lib/supabase/errors";

export const dynamic = "force-dynamic";

type ReportDetailPageProps = {
  params: Promise<{ reportId: string }>;
};

export default async function ReportDetailPage({
  params,
}: ReportDetailPageProps) {
  const { reportId } = await params;

  if (!isValidProjectId(reportId)) {
    notFound();
  }

  let view: FullReportView | null = null;
  let loadError: string | null = null;

  try {
    view = await getReportViewById(reportId);
  } catch (error) {
    if (isResearchSchemaMissingError(error)) {
      loadError =
        "Research report tables are not migrated in Supabase yet. Apply the Phase 8 migration first.";
    } else {
      console.error("Failed to load report:", error);
      loadError = classifyProjectError(error).message;
    }
  }

  if (loadError) {
    return (
      <DashboardShell title="Research Report">
        <div className="mx-auto max-w-4xl">
          <Card className="border-destructive/40 bg-destructive/5">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-destructive">
                <AlertCircle className="size-5" aria-hidden="true" />
                Unable to load report
              </CardTitle>
            </CardHeader>
            <CardContent className="text-sm text-muted-foreground">
              {loadError}
            </CardContent>
          </Card>
        </div>
      </DashboardShell>
    );
  }

  if (!view) {
    notFound();
  }

  const content = (view.report.content ?? {}) as Partial<FinalReportOutput>;
  const safeReport: FinalReportOutput = {
    title: content.title ?? view.report.title,
    executiveSummary:
      content.executiveSummary ??
      view.report.summary ??
      "No executive summary was recorded for this report.",
    facts: Array.isArray(content.facts) ? content.facts : [],
    analysis: Array.isArray(content.analysis) ? content.analysis : [],
    recommendations: Array.isArray(content.recommendations)
      ? content.recommendations
      : [],
    similarProjects: Array.isArray(content.similarProjects)
      ? content.similarProjects
      : [],
    competitors: Array.isArray(content.competitors) ? content.competitors : [],
    userPainPoints: Array.isArray(content.userPainPoints)
      ? content.userPainPoints
      : [],
    sources: Array.isArray(content.sources) ? content.sources : [],
    unavailableSources: Array.isArray(content.unavailableSources)
      ? content.unavailableSources
      : [],
    limitations: Array.isArray(content.limitations) ? content.limitations : [],
    verification: content.verification ?? {
      totalEvidenceSources: view.sources.length,
      verifiedCitationsCount: view.sources.length,
      droppedUnverifiedUrls: 0,
      unsupportedClaimsCount: 0,
    },
  };

  const existenceOutput =
    (view.agentOutputs.find((o) => o.agent_name === "project_existence")
      ?.output as unknown as ProjectExistenceOutput) ?? null;
  const competitorOutput =
    (view.agentOutputs.find((o) => o.agent_name === "competitor_analysis")
      ?.output as unknown as CompetitorAnalysisOutput) ?? null;
  const innovationOutput =
    (view.agentOutputs.find((o) => o.agent_name === "innovation")
      ?.output as unknown as InnovationOutput) ?? null;

  return (
    <DashboardShell title={safeReport.title}>
      <div className="mx-auto max-w-5xl space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Link
            href="/dashboard/reports"
            className={buttonVariants({ variant: "ghost", size: "sm" })}
          >
            <ArrowLeft className="size-4" aria-hidden="true" />
            Back to Reports
          </Link>

          <Link
            href={`/dashboard/projects/${view.project.id}`}
            className={buttonVariants({ variant: "outline", size: "sm" })}
          >
            <FolderKanban className="size-4" aria-hidden="true" />
            View Project
          </Link>
        </div>

        <ResearchReportView
          report={safeReport}
          project={view.project}
          existenceOutput={
            existenceOutput && "existingSolutionLevel" in existenceOutput
              ? existenceOutput
              : null
          }
          competitorOutput={
            competitorOutput && "featureComparison" in competitorOutput
              ? competitorOutput
              : null
          }
          innovationOutput={
            innovationOutput && "missingFeatures" in innovationOutput
              ? innovationOutput
              : null
          }
        />
      </div>
    </DashboardShell>
  );
}
