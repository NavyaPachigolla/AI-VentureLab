import { ArrowLeft, FolderX } from "lucide-react";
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

export default function ProjectNotFound() {
  return (
    <DashboardShell title="Project Not Found">
      <div className="mx-auto max-w-xl py-8">
        <Card className="border-dashed border-border/70 text-center">
          <CardHeader className="items-center">
            <span className="mb-2 flex size-12 items-center justify-center rounded-full bg-muted text-muted-foreground">
              <FolderX className="size-6" aria-hidden="true" />
            </span>
            <CardTitle className="text-xl">Project not found</CardTitle>
            <CardDescription>
              This project does not exist or you do not have permission to view
              it.
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-wrap justify-center gap-3 pb-8">
            <Link href="/dashboard/projects" className={buttonVariants()}>
              <ArrowLeft className="size-4" aria-hidden="true" />
              Back to Projects
            </Link>
            <Link
              href="/dashboard"
              className={buttonVariants({ variant: "outline" })}
            >
              Dashboard
            </Link>
          </CardContent>
        </Card>
      </div>
    </DashboardShell>
  );
}
