import { ArrowLeft, FileX } from "lucide-react";
import Link from "next/link";

import { DashboardShell } from "@/components/dashboard/dashboard-shell";
import { buttonVariants } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

export default function ReportNotFound() {
  return (
    <DashboardShell title="Report Not Found">
      <div className="mx-auto max-w-xl py-8">
        <Card className="border-dashed border-border/70 text-center">
          <CardHeader className="items-center">
            <span className="mb-2 flex size-12 items-center justify-center rounded-full bg-muted text-muted-foreground">
              <FileX className="size-6" aria-hidden="true" />
            </span>
            <CardTitle className="text-xl">Report not found</CardTitle>
            <CardDescription>
              This research report does not exist or you do not have permission
              to view it.
            </CardDescription>
          </CardHeader>
          <CardContent className="pb-8">
            <Link href="/dashboard/reports" className={buttonVariants()}>
              <ArrowLeft className="size-4" aria-hidden="true" />
              Back to Reports
            </Link>
          </CardContent>
        </Card>
      </div>
    </DashboardShell>
  );
}
