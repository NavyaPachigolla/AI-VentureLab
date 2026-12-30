"use client";

import { Eye, Pencil, Plus } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";

import type { Project } from "@/components/dashboard/dashboard-data";
import { EmptyState } from "@/components/dashboard/empty-state";
import { DeleteProjectDialog } from "@/components/projects/delete-project-dialog";
import { ProjectStatusBadge } from "@/components/projects/project-status-badge";
import { buttonVariants } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { formatProjectDate } from "@/lib/projects/map-project";
import { cn } from "@/lib/utils";

type ProjectsTableProps = {
  initialProjects: Project[];
  initialNotice?: string | null;
};

export function ProjectsTable({
  initialProjects,
  initialNotice = null,
}: ProjectsTableProps) {
  const router = useRouter();
  const [deletedIds, setDeletedIds] = useState<string[]>([]);
  const [feedback, setFeedback] = useState<string | null>(initialNotice);

  const projects = initialProjects.filter(
    (item) => !deletedIds.includes(item.id)
  );

  function handleDeleted(deletedId: string, projectName: string) {
    setDeletedIds((current) =>
      current.includes(deletedId) ? current : [...current, deletedId]
    );
    setFeedback(`"${projectName}" was deleted.`);
    router.refresh();
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="font-heading text-2xl font-semibold tracking-tight sm:text-3xl">
            Projects
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Manage the project briefs saved in your AI VentureLab workspace.
          </p>
        </div>
        <Link
          href="/dashboard/projects/new"
          className={cn(buttonVariants(), "shrink-0")}
        >
          <Plus className="size-4" aria-hidden="true" />
          New Project
        </Link>
      </div>

      {feedback ? (
        <div
          className="flex items-center justify-between gap-3 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-800 dark:text-emerald-300"
          role="status"
        >
          <span>{feedback}</span>
          <button
            type="button"
            className="text-xs font-medium underline underline-offset-2"
            onClick={() => setFeedback(null)}
          >
            Dismiss
          </button>
        </div>
      ) : null}

      {projects.length === 0 ? (
        <EmptyState
          title="No projects saved yet"
          description="Create your first project brief to start organizing your startup research."
          actionLabel="Create Project"
        />
      ) : (
        <>
          <Card className="hidden border-border/70 md:block">
            <CardContent className="p-0">
              <div className="overflow-x-auto">
                <table className="w-full min-w-[760px] text-left text-sm">
                  <thead className="border-b border-border/60 bg-muted/20">
                    <tr>
                      <th className="px-4 py-3 font-medium">Project</th>
                      <th className="px-4 py-3 font-medium">Industry</th>
                      <th className="px-4 py-3 font-medium">Status</th>
                      <th className="px-4 py-3 font-medium">Created</th>
                      <th className="px-4 py-3 text-right font-medium">
                        Actions
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {projects.map((project) => (
                      <tr
                        key={project.id}
                        className="border-b border-border/60 last:border-0"
                      >
                        <td className="px-4 py-4 align-top">
                          <Link
                            href={`/dashboard/projects/${project.id}`}
                            className="font-medium hover:underline"
                          >
                            {project.name}
                          </Link>
                          <p className="mt-1 line-clamp-2 max-w-md text-xs text-muted-foreground">
                            {project.description}
                          </p>
                        </td>
                        <td className="px-4 py-4 align-top text-muted-foreground">
                          {project.industry || "Not specified"}
                        </td>
                        <td className="px-4 py-4 align-top">
                          <ProjectStatusBadge status={project.status} />
                        </td>
                        <td className="px-4 py-4 align-top text-muted-foreground">
                          {project.createdAt
                            ? formatProjectDate(project.createdAt)
                            : "—"}
                        </td>
                        <td className="px-4 py-4 align-top">
                          <div className="flex items-center justify-end gap-2">
                            <Link
                              href={`/dashboard/projects/${project.id}`}
                              className={buttonVariants({
                                variant: "outline",
                                size: "sm",
                              })}
                            >
                              <Eye className="size-3.5" aria-hidden="true" />
                              View
                            </Link>
                            <Link
                              href={`/dashboard/projects/${project.id}/edit`}
                              className={buttonVariants({
                                variant: "outline",
                                size: "sm",
                              })}
                            >
                              <Pencil className="size-3.5" aria-hidden="true" />
                              Edit
                            </Link>
                            <DeleteProjectDialog
                              projectId={project.id}
                              projectName={project.name}
                              triggerLabel="Delete"
                              onDeleted={(id) => handleDeleted(id, project.name)}
                            />
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </CardContent>
          </Card>

          <div className="grid gap-4 md:hidden">
            {projects.map((project) => (
              <Card key={project.id} className="border-border/70">
                <CardHeader>
                  <div className="flex items-start justify-between gap-3">
                    <Link
                      href={`/dashboard/projects/${project.id}`}
                      className="hover:underline"
                    >
                      <CardTitle className="text-base">{project.name}</CardTitle>
                    </Link>
                    <ProjectStatusBadge status={project.status} />
                  </div>
                  <CardDescription className="line-clamp-2">
                    {project.description}
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="space-y-2 text-sm">
                    <div className="flex items-center justify-between gap-3">
                      <span className="text-muted-foreground">Industry</span>
                      <span>{project.industry || "Not specified"}</span>
                    </div>
                    <div className="flex items-center justify-between gap-3">
                      <span className="text-muted-foreground">Created</span>
                      <span>
                        {project.createdAt
                          ? formatProjectDate(project.createdAt)
                          : "—"}
                      </span>
                    </div>
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    <Link
                      href={`/dashboard/projects/${project.id}`}
                      className={cn(
                        buttonVariants({ variant: "outline", size: "sm" }),
                        "w-full"
                      )}
                    >
                      View
                    </Link>
                    <Link
                      href={`/dashboard/projects/${project.id}/edit`}
                      className={cn(
                        buttonVariants({ variant: "outline", size: "sm" }),
                        "w-full"
                      )}
                    >
                      Edit
                    </Link>
                    <DeleteProjectDialog
                      projectId={project.id}
                      projectName={project.name}
                      triggerLabel="Delete"
                      triggerClassName="w-full"
                      onDeleted={(id) => handleDeleted(id, project.name)}
                    />
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
