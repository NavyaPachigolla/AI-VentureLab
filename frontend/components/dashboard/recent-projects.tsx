"use client";

import { ArrowRight, Eye, Pencil } from "lucide-react";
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
import { cn } from "@/lib/utils";

type RecentProjectsProps = {
  projects: Project[];
  totalCount?: number;
};

export function RecentProjects({
  projects,
  totalCount,
}: RecentProjectsProps) {
  const router = useRouter();
  const [deletedIds, setDeletedIds] = useState<string[]>([]);
  const [feedback, setFeedback] = useState<string | null>(null);

  const items = projects.filter((item) => !deletedIds.includes(item.id));

  function handleDeleted(deletedId: string, projectName: string) {
    setDeletedIds((current) =>
      current.includes(deletedId) ? current : [...current, deletedId]
    );
    setFeedback(`"${projectName}" was deleted.`);
    router.refresh();
  }

  if (items.length === 0) {
    return (
      <section aria-labelledby="recent-projects-heading">
        <div className="mb-4">
          <h2
            id="recent-projects-heading"
            className="text-lg font-semibold tracking-tight"
          >
            Recent Projects
          </h2>
          <p className="text-sm text-muted-foreground">
            Saved projects from your research workspace.
          </p>
        </div>
        {feedback ? (
          <p
            className="mb-4 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-2.5 text-sm text-emerald-800 dark:text-emerald-300"
            role="status"
          >
            {feedback}
          </p>
        ) : null}
        <EmptyState />
      </section>
    );
  }

  const showViewAll =
    typeof totalCount === "number" ? totalCount > items.length : true;

  return (
    <section aria-labelledby="recent-projects-heading">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2
            id="recent-projects-heading"
            className="text-lg font-semibold tracking-tight"
          >
            Recent Projects
          </h2>
          <p className="text-sm text-muted-foreground">
            Saved projects from your research workspace.
          </p>
        </div>
        {showViewAll ? (
          <Link
            href="/dashboard/projects"
            className={cn(buttonVariants({ variant: "ghost", size: "sm" }))}
          >
            View all
            <ArrowRight className="size-3.5" aria-hidden="true" />
          </Link>
        ) : null}
      </div>

      {feedback ? (
        <div
          className="mb-4 flex items-center justify-between gap-3 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-2.5 text-sm text-emerald-800 dark:text-emerald-300"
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

      <Card className="hidden border-border/70 md:block">
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[700px] text-left text-sm">
              <thead className="border-b border-border/60 bg-muted/20">
                <tr>
                  <th className="px-4 py-3 font-medium">Project</th>
                  <th className="px-4 py-3 font-medium">Status</th>
                  <th className="px-4 py-3 font-medium">Validation</th>
                  <th className="px-4 py-3 font-medium">Last Updated</th>
                  <th className="px-4 py-3 text-right font-medium">Actions</th>
                </tr>
              </thead>
              <tbody>
                {items.map((project) => (
                  <tr
                    key={project.id}
                    className="border-b border-border/60 last:border-0"
                  >
                    <td className="px-4 py-4 align-top">
                      <div>
                        <Link
                          href={`/dashboard/projects/${project.id}`}
                          className="font-medium hover:underline"
                        >
                          {project.name}
                        </Link>
                        <p className="mt-1 line-clamp-2 max-w-md text-xs text-muted-foreground">
                          {project.description}
                        </p>
                      </div>
                    </td>
                    <td className="px-4 py-4 align-top">
                      <ProjectStatusBadge status={project.status} />
                    </td>
                    <td className="px-4 py-4 align-top">
                      {project.validationScore !== null ? (
                        <span className="font-medium">
                          {project.validationScore}%
                        </span>
                      ) : (
                        <span className="text-muted-foreground">—</span>
                      )}
                    </td>
                    <td className="px-4 py-4 align-top text-xs text-muted-foreground">
                      {project.lastUpdated}
                    </td>
                    <td className="px-4 py-4 align-top">
                      <div className="flex items-center justify-end gap-1.5">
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
                            variant: "ghost",
                            size: "icon-sm",
                          })}
                          aria-label={`Edit ${project.name}`}
                          title={`Edit ${project.name}`}
                        >
                          <Pencil className="size-3.5" aria-hidden="true" />
                        </Link>
                        <DeleteProjectDialog
                          projectId={project.id}
                          projectName={project.name}
                          triggerLabel=""
                          triggerSize="icon-sm"
                          triggerVariant="ghost"
                          triggerClassName="text-destructive hover:bg-destructive/10 hover:text-destructive"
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
        {items.map((project) => (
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
            <CardContent className="space-y-3">
              <div className="flex items-center justify-between text-sm">
                <span className="text-muted-foreground">Validation</span>
                <span className="font-medium">
                  {project.validationScore !== null
                    ? `${project.validationScore}%`
                    : "—"}
                </span>
              </div>
              <div className="flex items-center justify-between text-sm">
                <span className="text-muted-foreground">Last updated</span>
                <span>{project.lastUpdated}</span>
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
    </section>
  );
}
