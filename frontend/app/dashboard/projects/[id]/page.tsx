import { AlertCircle, Calendar, Clock } from "lucide-react";
import { notFound } from "next/navigation";

import { DashboardShell } from "@/components/dashboard/dashboard-shell";
import { ProjectDetailActions } from "@/components/projects/project-detail-actions";
import { PROJECT_STAGES } from "@/components/projects/project-options";
import { ProjectStatusBadge } from "@/components/projects/project-status-badge";
import { ProjectResearchRunner } from "@/components/research/project-research-runner";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { formatProjectDateTime } from "@/lib/projects/map-project";
import { getProjectById } from "@/lib/projects/repository";
import { isValidProjectId } from "@/lib/projects/validate-project-payload";
import {
  isResearchSchemaMissingError,
  listResearchRunsByProject,
  type ResearchRunWithDetails,
} from "@/lib/research-runs/repository";
import { classifyProjectError } from "@/lib/supabase/errors";
import type { ProjectRecord } from "@/types/database";

export const dynamic = "force-dynamic";

type ProjectDetailPageProps = {
  params: Promise<{ id: string }>;
};

function DetailField({
  label,
  value,
}: {
  label: string;
  value: string | null | undefined;
}) {
  return (
    <div className="space-y-1">
      <p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
        {label}
      </p>
      <p className="whitespace-pre-wrap text-sm leading-relaxed">
        {value && value.trim() ? value : "Not specified"}
      </p>
    </div>
  );
}

export default async function ProjectDetailPage({
  params,
}: ProjectDetailPageProps) {
  const { id } = await params;

  if (!isValidProjectId(id)) {
    notFound();
  }

  let project: ProjectRecord | null = null;
  let loadError: string | null = null;

  try {
    project = await getProjectById(id);
  } catch (error) {
    console.error("Failed to load project:", error);
    const classified = classifyProjectError(error);
    loadError = classified.message;
  }

  if (loadError) {
    return (
      <DashboardShell title="Project Details">
        <div className="mx-auto max-w-4xl space-y-6">
          <Card className="border-destructive/40 bg-destructive/5">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-destructive">
                <AlertCircle className="size-5" aria-hidden="true" />
                Unable to load project
              </CardTitle>
            </CardHeader>
            <CardContent className="text-sm text-muted-foreground">
              <p>{loadError}</p>
            </CardContent>
          </Card>
        </div>
      </DashboardShell>
    );
  }

  if (!project) {
    notFound();
  }

  let initialRuns: ResearchRunWithDetails[] = [];
  let schemaUnavailable = false;
  try {
    initialRuns = await listResearchRunsByProject(project.id, 25);
  } catch (error) {
    if (isResearchSchemaMissingError(error)) {
      schemaUnavailable = true;
    } else {
      console.error("Failed to load research runs:", error);
      schemaUnavailable = true;
    }
  }

  const stageTitle =
    PROJECT_STAGES.find((stage) => stage.value === project.project_stage)
      ?.title ?? project.project_stage;

  return (
    <DashboardShell title={project.project_name}>
      <div className="mx-auto max-w-5xl space-y-6">
        <ProjectDetailActions
          projectId={project.id}
          projectName={project.project_name}
        />

        <Card className="border-border/70">
          <CardHeader className="space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="space-y-2">
                <div className="flex flex-wrap items-center gap-2">
                  <CardTitle className="font-heading text-2xl sm:text-3xl">
                    {project.project_name}
                  </CardTitle>
                  <ProjectStatusBadge status={project.status} />
                </div>
                <CardDescription className="max-w-3xl text-base">
                  {project.short_description}
                </CardDescription>
              </div>
            </div>

            <div className="flex flex-wrap gap-x-6 gap-y-2 border-t border-border/60 pt-4 text-xs text-muted-foreground">
              <span className="inline-flex items-center gap-1.5">
                <Calendar className="size-3.5" aria-hidden="true" />
                Created: {formatProjectDateTime(project.created_at)}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Clock className="size-3.5" aria-hidden="true" />
                Last updated: {formatProjectDateTime(project.updated_at)}
              </span>
            </div>
          </CardHeader>
          <CardContent className="grid gap-4 sm:grid-cols-3">
            <DetailField label="Project Type" value={project.project_type} />
            <DetailField label="Industry" value={project.industry} />
            <DetailField label="Project Stage" value={stageTitle} />
          </CardContent>
        </Card>

        <ProjectResearchRunner
          projectId={project.id}
          projectName={project.project_name}
          projectIndustry={project.industry}
          projectType={project.project_type}
          projectStage={stageTitle}
          initialRuns={initialRuns}
          initialSchemaUnavailable={schemaUnavailable}
        />

        <div className="grid gap-6 lg:grid-cols-2">
          <Card className="border-border/70">
            <CardHeader>
              <CardTitle className="text-base">Problem &amp; Solution</CardTitle>
            </CardHeader>
            <CardContent className="space-y-5">
              <DetailField
                label="Problem Statement"
                value={project.problem_statement}
              />
              <DetailField
                label="Proposed Solution"
                value={project.solution_idea}
              />
              <DetailField
                label="Current Alternative"
                value={project.current_alternative}
              />
            </CardContent>
          </Card>

          <Card className="border-border/70">
            <CardHeader>
              <CardTitle className="text-base">Target Users</CardTitle>
            </CardHeader>
            <CardContent className="space-y-5">
              <DetailField
                label="Primary Target Users"
                value={project.primary_target_users}
              />
              <div className="space-y-2">
                <p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
                  User Types
                </p>
                {project.user_types.length > 0 ? (
                  <div className="flex flex-wrap gap-2">
                    {project.user_types.map((type) => (
                      <Badge key={type} variant="secondary">
                        {type}
                      </Badge>
                    ))}
                  </div>
                ) : (
                  <p className="text-sm text-muted-foreground">Not specified</p>
                )}
              </div>
              <DetailField
                label="Target Geography"
                value={project.target_geography}
              />
            </CardContent>
          </Card>
        </div>

        <Card className="border-border/70">
          <CardHeader>
            <CardTitle className="text-base">Research Goals</CardTitle>
          </CardHeader>
          <CardContent>
            {project.research_goals.length > 0 ? (
              <div className="flex flex-wrap gap-2">
                {project.research_goals.map((goal) => (
                  <Badge key={goal} variant="secondary">
                    {goal}
                  </Badge>
                ))}
              </div>
            ) : (
              <p className="text-sm text-muted-foreground">None selected</p>
            )}
          </CardContent>
        </Card>

        <Card className="border-border/70">
          <CardHeader>
            <CardTitle className="text-base">Additional Context</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-5 md:grid-cols-3">
            <DetailField
              label="Known Competitors"
              value={project.known_competitors}
            />
            <DetailField
              label="Technologies Considered"
              value={project.technologies_considered}
            />
            <DetailField
              label="Additional Notes"
              value={project.additional_notes}
            />
          </CardContent>
        </Card>
      </div>
    </DashboardShell>
  );
}
