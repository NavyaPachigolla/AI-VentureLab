import {
  CHAR_LIMITS,
  INDUSTRIES,
  PROJECT_TYPES,
  RESEARCH_GOALS,
  USER_TYPES,
} from "@/components/projects/project-options";
import type { ProjectFormData, ProjectStage, ProjectType } from "@/types/project";

const PROJECT_STAGES: ProjectStage[] = [
  "idea",
  "problem-validated",
  "prototype",
  "mvp",
  "existing-product",
];

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const EXTRA_LIMITS = {
  projectName: 150,
  targetGeography: 200,
} as const;

export type ProjectPayloadValidationResult =
  | { success: true; data: ProjectFormData }
  | { success: false; errors: Record<string, string> };

export function isValidProjectId(id: string): boolean {
  return typeof id === "string" && UUID_REGEX.test(id.trim());
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0;
}

function isStringArray(value: unknown): value is string[] {
  return (
    Array.isArray(value) && value.every((item) => typeof item === "string")
  );
}

function validateOptionalString(
  value: unknown,
  fieldLabel: string,
  maxLength: number
): string | null {
  if (value === undefined || value === null || value === "") {
    return null;
  }
  if (typeof value !== "string") {
    return `${fieldLabel} must be a string.`;
  }
  if (value.trim().length > maxLength) {
    return `${fieldLabel} must be ${maxLength} characters or less.`;
  }
  return null;
}

export function validateProjectPayload(
  body: unknown
): ProjectPayloadValidationResult {
  const errors: Record<string, string> = {};

  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return { success: false, errors: { form: "Invalid request body." } };
  }

  const payload = body as Record<string, unknown>;

  const projectName = payload.projectName;
  const projectType = payload.projectType;
  const industry = payload.industry;
  const shortDescription = payload.shortDescription;
  const problemStatement = payload.problemStatement;
  const solutionIdea = payload.solutionIdea;
  const currentAlternative = payload.currentAlternative;
  const primaryTargetUsers = payload.primaryTargetUsers;
  const userTypes = payload.userTypes;
  const targetGeography = payload.targetGeography;
  const researchGoals = payload.researchGoals;
  const projectStage = payload.projectStage;
  const knownCompetitors = payload.knownCompetitors;
  const technologiesConsidered = payload.technologiesConsidered;
  const additionalNotes = payload.additionalNotes;

  if (!isNonEmptyString(projectName)) {
    errors.projectName = "Project name is required.";
  } else if (projectName.trim().length > EXTRA_LIMITS.projectName) {
    errors.projectName = `Project name must be ${EXTRA_LIMITS.projectName} characters or less.`;
  }

  if (
    typeof projectType !== "string" ||
    !PROJECT_TYPES.includes(projectType as ProjectType)
  ) {
    errors.projectType = "A valid project type is required.";
  }

  if (
    industry !== "" &&
    industry !== null &&
    industry !== undefined &&
    (typeof industry !== "string" ||
      !INDUSTRIES.includes(industry as (typeof INDUSTRIES)[number]))
  ) {
    errors.industry = "Industry must be a valid option.";
  }

  if (!isNonEmptyString(shortDescription)) {
    errors.shortDescription = "Short description is required.";
  } else if (shortDescription.trim().length > CHAR_LIMITS.shortDescription) {
    errors.shortDescription = `Short description must be ${CHAR_LIMITS.shortDescription} characters or less.`;
  }

  if (!isNonEmptyString(problemStatement)) {
    errors.problemStatement = "Problem statement is required.";
  } else if (problemStatement.trim().length > CHAR_LIMITS.problemStatement) {
    errors.problemStatement = `Problem statement must be ${CHAR_LIMITS.problemStatement} characters or less.`;
  }

  if (!isNonEmptyString(solutionIdea)) {
    errors.solutionIdea = "Solution idea is required.";
  } else if (solutionIdea.trim().length > CHAR_LIMITS.solutionIdea) {
    errors.solutionIdea = `Solution idea must be ${CHAR_LIMITS.solutionIdea} characters or less.`;
  }

  const currentAlternativeError = validateOptionalString(
    currentAlternative,
    "Current alternative",
    CHAR_LIMITS.currentAlternative
  );
  if (currentAlternativeError) {
    errors.currentAlternative = currentAlternativeError;
  }

  if (!isNonEmptyString(primaryTargetUsers)) {
    errors.primaryTargetUsers = "Primary target users are required.";
  } else if (primaryTargetUsers.trim().length > CHAR_LIMITS.primaryTargetUsers) {
    errors.primaryTargetUsers = `Primary target users must be ${CHAR_LIMITS.primaryTargetUsers} characters or less.`;
  }

  if (!isStringArray(userTypes)) {
    errors.userTypes = "User types must be an array of strings.";
  } else if (
    userTypes.some(
      (type) => !USER_TYPES.includes(type as (typeof USER_TYPES)[number])
    )
  ) {
    errors.userTypes = "User types contain invalid values.";
  }

  const targetGeographyError = validateOptionalString(
    targetGeography,
    "Target geography",
    EXTRA_LIMITS.targetGeography
  );
  if (targetGeographyError) {
    errors.targetGeography = targetGeographyError;
  }

  if (!isStringArray(researchGoals) || researchGoals.length === 0) {
    errors.researchGoals = "Please select at least one research goal.";
  } else if (
    researchGoals.some(
      (goal) => !RESEARCH_GOALS.some((option) => option.value === goal)
    )
  ) {
    errors.researchGoals = "Research goals contain invalid values.";
  }

  if (
    typeof projectStage !== "string" ||
    !PROJECT_STAGES.includes(projectStage as ProjectStage)
  ) {
    errors.projectStage = "A valid project stage is required.";
  }

  const knownCompetitorsError = validateOptionalString(
    knownCompetitors,
    "Known competitors",
    CHAR_LIMITS.knownCompetitors
  );
  if (knownCompetitorsError) {
    errors.knownCompetitors = knownCompetitorsError;
  }

  const technologiesError = validateOptionalString(
    technologiesConsidered,
    "Technologies considered",
    CHAR_LIMITS.technologiesConsidered
  );
  if (technologiesError) {
    errors.technologiesConsidered = technologiesError;
  }

  const additionalNotesError = validateOptionalString(
    additionalNotes,
    "Additional notes",
    CHAR_LIMITS.additionalNotes
  );
  if (additionalNotesError) {
    errors.additionalNotes = additionalNotesError;
  }

  if (Object.keys(errors).length > 0) {
    return { success: false, errors };
  }

  const uniqueUserTypes = Array.from(
    new Set(userTypes as ProjectFormData["userTypes"])
  );
  const uniqueResearchGoals = Array.from(
    new Set(researchGoals as ProjectFormData["researchGoals"])
  );

  return {
    success: true,
    data: {
      projectName: (projectName as string).trim(),
      projectType: projectType as ProjectType,
      industry: (typeof industry === "string"
        ? industry
        : "") as ProjectFormData["industry"],
      shortDescription: (shortDescription as string).trim(),
      problemStatement: (problemStatement as string).trim(),
      solutionIdea: (solutionIdea as string).trim(),
      currentAlternative:
        typeof currentAlternative === "string" ? currentAlternative.trim() : "",
      primaryTargetUsers: (primaryTargetUsers as string).trim(),
      userTypes: uniqueUserTypes,
      targetGeography:
        typeof targetGeography === "string" ? targetGeography.trim() : "",
      researchGoals: uniqueResearchGoals,
      projectStage: projectStage as ProjectStage,
      knownCompetitors:
        typeof knownCompetitors === "string" ? knownCompetitors.trim() : "",
      technologiesConsidered:
        typeof technologiesConsidered === "string"
          ? technologiesConsidered.trim()
          : "",
      additionalNotes:
        typeof additionalNotes === "string" ? additionalNotes.trim() : "",
    },
  };
}
