import type { Project } from "@/components/dashboard/dashboard-data";
import {
  INDUSTRIES,
  PROJECT_TYPES,
  RESEARCH_GOALS,
  USER_TYPES,
} from "@/components/projects/project-options";
import type {
  Industry,
  ProjectFormData,
  ProjectStage,
  ProjectType,
  ResearchGoal,
  UserType,
} from "@/types/project";
import type {
  ProjectInsert,
  ProjectRecord,
  ProjectUpdate,
} from "@/types/database";

const VALID_STAGES: ProjectStage[] = [
  "idea",
  "problem-validated",
  "prototype",
  "mvp",
  "existing-product",
];

export function formatRelativeUpdatedAt(isoDate: string): string {
  const updatedAt = new Date(isoDate);
  if (Number.isNaN(updatedAt.getTime())) return "Unknown";

  const now = new Date();
  const diffMs = now.getTime() - updatedAt.getTime();
  const diffMinutes = Math.floor(diffMs / (1000 * 60));
  const diffHours = Math.floor(diffMs / (1000 * 60 * 60));
  const diffDays = Math.floor(diffMs / (1000 * 60 * 60 * 24));

  if (diffMinutes < 1) return "Just now";
  if (diffMinutes < 60) {
    return `${diffMinutes} minute${diffMinutes === 1 ? "" : "s"} ago`;
  }
  if (diffHours < 24) {
    return `${diffHours} hour${diffHours === 1 ? "" : "s"} ago`;
  }
  if (diffDays === 1) return "Yesterday";
  if (diffDays < 7) return `${diffDays} days ago`;

  return formatProjectDate(isoDate);
}

export function formatProjectDate(isoDate: string): string {
  const date = new Date(isoDate);
  if (Number.isNaN(date.getTime())) return "—";

  return date.toLocaleDateString("en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}

export function formatProjectDateTime(isoDate: string): string {
  const date = new Date(isoDate);
  if (Number.isNaN(date.getTime())) return "—";

  return date.toLocaleString("en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

export function mapProjectRecordToDashboardProject(
  record: ProjectRecord
): Project {
  return {
    id: record.id,
    name: record.project_name,
    description: record.short_description,
    industry: record.industry,
    projectType: record.project_type,
    projectStage: record.project_stage,
    status: record.status,
    validationScore: record.validation_score,
    createdAt: record.created_at,
    updatedAt: record.updated_at,
    lastUpdated: formatRelativeUpdatedAt(record.updated_at),
  };
}

export function mapProjectRecordToFormData(
  record: ProjectRecord
): ProjectFormData {
  const projectType = PROJECT_TYPES.includes(record.project_type as ProjectType)
    ? (record.project_type as ProjectType)
    : "";
  const industry =
    record.industry && INDUSTRIES.includes(record.industry as Industry)
      ? (record.industry as Industry)
      : "";
  const userTypes = (record.user_types ?? []).filter((value): value is UserType =>
    USER_TYPES.includes(value as UserType)
  );
  const researchGoals = (record.research_goals ?? []).filter(
    (value): value is ResearchGoal =>
      RESEARCH_GOALS.some((option) => option.value === value)
  );
  const projectStage = VALID_STAGES.includes(record.project_stage as ProjectStage)
    ? (record.project_stage as ProjectStage)
    : "idea";

  return {
    projectName: record.project_name,
    projectType,
    industry,
    shortDescription: record.short_description,
    problemStatement: record.problem_statement,
    solutionIdea: record.solution_idea,
    currentAlternative: record.current_alternative ?? "",
    primaryTargetUsers: record.primary_target_users,
    userTypes,
    targetGeography: record.target_geography ?? "",
    researchGoals,
    projectStage,
    knownCompetitors: record.known_competitors ?? "",
    technologiesConsidered: record.technologies_considered ?? "",
    additionalNotes: record.additional_notes ?? "",
  };
}

export function mapFormDataToProjectInsert(
  data: ProjectFormData,
  userId: string
): ProjectInsert {
  return {
    user_id: userId,
    project_name: data.projectName,
    project_type: data.projectType,
    industry: data.industry || null,
    short_description: data.shortDescription,
    problem_statement: data.problemStatement,
    solution_idea: data.solutionIdea,
    current_alternative: data.currentAlternative || null,
    primary_target_users: data.primaryTargetUsers,
    user_types: data.userTypes,
    target_geography: data.targetGeography || null,
    research_goals: data.researchGoals,
    project_stage: data.projectStage,
    known_competitors: data.knownCompetitors || null,
    technologies_considered: data.technologiesConsidered || null,
    additional_notes: data.additionalNotes || null,
    status: "Draft",
    validation_score: null,
  };
}

/**
 * Maps validated form input to an update payload.
 * Intentionally excludes ownership/lifecycle fields (id, user_id, status, validation_score, created_at).
 */
export function mapFormDataToProjectUpdate(
  data: ProjectFormData
): ProjectUpdate {
  return {
    project_name: data.projectName,
    project_type: data.projectType,
    industry: data.industry || null,
    short_description: data.shortDescription,
    problem_statement: data.problemStatement,
    solution_idea: data.solutionIdea,
    current_alternative: data.currentAlternative || null,
    primary_target_users: data.primaryTargetUsers,
    user_types: data.userTypes,
    target_geography: data.targetGeography || null,
    research_goals: data.researchGoals,
    project_stage: data.projectStage,
    known_competitors: data.knownCompetitors || null,
    technologies_considered: data.technologiesConsidered || null,
    additional_notes: data.additionalNotes || null,
  };
}
