import { Badge } from "@/components/ui/badge";
import type { ProjectStatus } from "@/components/dashboard/dashboard-data";
import { cn } from "@/lib/utils";

const STATUS_VARIANTS: Record<ProjectStatus, string> = {
  Completed: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400",
  Analyzing: "bg-sky-500/15 text-sky-700 dark:text-sky-400",
  Draft: "bg-muted text-muted-foreground",
};

export function ProjectStatusBadge({ status }: { status: ProjectStatus }) {
  return (
    <Badge variant="secondary" className={cn(STATUS_VARIANTS[status])}>
      {status}
    </Badge>
  );
}
