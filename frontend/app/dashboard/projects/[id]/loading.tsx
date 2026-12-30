import { DashboardShell } from "@/components/dashboard/dashboard-shell";
import { Card, CardContent } from "@/components/ui/card";

export default function ProjectDetailLoading() {
  return (
    <DashboardShell title="Loading project...">
      <div className="mx-auto max-w-5xl space-y-6">
        <div className="flex items-center justify-between gap-3">
          <div className="h-8 w-36 animate-pulse rounded-lg bg-muted" />
          <div className="flex gap-2">
            <div className="h-8 w-28 animate-pulse rounded-lg bg-muted" />
            <div className="h-8 w-32 animate-pulse rounded-lg bg-muted" />
          </div>
        </div>
        <Card className="border-border/70">
          <CardContent className="space-y-4 p-6">
            <div className="h-8 w-64 animate-pulse rounded bg-muted" />
            <div className="h-4 w-full animate-pulse rounded bg-muted/70" />
            <div className="h-4 w-2/3 animate-pulse rounded bg-muted/70" />
          </CardContent>
        </Card>
        <div className="grid gap-6 lg:grid-cols-2">
          <Card className="border-border/70">
            <CardContent className="h-48 animate-pulse bg-muted/30 p-6" />
          </Card>
          <Card className="border-border/70">
            <CardContent className="h-48 animate-pulse bg-muted/30 p-6" />
          </Card>
        </div>
      </div>
    </DashboardShell>
  );
}
