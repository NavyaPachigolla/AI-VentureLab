import type { ProjectBrief } from "@/lib/agents/types";
import type { ProjectRecord } from "@/types/database";

export function projectRecordToBrief(record: ProjectRecord): ProjectBrief {
  return {
    projectId: record.id,
    projectName: record.project_name,
    projectType: record.project_type,
    industry: record.industry,
    shortDescription: record.short_description,
    problemStatement: record.problem_statement,
    solutionIdea: record.solution_idea,
    currentAlternative: record.current_alternative,
    primaryTargetUsers: record.primary_target_users,
    userTypes: record.user_types,
    targetGeography: record.target_geography,
    researchGoals: record.research_goals,
    projectStage: record.project_stage,
    knownCompetitors: record.known_competitors,
    technologiesConsidered: record.technologies_considered,
    additionalNotes: record.additional_notes,
  };
}

export function formatBriefForPrompt(brief: ProjectBrief): string {
  return [
    `Project Name: ${brief.projectName}`,
    `Type: ${brief.projectType}`,
    `Industry: ${brief.industry ?? "Not specified"}`,
    `Stage: ${brief.projectStage}`,
    `Short Description: ${brief.shortDescription}`,
    `Problem Statement: ${brief.problemStatement}`,
    `Proposed Solution: ${brief.solutionIdea}`,
    `Current Alternative: ${brief.currentAlternative ?? "Not specified"}`,
    `Primary Target Users: ${brief.primaryTargetUsers}`,
    `User Types: ${brief.userTypes.length > 0 ? brief.userTypes.join(", ") : "Not specified"}`,
    `Target Geography: ${brief.targetGeography ?? "Not specified"}`,
    `Research Goals: ${brief.researchGoals.length > 0 ? brief.researchGoals.join(", ") : "Not specified"}`,
    `Known Competitors: ${brief.knownCompetitors ?? "Not specified"}`,
    `Technologies Considered: ${brief.technologiesConsidered ?? "Not specified"}`,
    `Additional Notes: ${brief.additionalNotes ?? "Not specified"}`,
  ].join("\n");
}
