import { FileText, History } from "lucide-react";
import Link from "next/link";

import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { formatProjectDateTime } from "@/lib/projects/map-project";
import type { ResearchRunWithDetails } from "@/lib/research-runs/repository";

type ResearchHistoryListProps = {
  runs: ResearchRunWithDetails[];
  schemaUnavailable?: boolean;
};

const RUN_STATUS_STYLE: Record<string, string> = {
  queued: "bg-muted text-foreground",
  running: "bg-sky-500/15 text-sky-700 dark:text-sky-400",
  completed: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400",
  failed: "bg-destructive/15 text-destructive",
};

export function ResearchHistoryList({
  runs,
  schemaUnavailable = false,
}: ResearchHistoryListProps) {
  return (
    <Card className="border-border/70">
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <History className="size-4 text-primary" aria-hidden="true" />
          Research History
        </CardTitle>
        <CardDescription>
          Previous automated research runs recorded for this project.
        </CardDescription>
      </CardHeader>
      <CardContent>
        {schemaUnavailable ? (
          <p className="text-sm text-muted-foreground">
            Research history is unavailable until the Phase 8 database migration
            is applied in Supabase.
          </p>
        ) : runs.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            No research runs yet. Start a research run to see history and
            reports here.
          </p>
        ) : (
          <div className="space-y-3">
            {runs.map((run) => {
              const completedAgents = run.agentOutputs.filter(
                (o) => o.status === "completed"
              ).length;
              const failedAgents = run.agentOutputs.filter(
                (o) => o.status === "failed"
              ).length;

              return (
                <div
                  key={run.id}
                  className="flex flex-col gap-3 rounded-xl border border-border/60 bg-background/70 p-4 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className="font-mono text-xs font-medium"
                        title={run.id}
                      >
                        Run {run.id.slice(0, 8)}…
                      </span>
                      <Badge
                        variant="secondary"
                        className={RUN_STATUS_STYLE[run.status] ?? ""}
                      >
                        {run.status}
                      </Badge>
                    </div>
                    <p className="text-xs text-muted-foreground">
                      Created: {formatProjectDateTime(run.created_at)}
                      {run.completed_at
                        ? ` · Finished: ${formatProjectDateTime(run.completed_at)}`
                        : ""}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      Agents completed: {completedAgents}/6
                      {failedAgents > 0 ? ` · Failed: ${failedAgents}` : ""}
                    </p>
                    {run.error_message ? (
                      <p className="text-xs text-destructive">
                        {run.error_message}
                      </p>
                    ) : null}
                  </div>

                  {run.reportId ? (
                    <Link
                      href={`/dashboard/reports/${run.reportId}`}
                      className={buttonVariants({
                        variant: "outline",
                        size: "sm",
                      })}
                    >
                      <FileText className="size-3.5" aria-hidden="true" />
                      View Report
                    </Link>
                  ) : (
                    <span className="text-xs text-muted-foreground">
                      {run.status === "completed"
                        ? "Report missing"
                        : run.status === "failed"
                          ? "No report generated"
                          : "In progress"}
                    </span>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
