import { DashboardShell } from "@/components/dashboard/dashboard-shell";
import { Card, CardContent } from "@/components/ui/card";

export default function ReportDetailLoading() {
  return (
    <DashboardShell title="Loading report...">
      <div className="mx-auto max-w-5xl space-y-6">
        <div className="h-8 w-40 animate-pulse rounded-lg bg-muted" />
        <Card className="border-border/70">
          <CardContent className="space-y-4 p-6">
            <div className="h-8 w-72 animate-pulse rounded bg-muted" />
            <div className="h-4 w-full animate-pulse rounded bg-muted/70" />
            <div className="h-4 w-3/4 animate-pulse rounded bg-muted/70" />
          </CardContent>
        </Card>
      </div>
    </DashboardShell>
  );
}
