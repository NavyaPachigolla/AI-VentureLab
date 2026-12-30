import { formatBriefForPrompt } from "@/lib/agents/brief";
import type { EvidenceRegistry } from "@/lib/agents/evidence";
import { asEnum, asString, asStringArray } from "@/lib/agents/json";
import type { LlmClient } from "@/lib/agents/llm/types";
import type { AgentRunResult } from "@/lib/agents/agents/research-coordinator";
import type {
  CompetitorAnalysisOutput,
  InnovationOutput,
  InnovationRecommendation,
  ProjectBrief,
  ProjectExistenceOutput,
  UserFeedbackOutput,
} from "@/lib/agents/types";

const SYSTEM_PROMPT = `You are the Innovation Agent for AI VentureLab.
Using the project brief and upstream agent findings (existing projects, competitor analysis, and user feedback), propose practical, differentiated product features and opportunities.
STRICT ACCURACY RULES:
- Clearly distinguish recommendations from verified facts.
- Cite supportingSourceIds ONLY from the provided [SRC-x] IDs. If a recommendation is creative synthesis without a direct source, return an empty array for supportingSourceIds.
- Do not invent competitor weaknesses or customer complaints that upstream agents did not provide.
Return ONLY a valid JSON object matching this schema:
{
  "summary": "string",
  "missingFeatures": ["string"],
  "opportunities": ["string"],
  "recommendations": [
    {
      "title": "string",
      "description": "string",
      "whyUseful": "string",
      "priority": "high" | "medium" | "low",
      "basedOn": ["competitor_gap | user_feedback | project_brief"],
      "supportingSourceIds": ["SRC-1"]
    }
  ],
  "limitations": ["string"]
}`;

export async function runInnovationAgent(
  brief: ProjectBrief,
  registry: EvidenceRegistry,
  llm: LlmClient,
  upstream: {
    existence?: ProjectExistenceOutput | null;
    competitors?: CompetitorAnalysisOutput | null;
    feedback?: UserFeedbackOutput | null;
  },
  options: { instruction?: string; timeoutMs?: number } = {}
): Promise<AgentRunResult<InnovationOutput>> {
  const upstreamSections: string[] = [];

  if (upstream.existence) {
    upstreamSections.push(
      `EXISTING SOLUTIONS (${upstream.existence.existingSolutionLevel}): ${upstream.existence.summary}\nSimilar: ${
        upstream.existence.similarProjects
          .map((p) => `${p.name} [${p.sourceId ?? "none"}]`)
          .join(", ") || "none"
      }`
    );
  }
  if (upstream.competitors) {
    upstreamSections.push(
      `COMPETITOR ANALYSIS: ${upstream.competitors.summary}\nCompetitors: ${
        upstream.competitors.competitors
          .map(
            (c) =>
              `${c.name} [${c.sourceId ?? "none"}] weaknesses=[${c.weaknesses.join("; ")}]`
          )
          .join(" | ") || "none"
      }`
    );
  }
  if (upstream.feedback) {
    upstreamSections.push(
      `USER FEEDBACK (evidenceCount=${upstream.feedback.actualEvidenceCount}): ${upstream.feedback.summary}\nPain points: ${
        upstream.feedback.painPoints
          .map((f) => `${f.painPoint} [${f.sourceId ?? "none"}]`)
          .join(" | ") || "none"
      }`
    );
  }

  const validIdsList = registry.items.map((item) => item.id).join(", ");

  const userPrompt = [
    formatBriefForPrompt(brief),
    options.instruction ? `\nCoordinator Guidance: ${options.instruction}` : "",
    `\nVALID SOURCE IDS: ${validIdsList || "NONE"}`,
    "\nUPSTREAM AGENT FINDINGS:",
    upstreamSections.length > 0
      ? upstreamSections.join("\n\n")
      : "No upstream agent outputs succeeded; base suggestions conservatively on the project brief only and note this limitation.",
  ]
    .filter(Boolean)
    .join("\n");

  const result = await llm.generateJson({
    systemPrompt: SYSTEM_PROMPT,
    userPrompt,
    temperature: 0.35,
    timeoutMs: options.timeoutMs,
  });

  if (!result.ok) {
    return { ok: false, error: result.error, attempts: result.attempts };
  }

  const warnings: string[] = [];
  const data = result.data;

  const recommendations: InnovationRecommendation[] = [];
  if (Array.isArray(data.recommendations)) {
    for (const raw of data.recommendations.slice(0, 10)) {
      if (!raw || typeof raw !== "object") continue;
      const rec = raw as Record<string, unknown>;
      const title = asString(rec.title, 160);
      const description = asString(rec.description, 400);
      const whyUseful = asString(rec.whyUseful, 400);
      if (!title || !description || !whyUseful) continue;

      const supportingSourceIds = asStringArray(
        rec.supportingSourceIds,
        6,
        32
      ).filter((id) => registry.byId.has(id));

      recommendations.push({
        title,
        description,
        whyUseful,
        priority: asEnum(
          rec.priority,
          ["high", "medium", "low"] as const,
          "medium"
        ),
        basedOn: asStringArray(rec.basedOn, 5, 64),
        supportingSourceIds,
        evidenceStatus: supportingSourceIds.length > 0 ? "supported" : "inferred",
      });
    }
  }

  const limitations = asStringArray(data.limitations, 10, 300);
  if (registry.items.length === 0) {
    const note =
      "Recommendations are inferred from the project brief only because no verified external sources were available.";
    warnings.push(note);
    if (!limitations.includes(note)) limitations.push(note);
  }

  return {
    ok: true,
    attempts: result.attempts,
    warnings,
    output: {
      summary:
        asString(data.summary, 800) ??
        "Generated differentiation ideas and feature recommendations.",
      missingFeatures: asStringArray(data.missingFeatures, 10, 220),
      opportunities: asStringArray(data.opportunities, 10, 250),
      recommendations,
      limitations,
    },
  };
}
