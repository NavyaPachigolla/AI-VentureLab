import { DashboardShell } from "@/components/dashboard/dashboard-shell";
import { Card, CardContent } from "@/components/ui/card";

export default function ProjectsLoading() {
  return (
    <DashboardShell title="Projects">
      <div className="space-y-6">
        <div className="flex items-center justify-between gap-4">
          <div className="space-y-2">
            <div className="h-8 w-40 animate-pulse rounded-lg bg-muted" />
            <div className="h-4 w-72 animate-pulse rounded bg-muted" />
          </div>
          <div className="h-9 w-32 animate-pulse rounded-lg bg-muted" />
        </div>
        <Card className="border-border/70">
          <CardContent className="space-y-4 p-6">
            <div className="h-10 w-full animate-pulse rounded bg-muted" />
            <div className="h-14 w-full animate-pulse rounded bg-muted/70" />
            <div className="h-14 w-full animate-pulse rounded bg-muted/70" />
            <div className="h-14 w-full animate-pulse rounded bg-muted/70" />
          </CardContent>
        </Card>
      </div>
    </DashboardShell>
  );
}
