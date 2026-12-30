import { AlertCircle, ArrowRight, FileText, FolderKanban } from "lucide-react";
import Link from "next/link";

import { DashboardShell } from "@/components/dashboard/dashboard-shell";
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
import {
  isResearchSchemaMissingError,
  listAllUserReports,
  type ReportListItem,
} from "@/lib/research-runs/repository";
import { classifyProjectError } from "@/lib/supabase/errors";

export const dynamic = "force-dynamic";

export default async function ReportsPage() {
  let reports: ReportListItem[] = [];
  let loadError: string | null = null;
  let schemaMissing = false;

  try {
    reports = await listAllUserReports(50);
  } catch (error) {
    if (isResearchSchemaMissingError(error)) {
      schemaMissing = true;
    } else {
      console.error("Failed to load reports:", error);
      loadError = classifyProjectError(error).message;
    }
  }

  return (
    <DashboardShell title="Reports">
      <div className="space-y-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="font-heading text-2xl font-semibold tracking-tight sm:text-3xl">
              Research Reports
            </h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Evidence-backed research reports saved from completed multi-agent
              runs.
            </p>
          </div>
          <Link
            href="/dashboard/projects"
            className={buttonVariants({ variant: "outline" })}
          >
            <FolderKanban className="size-4" aria-hidden="true" />
            Go to Projects
          </Link>
        </div>

        {schemaMissing ? (
          <Card className="border-amber-500/30 bg-amber-500/5">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <AlertCircle
                  className="size-4 text-amber-600 dark:text-amber-400"
                  aria-hidden="true"
                />
                Research tables not yet migrated
              </CardTitle>
              <CardDescription>
                Apply the Phase 8 migration
                (20261229210000_create_research_tables.sql) in Supabase once
                your database project is active to persist and browse reports.
              </CardDescription>
            </CardHeader>
          </Card>
        ) : loadError ? (
          <Card className="border-destructive/40 bg-destructive/5">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base text-destructive">
                <AlertCircle className="size-4" aria-hidden="true" />
                Unable to load reports
              </CardTitle>
              <CardDescription>{loadError}</CardDescription>
            </CardHeader>
          </Card>
        ) : reports.length === 0 ? (
          <Card className="border-dashed border-border/70 text-center">
            <CardHeader className="items-center">
              <span className="mb-2 flex size-12 items-center justify-center rounded-full bg-primary/10 text-primary">
                <FileText className="size-6" aria-hidden="true" />
              </span>
              <CardTitle className="text-xl">No reports generated yet</CardTitle>
              <CardDescription className="max-w-md">
                Open a saved project and click Start Research to run the six
                agents and generate a report.
              </CardDescription>
            </CardHeader>
            <CardContent className="pb-8">
              <Link href="/dashboard/projects" className={buttonVariants()}>
                Browse Projects
              </Link>
            </CardContent>
          </Card>
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            {reports.map((report) => (
              <Card key={report.id} className="border-border/70 flex flex-col">
                <CardHeader className="space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <Badge variant="secondary">
                      {report.projectIndustry || "General"}
                    </Badge>
                    {report.runStatus ? (
                      <Badge variant="outline" className="capitalize">
                        {report.runStatus}
                      </Badge>
                    ) : null}
                  </div>
                  <CardTitle className="text-lg">{report.title}</CardTitle>
                  <CardDescription className="line-clamp-3">
                    {report.summary || "No executive summary recorded."}
                  </CardDescription>
                </CardHeader>
                <CardContent className="mt-auto flex flex-wrap items-center justify-between gap-3 pt-0">
                  <div className="text-xs text-muted-foreground">
                    <p>Project: {report.projectName}</p>
                    <p>Created: {formatProjectDateTime(report.createdAt)}</p>
                  </div>
                  <Link
                    href={`/dashboard/reports/${report.id}`}
                    className={buttonVariants({ variant: "outline", size: "sm" })}
                  >
                    View Report
                    <ArrowRight className="size-3.5" aria-hidden="true" />
                  </Link>
                </CardContent>
              </Card>
            ))}
          </div>
        )}
      </div>
    </DashboardShell>
  );
}
