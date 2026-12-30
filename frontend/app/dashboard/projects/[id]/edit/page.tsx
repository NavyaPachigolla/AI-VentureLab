import { AlertCircle, ArrowLeft } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";

import { DashboardShell } from "@/components/dashboard/dashboard-shell";
import { ProjectForm } from "@/components/projects/project-form";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { mapProjectRecordToFormData } from "@/lib/projects/map-project";
import { getProjectById } from "@/lib/projects/repository";
import { isValidProjectId } from "@/lib/projects/validate-project-payload";
import { classifyProjectError } from "@/lib/supabase/errors";
import type { ProjectRecord } from "@/types/database";

export const dynamic = "force-dynamic";

type EditProjectPageProps = {
  params: Promise<{ id: string }>;
};

export default async function EditProjectPage({ params }: EditProjectPageProps) {
  const { id } = await params;

  if (!isValidProjectId(id)) {
    notFound();
  }

  let project: ProjectRecord | null = null;
  let loadError: string | null = null;

  try {
    project = await getProjectById(id);
  } catch (error) {
    console.error("Failed to load project for editing:", error);
    const classified = classifyProjectError(error);
    loadError = classified.message;
  }

  if (loadError) {
    return (
      <DashboardShell title="Edit Project">
        <div className="mx-auto max-w-4xl">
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

  return (
    <DashboardShell title="Edit Project">
      <div className="mx-auto max-w-4xl">
        <div className="mb-4">
          <Link
            href={`/dashboard/projects/${project.id}`}
            className={buttonVariants({ variant: "ghost", size: "sm" })}
          >
            <ArrowLeft className="size-4" aria-hidden="true" />
            Back to Project
          </Link>
        </div>

        <div className="mb-8">
          <h2 className="font-heading text-2xl font-semibold tracking-tight sm:text-3xl">
            Edit {project.project_name}
          </h2>
          <p className="mt-2 text-muted-foreground">
            Update your project brief across any step and save your changes.
          </p>
        </div>

        <ProjectForm
          mode="edit"
          projectId={project.id}
          initialData={mapProjectRecordToFormData(project)}
        />
      </div>
    </DashboardShell>
  );
}
