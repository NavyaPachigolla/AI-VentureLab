"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";

import { ProjectAdditionalContext } from "@/components/projects/project-additional-context";
import { ProjectBasicInfo } from "@/components/projects/project-basic-info";
import { ProjectProblemSolution } from "@/components/projects/project-problem-solution";
import { ProjectProgress } from "@/components/projects/project-progress";
import { ProjectResearchGoals } from "@/components/projects/project-research-goals";
import { ProjectReview } from "@/components/projects/project-review";
import { ProjectStageSection } from "@/components/projects/project-stage";
import { ProjectSuccess } from "@/components/projects/project-success";
import { ProjectTargetUsers } from "@/components/projects/project-target-users";
import {
  hasErrors,
  initialProjectFormData,
  validateAll,
  validateStep,
} from "@/components/projects/project-validation";
import { Button, buttonVariants } from "@/components/ui/button";
import type { FormStep, ProjectFormData, ProjectFormErrors } from "@/types/project";

const STEP_FIELD_MAP: Record<FormStep, ReadonlyArray<keyof ProjectFormData>> = {
  0: ["projectName", "projectType", "industry", "shortDescription"],
  1: ["problemStatement", "solutionIdea", "currentAlternative"],
  2: ["primaryTargetUsers", "userTypes", "targetGeography"],
  3: [
    "researchGoals",
    "projectStage",
    "knownCompetitors",
    "technologiesConsidered",
    "additionalNotes",
  ],
  4: [],
};

type ProjectFormProps = {
  mode?: "create" | "edit";
  projectId?: string;
  initialData?: ProjectFormData;
};

export function ProjectForm({
  mode = "create",
  projectId,
  initialData,
}: ProjectFormProps) {
  const isEdit = mode === "edit" && Boolean(projectId);
  const router = useRouter();
  const [currentStep, setCurrentStep] = useState<FormStep>(0);
  const [formData, setFormData] = useState<ProjectFormData>(
    initialData ?? initialProjectFormData
  );
  const [errors, setErrors] = useState<ProjectFormErrors>({});
  const [submitted, setSubmitted] = useState(false);
  const [savedProjectId, setSavedProjectId] = useState<string | null>(
    projectId ?? null
  );
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  function updateField<K extends keyof ProjectFormData>(
    key: K,
    value: ProjectFormData[K]
  ) {
    setFormData((current) => ({ ...current, [key]: value }));
    setErrors((current) => {
      const next = { ...current };
      delete next[key];
      return next;
    });
    setSubmitError(null);
  }

  function handleContinue() {
    const stepErrors = validateStep(currentStep, formData);
    setErrors(stepErrors);
    if (hasErrors(stepErrors)) return;
    setCurrentStep((step) => Math.min(step + 1, 4) as FormStep);
  }

  function handleBack() {
    setErrors({});
    setCurrentStep((step) => Math.max(step - 1, 0) as FormStep);
  }

  async function handleSubmit() {
    const allErrors = validateAll(formData);
    setErrors(allErrors);
    if (hasErrors(allErrors)) {
      setSubmitError(
        isEdit
          ? "Please complete all required fields before saving changes."
          : "Please complete all required fields before saving your project."
      );
      for (const step of [0, 1, 2, 3] as FormStep[]) {
        if (hasErrors(validateStep(step, formData))) {
          setCurrentStep(step);
          break;
        }
      }
      return;
    }

    setIsSubmitting(true);
    setSubmitError(null);

    const endpoint = isEdit
      ? `/api/projects/${encodeURIComponent(projectId!)}`
      : "/api/projects";
    const method = isEdit ? "PATCH" : "POST";

    try {
      const response = await fetch(endpoint, {
        method,
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(formData),
      });

      let result: {
        project?: { id?: string };
        error?: string;
        details?: string;
        code?: string;
        errors?: Record<string, string>;
      } = {};

      try {
        result = await response.json();
      } catch {
        setSubmitError(
          isEdit
            ? "Unable to update project. Please try again."
            : "Unable to save project. Please check your Supabase configuration and try again."
        );
        return;
      }

      if (!response.ok) {
        if (result.code === "AUTH_REQUIRED") {
          const next = isEdit
            ? `/dashboard/projects/${encodeURIComponent(projectId!)}/edit`
            : "/dashboard/projects/new";
          router.push(`/login?next=${encodeURIComponent(next)}`);
          return;
        }

        if (result.errors) {
          setErrors((current) => ({ ...current, ...result.errors }));
          for (const step of [0, 1, 2, 3] as FormStep[]) {
            if (STEP_FIELD_MAP[step].some((key) => key in result.errors!)) {
              setCurrentStep(step);
              break;
            }
          }
        }

        const apiMessage = [result.error, result.details]
          .filter((part): part is string => Boolean(part && part.trim()))
          .join(" ");

        setSubmitError(
          apiMessage ||
            (isEdit
              ? "Unable to update project. Please try again."
              : "Unable to save project. Please check your Supabase configuration and try again.")
        );
        return;
      }

      if (result.project?.id) {
        setSavedProjectId(result.project.id);
      }

      router.refresh();
      setSubmitted(true);
    } catch {
      setSubmitError(
        isEdit
          ? "Unable to update project. Please try again."
          : "Unable to save project. Please check your Supabase configuration and try again."
      );
    } finally {
      setIsSubmitting(false);
    }
  }

  function handleClearForm() {
    const confirmed = window.confirm(
      isEdit
        ? "Revert all unsaved changes back to the saved project values?"
        : "Clear all entered information and reset the form?"
    );
    if (!confirmed) return;
    setFormData(isEdit && initialData ? initialData : initialProjectFormData);
    setErrors({});
    setCurrentStep(0);
    setSubmitted(false);
    setSubmitError(null);
  }

  function handleCreateAnother() {
    setFormData(initialProjectFormData);
    setErrors({});
    setCurrentStep(0);
    setSubmitted(false);
    setSavedProjectId(null);
    setSubmitError(null);
  }

  function handleStepClick(step: FormStep) {
    if (isEdit || step <= currentStep) {
      setErrors({});
      setCurrentStep(step);
    }
  }

  if (submitted) {
    return (
      <ProjectSuccess
        mode={isEdit ? "edit" : "create"}
        projectId={savedProjectId}
        projectName={formData.projectName}
        onCreateAnother={handleCreateAnother}
      />
    );
  }

  const sectionProps = {
    data: formData,
    errors,
    onChange: updateField,
  };

  return (
    <div>
      <ProjectProgress
        currentStep={currentStep}
        onStepClick={handleStepClick}
        allowJumpAhead={isEdit}
      />

      <div className="space-y-6">
        {currentStep === 0 ? <ProjectBasicInfo {...sectionProps} /> : null}
        {currentStep === 1 ? <ProjectProblemSolution {...sectionProps} /> : null}
        {currentStep === 2 ? <ProjectTargetUsers {...sectionProps} /> : null}
        {currentStep === 3 ? (
          <>
            <ProjectResearchGoals {...sectionProps} />
            <ProjectStageSection {...sectionProps} />
            <ProjectAdditionalContext {...sectionProps} />
          </>
        ) : null}
        {currentStep === 4 ? (
          <ProjectReview data={formData} onEdit={handleStepClick} mode={isEdit ? "edit" : "create"} />
        ) : null}
      </div>

      {submitError ? (
        <p
          className="mt-6 rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive"
          role="alert"
        >
          {submitError}
        </p>
      ) : null}

      <div className="mt-8 flex flex-col-reverse gap-3 border-t border-border/60 pt-6 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="ghost"
            onClick={handleClearForm}
            disabled={isSubmitting}
          >
            {isEdit ? "Reset Changes" : "Clear Form"}
          </Button>
          {isEdit && projectId ? (
            <Link
              href={`/dashboard/projects/${projectId}`}
              className={buttonVariants({ variant: "ghost" })}
            >
              Cancel
            </Link>
          ) : null}
        </div>

        <div className="flex flex-col gap-3 sm:flex-row">
          {currentStep > 0 ? (
            <Button
              type="button"
              variant="outline"
              onClick={handleBack}
              disabled={isSubmitting}
            >
              Previous
            </Button>
          ) : null}

          {currentStep < 4 ? (
            <Button type="button" onClick={handleContinue} disabled={isSubmitting}>
              Continue
            </Button>
          ) : (
            <Button
              type="button"
              onClick={handleSubmit}
              disabled={isSubmitting}
            >
              {isSubmitting
                ? "Saving..."
                : isEdit
                  ? "Save Changes"
                  : "Save Project"}
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}
