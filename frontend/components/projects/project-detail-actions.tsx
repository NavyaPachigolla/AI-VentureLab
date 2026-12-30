"use client";

import { ArrowLeft, Pencil } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";

import { DeleteProjectDialog } from "@/components/projects/delete-project-dialog";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

type ProjectDetailActionsProps = {
  projectId: string;
  projectName: string;
};

export function ProjectDetailActions({
  projectId,
  projectName,
}: ProjectDetailActionsProps) {
  const router = useRouter();

  function handleDeleted() {
    router.push("/dashboard/projects?deleted=1");
    router.refresh();
  }

  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <Link
        href="/dashboard"
        className={cn(buttonVariants({ variant: "ghost", size: "sm" }))}
      >
        <ArrowLeft className="size-4" aria-hidden="true" />
        Back to Dashboard
      </Link>

      <div className="flex flex-wrap items-center gap-2">
        <Link
          href={`/dashboard/projects/${projectId}/edit`}
          className={cn(buttonVariants({ variant: "outline", size: "sm" }))}
        >
          <Pencil className="size-4" aria-hidden="true" />
          Edit Project
        </Link>

        <DeleteProjectDialog
          projectId={projectId}
          projectName={projectName}
          triggerLabel="Delete Project"
          onDeleted={handleDeleted}
        />
      </div>
    </div>
  );
}
