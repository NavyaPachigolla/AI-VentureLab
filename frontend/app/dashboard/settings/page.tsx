import { ArrowLeft, Settings } from "lucide-react";
import Link from "next/link";

import { DashboardShell } from "@/components/dashboard/dashboard-shell";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

export const dynamic = "force-dynamic";

export default function SettingsPage() {
  return (
    <DashboardShell title="Settings">
      <div className="mx-auto max-w-2xl py-8">
        <Card className="border-dashed border-border/70 text-center">
          <CardHeader className="items-center">
            <span className="mb-2 flex size-12 items-center justify-center rounded-full bg-primary/10 text-primary">
              <Settings className="size-6" aria-hidden="true" />
            </span>
            <Badge variant="secondary">Coming Soon</Badge>
            <CardTitle className="mt-2 text-2xl">Workspace Settings</CardTitle>
            <CardDescription className="max-w-md">
              Account preferences, profile editing, notification controls, and
              API configuration are not implemented yet.
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-wrap justify-center gap-3 pb-8">
            <Link href="/dashboard" className={buttonVariants()}>
              <ArrowLeft className="size-4" aria-hidden="true" />
              Back to Dashboard
            </Link>
          </CardContent>
        </Card>
      </div>
    </DashboardShell>
  );
}
