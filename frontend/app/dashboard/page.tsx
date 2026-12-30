import { AlertCircle } from "lucide-react";

import { AiResearchStatus } from "@/components/dashboard/ai-research-status";
import type { Project } from "@/components/dashboard/dashboard-data";
import { DashboardHeader } from "@/components/dashboard/dashboard-header";
import { DashboardShell } from "@/components/dashboard/dashboard-shell";
import { PlanCard } from "@/components/dashboard/plan-card";
import { QuickStart } from "@/components/dashboard/quick-start";
import { RecentProjects } from "@/components/dashboard/recent-projects";
import { ResearchActivity } from "@/components/dashboard/research-activity";
import { StatsGrid } from "@/components/dashboard/stats-grid";
import { ValidationOverview } from "@/components/dashboard/validation-overview";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { listProjects } from "@/lib/projects/repository";
import { getLatestAgentOutputsForUser } from "@/lib/research-runs/repository";
import { classifyProjectError } from "@/lib/supabase/errors";

export const dynamic = "force-dynamic";

export default async function DashboardPage() {
  let projects: Project[] = [];
  let loadError: string | null = null;
  let latestRun: Awaited<ReturnType<typeof getLatestAgentOutputsForUser>> = null;

  try {
    projects = await listProjects(100);
  } catch (error) {
    console.error("Failed to load projects for dashboard:", error);
    const classified = classifyProjectError(error);
    loadError = classified.message;
  }

  if (!loadError && projects.length > 0) {
    try {
      latestRun = await getLatestAgentOutputsForUser();
    } catch {
      // Phase 8 tables may not be migrated yet; leave latestRun null honestly.
      latestRun = null;
    }
  }

  return (
    <DashboardShell title="Overview">
      <DashboardHeader />
      <QuickStart />

      {loadError ? (
        <Card className="mb-8 border-destructive/40 bg-destructive/5">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base text-destructive">
              <AlertCircle className="size-4" aria-hidden="true" />
              Unable to load your projects
            </CardTitle>
          </CardHeader>
          <CardContent className="text-sm text-muted-foreground">
            <p>{loadError}</p>
            <p className="mt-2">
              Please verify your Supabase connection and refresh the page.
            </p>
          </CardContent>
        </Card>
      ) : (
        <>
          <StatsGrid projects={projects} />

          <div className="grid gap-8 xl:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
            <RecentProjects
              projects={projects.slice(0, 5)}
              totalCount={projects.length}
            />

            <div className="space-y-6">
              <ResearchActivity projects={projects} />
              <ValidationOverview projects={projects} />
              <AiResearchStatus latestRun={latestRun} />
              <PlanCard />
            </div>
          </div>
        </>
      )}
    </DashboardShell>
  );
}
