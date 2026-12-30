"use client";

import { CheckCircle2 } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";

import { buttonVariants } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

type ProjectSuccessProps = {
  mode?: "create" | "edit";
  projectId?: string | null;
  projectName: string;
  onCreateAnother?: () => void;
};

export function ProjectSuccess({
  mode = "create",
  projectId,
  projectName,
  onCreateAnother,
}: ProjectSuccessProps) {
  const router = useRouter();
  const isEdit = mode === "edit";

  return (
    <Card className="mx-auto max-w-2xl border-border/70 text-center">
      <CardHeader className="items-center">
        <span className="mb-2 flex size-14 items-center justify-center rounded-full bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
          <CheckCircle2 className="size-7" aria-hidden="true" />
        </span>
        <CardTitle className="text-2xl">
          {isEdit
            ? "Project updated successfully."
            : "Your project is ready for research."}
        </CardTitle>
        <CardDescription className="max-w-lg text-base">
          {isEdit
            ? "Your latest changes have been saved to your AI VentureLab workspace."
            : "Your project brief has been saved to your AI VentureLab workspace."}
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-6">
        <div className="rounded-xl border border-border/70 bg-muted/20 px-4 py-3 text-sm">
          <p className="font-medium">{projectName}</p>
          <p className="mt-2 text-muted-foreground">
            {isEdit
              ? "Automated AI research is not connected yet. You can review your updated brief at any time."
              : "Automated AI research has not started yet. It will be connected in a future phase."}
          </p>
        </div>

        <div className="flex flex-col gap-3 sm:flex-row sm:justify-center">
          {projectId ? (
            <Link
              href={`/dashboard/projects/${projectId}`}
              prefetch={false}
              onClick={() => router.refresh()}
              className={buttonVariants()}
            >
              View Project
            </Link>
          ) : null}

          <Link
            href="/dashboard"
            prefetch={false}
            onClick={() => router.refresh()}
            className={buttonVariants({
              variant: projectId ? "outline" : "default",
            })}
          >
            Back to Dashboard
          </Link>

          {!isEdit ? (
            <Link
              href="/dashboard/projects/new"
              onClick={onCreateAnother}
              className={buttonVariants({ variant: "outline" })}
            >
              Create Another Project
            </Link>
          ) : (
            <Link
              href="/dashboard/projects"
              prefetch={false}
              onClick={() => router.refresh()}
              className={buttonVariants({ variant: "outline" })}
            >
              All Projects
            </Link>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
