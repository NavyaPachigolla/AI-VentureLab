"use client";

import { Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState } from "react";

import { Button } from "@/components/ui/button";

type DeleteProjectDialogProps = {
  projectId: string;
  projectName: string;
  onDeleted?: (deletedId: string) => void;
  triggerLabel?: string;
  triggerSize?: "default" | "sm" | "xs" | "lg" | "icon" | "icon-sm";
  triggerVariant?: "destructive" | "outline" | "ghost";
  triggerClassName?: string;
};

export function DeleteProjectDialog({
  projectId,
  projectName,
  onDeleted,
  triggerLabel = "Delete",
  triggerSize = "sm",
  triggerVariant = "destructive",
  triggerClassName,
}: DeleteProjectDialogProps) {
  const router = useRouter();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const descriptionId = useId();
  const [isDeleting, setIsDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    function handleCancel(event: Event) {
      if (isDeleting) {
        event.preventDefault();
      }
    }

    dialog.addEventListener("cancel", handleCancel);
    return () => {
      dialog.removeEventListener("cancel", handleCancel);
    };
  }, [isDeleting]);

  function openDialog() {
    setError(null);
    dialogRef.current?.showModal();
  }

  function closeDialog() {
    if (isDeleting) return;
    setError(null);
    dialogRef.current?.close();
  }

  function handleBackdropClick(event: React.MouseEvent<HTMLDialogElement>) {
    if (event.target === dialogRef.current && !isDeleting) {
      closeDialog();
    }
  }

  async function handleConfirmDelete() {
    setIsDeleting(true);
    setError(null);

    try {
      const response = await fetch(`/api/projects/${encodeURIComponent(projectId)}`, {
        method: "DELETE",
      });

      let result: { error?: string; code?: string; details?: string } = {};
      try {
        result = await response.json();
      } catch {
        setError("Unable to delete project right now. Please try again.");
        return;
      }

      if (!response.ok) {
        if (result.code === "AUTH_REQUIRED") {
          dialogRef.current?.close();
          router.push("/login?next=/dashboard/projects");
          return;
        }

        const apiMessage = [result.error, result.details]
          .filter((part): part is string => Boolean(part && part.trim()))
          .join(" ");

        setError(
          apiMessage || "Unable to delete project right now. Please try again."
        );
        return;
      }

      dialogRef.current?.close();
      onDeleted?.(projectId);
    } catch {
      setError("Network error while deleting project. Please try again.");
    } finally {
      setIsDeleting(false);
    }
  }

  return (
    <>
      <Button
        type="button"
        variant={triggerVariant}
        size={triggerSize}
        className={triggerClassName}
        onClick={openDialog}
        aria-label={triggerLabel ? undefined : `Delete ${projectName}`}
      >
        <Trash2 className="size-4" aria-hidden="true" />
        {triggerLabel ? <span>{triggerLabel}</span> : null}
      </Button>

      <dialog
        ref={dialogRef}
        aria-labelledby={titleId}
        aria-describedby={descriptionId}
        onClick={handleBackdropClick}
        className="m-auto w-[calc(100%-2rem)] max-w-md rounded-2xl border border-border/70 bg-card p-6 text-card-foreground shadow-2xl backdrop:bg-black/50 backdrop:backdrop-blur-[2px]"
      >
        <h2 id={titleId} className="font-heading text-lg font-semibold">
          Delete project?
        </h2>
        <p
          id={descriptionId}
          className="mt-2 text-sm leading-relaxed text-muted-foreground"
        >
          Are you sure you want to permanently delete{" "}
          <span className="font-medium text-foreground">{projectName}</span>?
          This action cannot be undone.
        </p>

        {error ? (
          <p
            className="mt-4 rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive"
            role="alert"
          >
            {error}
          </p>
        ) : null}

        <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button
            type="button"
            variant="outline"
            onClick={closeDialog}
            disabled={isDeleting}
          >
            Cancel
          </Button>
          <Button
            type="button"
            variant="destructive"
            onClick={handleConfirmDelete}
            disabled={isDeleting}
          >
            <Trash2 className="size-4" aria-hidden="true" />
            {isDeleting ? "Deleting..." : "Delete Project"}
          </Button>
        </div>
      </dialog>
    </>
  );
}
