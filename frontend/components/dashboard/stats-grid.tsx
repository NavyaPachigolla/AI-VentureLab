import { CheckCircle2, FileEdit, FolderKanban, TrendingUp } from "lucide-react";

import type { Project } from "@/components/dashboard/dashboard-data";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

type StatsGridProps = {
  projects: Project[];
};

export function StatsGrid({ projects }: StatsGridProps) {
  const totalProjects = projects.length;
  const draftCount = projects.filter((p) => p.status === "Draft").length;
  const analyzingCount = projects.filter((p) => p.status === "Analyzing").length;
  const completedCount = projects.filter((p) => p.status === "Completed").length;

  const scoredProjects = projects.filter(
    (p): p is Project & { validationScore: number } =>
      typeof p.validationScore === "number"
  );
  const averageScore =
    scoredProjects.length > 0
      ? Math.round(
          scoredProjects.reduce((sum, p) => sum + p.validationScore, 0) /
            scoredProjects.length
        )
      : null;

  const stats = [
    {
      label: "Total Projects",
      value: String(totalProjects),
      helper:
        totalProjects === 0
          ? "Create your first brief"
          : `${totalProjects} saved in workspace`,
      icon: FolderKanban,
    },
    {
      label: "Draft Briefs",
      value: String(draftCount),
      helper: "Awaiting research run",
      icon: FileEdit,
    },
    {
      label: "Completed Research",
      value: String(completedCount),
      helper:
        analyzingCount > 0
          ? `${analyzingCount} analyzing`
          : "No active analyses",
      icon: CheckCircle2,
    },
    {
      label: "Avg. Validation Score",
      value: averageScore !== null ? `${averageScore}%` : "—",
      helper:
        scoredProjects.length > 0
          ? `Across ${scoredProjects.length} scored project${scoredProjects.length === 1 ? "" : "s"}`
          : "No validation scores yet",
      icon: TrendingUp,
    },
  ];

  return (
    <section aria-labelledby="dashboard-stats-heading" className="mb-8">
      <h2 id="dashboard-stats-heading" className="sr-only">
        Dashboard statistics
      </h2>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {stats.map((stat) => {
          const Icon = stat.icon;
          return (
            <Card
              key={stat.label}
              className="border-border/70 transition-all duration-300 hover:-translate-y-0.5 hover:shadow-md hover:shadow-primary/5"
            >
              <CardHeader className="flex flex-row items-start justify-between gap-3 pb-2">
                <CardTitle className="text-sm font-medium text-muted-foreground">
                  {stat.label}
                </CardTitle>
                <span className="flex size-9 items-center justify-center rounded-lg bg-primary/10 text-primary">
                  <Icon className="size-4" aria-hidden="true" />
                </span>
              </CardHeader>
              <CardContent>
                <p className="text-3xl font-semibold tracking-tight">
                  {stat.value}
                </p>
                <p className="mt-1 text-xs text-muted-foreground">
                  {stat.helper}
                </p>
              </CardContent>
            </Card>
          );
        })}
      </div>
    </section>
  );
}
