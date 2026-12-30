import { formatBriefForPrompt } from "@/lib/agents/brief";
import { asString, asStringArray } from "@/lib/agents/json";
import type { LlmClient } from "@/lib/agents/llm/types";
import type {
  AgentExecutionError,
  ProjectBrief,
  ResearchPlanOutput,
} from "@/lib/agents/types";
import {
  SELECTABLE_RESEARCH_SOURCES,
  type SelectableResearchSource,
} from "@/lib/research/types";
import type { ResearchAgentName } from "@/types/database";

const SYSTEM_PROMPT = `You are the Research Coordinator Agent for AI VentureLab.
Your job is to inspect a project brief and return a concise JSON research plan.
Allowed research sources (use exact strings only): "github", "research_paper", "reddit", "product_hunt", "google_search".
Return ONLY a valid JSON object matching this schema:
{
  "summary": "string",
  "selectedSources": ["github", "research_paper", ...],
  "searchQueries": ["concise search query 1", "concise search query 2"],
  "focusAreas": ["focus area 1", ...],
  "agentInstructions": {
    "project_existence": "string",
    "competitor_analysis": "string",
    "user_feedback": "string",
    "innovation": "string",
    "report_generation": "string"
  }
}
Do not invent facts or competitors. Keep searchQueries between 1 and 4 concise keyword phrases (2-120 chars each).`;

export type AgentRunResult<T> =
  | { ok: true; output: T; attempts: number; warnings: string[] }
  | { ok: false; error: AgentExecutionError; attempts: number };

export async function runResearchCoordinatorAgent(
  brief: ProjectBrief,
  llm: LlmClient,
  options: {
    sourcesOverride?: SelectableResearchSource[];
    timeoutMs?: number;
  } = {}
): Promise<AgentRunResult<ResearchPlanOutput>> {
  const result = await llm.generateJson({
    systemPrompt: SYSTEM_PROMPT,
    userPrompt: formatBriefForPrompt(brief),
    temperature: 0.2,
    timeoutMs: options.timeoutMs,
  });

  if (!result.ok) {
    return { ok: false, error: result.error, attempts: result.attempts };
  }

  const warnings: string[] = [];
  const data = result.data;

  const summary =
    asString(data.summary, 600) ??
    `Research plan for ${brief.projectName}.`;

  let selectedSources: SelectableResearchSource[];
  if (options.sourcesOverride && options.sourcesOverride.length > 0) {
    selectedSources = Array.from(new Set(options.sourcesOverride));
  } else {
    const rawSources = Array.isArray(data.selectedSources)
      ? data.selectedSources
      : [];
    const validSources = Array.from(
      new Set(
        rawSources.filter(
          (src): src is SelectableResearchSource =>
            typeof src === "string" &&
            SELECTABLE_RESEARCH_SOURCES.includes(
              src as SelectableResearchSource
            )
        )
      )
    );
    if (validSources.length === 0) {
      warnings.push(
        "Coordinator returned no valid research sources; defaulted to all available connectors."
      );
      selectedSources = [...SELECTABLE_RESEARCH_SOURCES];
    } else {
      selectedSources = validSources;
    }
  }

  const rawQueries = asStringArray(data.searchQueries, 4, 150).filter(
    (q) => q.length >= 2
  );
  const searchQueries =
    rawQueries.length > 0
      ? rawQueries
      : [brief.projectName.trim().slice(0, 120)];
  if (rawQueries.length === 0) {
    warnings.push(
      "Coordinator returned no usable search queries; defaulted to the project name."
    );
  }

  const focusAreas = asStringArray(data.focusAreas, 8, 200);
  const agentInstructions: Partial<Record<ResearchAgentName, string>> = {};

  if (data.agentInstructions && typeof data.agentInstructions === "object") {
    const rawInst = data.agentInstructions as Record<string, unknown>;
    for (const agent of [
      "project_existence",
      "competitor_analysis",
      "user_feedback",
      "innovation",
      "report_generation",
    ] as ResearchAgentName[]) {
      const text = asString(rawInst[agent], 400);
      if (text) agentInstructions[agent] = text;
    }
  }

  return {
    ok: true,
    attempts: result.attempts,
    warnings,
    output: {
      summary,
      selectedSources,
      searchQueries,
      focusAreas,
      agentInstructions,
    },
  };
}
