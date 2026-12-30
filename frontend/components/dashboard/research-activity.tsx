import { CheckCircle2, FileEdit, PlusCircle } from "lucide-react";
import Link from "next/link";

import type { Project } from "@/components/dashboard/dashboard-data";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

type ResearchActivityProps = {
  projects: Project[];
};

export function ResearchActivity({ projects }: ResearchActivityProps) {
  const recent = projects.slice(0, 5);

  return (
    <Card className="border-border/70">
      <CardHeader>
        <CardTitle className="text-base">Recent Activity</CardTitle>
        <CardDescription>Latest updates across your saved projects.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {recent.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            No project activity yet. Create a project to see updates here.
          </p>
        ) : (
          recent.map((project) => {
            const wasUpdated =
              project.createdAt &&
              project.updatedAt &&
              Math.abs(
                new Date(project.updatedAt).getTime() -
                  new Date(project.createdAt).getTime()
              ) > 1000;

            const Icon =
              project.status === "Completed"
                ? CheckCircle2
                : wasUpdated
                  ? FileEdit
                  : PlusCircle;

            const label =
              project.status === "Completed"
                ? "Completed"
                : wasUpdated
                  ? "Updated project"
                  : "Created project";

            return (
              <div key={project.id} className="flex gap-3">
                <span className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                  <Icon className="size-4" aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <p className="text-sm leading-relaxed">
                    {label}:{" "}
                    <Link
                      href={`/dashboard/projects/${project.id}`}
                      className="font-medium hover:underline"
                    >
                      {project.name}
                    </Link>
                  </p>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    {project.lastUpdated}
                  </p>
                </div>
              </div>
            );
          })
        )}
      </CardContent>
    </Card>
  );
}
