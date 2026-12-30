import Link from "next/link";

import type { Project } from "@/components/dashboard/dashboard-data";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

type ValidationOverviewProps = {
  projects: Project[];
};

export function ValidationOverview({ projects }: ValidationOverviewProps) {
  const scoredProjects = projects
    .filter(
      (project): project is Project & { validationScore: number } =>
        typeof project.validationScore === "number"
    )
    .slice(0, 4);

  return (
    <Card className="border-border/70">
      <CardHeader>
        <CardTitle className="text-base">Validation Overview</CardTitle>
        <CardDescription>
          {scoredProjects.length > 0
            ? "Validation scores from completed research projects."
            : "Validation scores will appear once automated research runs."}
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {scoredProjects.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            No validation scores yet. AI research scoring is not connected in
            this phase.
          </p>
        ) : (
          scoredProjects.map((project) => (
            <div key={project.id}>
              <div className="mb-2 flex items-center justify-between gap-3 text-sm">
                <Link
                  href={`/dashboard/projects/${project.id}`}
                  className="truncate hover:underline"
                >
                  {project.name}
                </Link>
                <span className="shrink-0 font-medium">
                  {project.validationScore}%
                </span>
              </div>
              <div className="h-2 overflow-hidden rounded-full bg-muted">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-primary to-sky-500 transition-all duration-700"
                  style={{ width: `${project.validationScore}%` }}
                  role="progressbar"
                  aria-valuenow={project.validationScore}
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-label={`${project.name}: ${project.validationScore}%`}
                />
              </div>
            </div>
          ))
        )}
      </CardContent>
    </Card>
  );
}
