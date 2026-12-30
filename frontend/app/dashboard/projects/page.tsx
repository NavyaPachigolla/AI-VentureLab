import { AlertCircle } from "lucide-react";

import { DashboardShell } from "@/components/dashboard/dashboard-shell";
import type { Project } from "@/components/dashboard/dashboard-data";
import { ProjectsTable } from "@/components/projects/projects-table";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { listProjects } from "@/lib/projects/repository";
import { classifyProjectError } from "@/lib/supabase/errors";

export const dynamic = "force-dynamic";

type ProjectsPageProps = {
  searchParams: Promise<{
    deleted?: string;
  }>;
};

export default async function ProjectsPage({ searchParams }: ProjectsPageProps) {
  const params = await searchParams;
  let projects: Project[] = [];
  let loadError: string | null = null;

  try {
    projects = await listProjects(100);
  } catch (error) {
    console.error("Failed to load projects:", error);
    const classified = classifyProjectError(error);
    loadError = classified.message;
  }

  return (
    <DashboardShell title="Projects">
      {loadError ? (
        <Card className="border-destructive/40 bg-destructive/5">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-destructive">
              <AlertCircle className="size-5" aria-hidden="true" />
              Unable to load projects
            </CardTitle>
          </CardHeader>
          <CardContent className="text-sm text-muted-foreground">
            <p>{loadError}</p>
            <p className="mt-2">
              Please verify your Supabase configuration and refresh the page.
            </p>
          </CardContent>
        </Card>
      ) : (
        <ProjectsTable
          initialProjects={projects}
          initialNotice={
            params.deleted === "1" ? "Project deleted successfully." : null
          }
        />
      )}
    </DashboardShell>
  );
}
