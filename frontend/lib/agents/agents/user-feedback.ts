import { formatBriefForPrompt } from "@/lib/agents/brief";
import {
  filterEvidenceByTypes,
  formatEvidenceForPrompt,
  verifySingleCitation,
  type EvidenceRegistry,
} from "@/lib/agents/evidence";
import { asEnum, asString, asStringArray } from "@/lib/agents/json";
import type { LlmClient } from "@/lib/agents/llm/types";
import type { AgentRunResult } from "@/lib/agents/agents/research-coordinator";
import type {
  FeedbackItem,
  ProjectBrief,
  UserFeedbackOutput,
} from "@/lib/agents/types";

const SYSTEM_PROMPT = `You are the User Feedback Agent for AI VentureLab.
Analyze ONLY the provided verified Reddit discussions and permitted feedback sources to identify real user complaints, pain points, and unmet needs.
STRICT ACCURACY RULES:
- NEVER invent customer reviews, quotes, complaints, or URLs.
- Keep "evidenceQuote" strictly faithful to actual text present in the provided source summary, or null if no direct quote exists.
- Clearly separate factual evidence ("evidenceQuote") from your analysis ("interpretation").
Return ONLY a valid JSON object matching this schema:
{
  "summary": "string",
  "painPoints": [
    {
      "painPoint": "string",
      "category": "complaint" | "unmet_need" | "workflow_friction" | "pricing" | "other",
      "evidenceQuote": "exact short excerpt or null",
      "interpretation": "string",
      "sourceId": "SRC-1",
      "url": "https://..."
    }
  ],
  "unmetNeeds": ["string"],
  "limitations": ["string"]
}`;

export async function runUserFeedbackAgent(
  brief: ProjectBrief,
  registry: EvidenceRegistry,
  llm: LlmClient,
  options: { instruction?: string; timeoutMs?: number } = {}
): Promise<AgentRunResult<UserFeedbackOutput>> {
  const feedbackSources = filterEvidenceByTypes(registry, ["reddit"]);

  if (feedbackSources.length === 0) {
    return {
      ok: true,
      attempts: 0,
      warnings: ["No Reddit user-feedback discussions were retrieved."],
      output: {
        summary:
          "No verified user discussions were retrieved from Reddit or other permitted feedback sources. No customer feedback was fabricated.",
        noEvidenceAvailable: true,
        actualEvidenceCount: 0,
        painPoints: [],
        unmetNeeds: [],
        limitations: [
          "Reddit API returned no discussions or is not configured; user pain points require real community evidence or user interviews.",
        ],
      },
    };
  }

  const userPrompt = [
    formatBriefForPrompt(brief),
    options.instruction ? `\nCoordinator Guidance: ${options.instruction}` : "",
    "\nVERIFIED USER DISCUSSION SOURCES:",
    formatEvidenceForPrompt(feedbackSources),
  ]
    .filter(Boolean)
    .join("\n");

  const result = await llm.generateJson({
    systemPrompt: SYSTEM_PROMPT,
    userPrompt,
    temperature: 0.2,
    timeoutMs: options.timeoutMs,
  });

  if (!result.ok) {
    return { ok: false, error: result.error, attempts: result.attempts };
  }

  const warnings: string[] = [];
  const data = result.data;
  let droppedUrls = 0;

  const painPoints: FeedbackItem[] = [];
  if (Array.isArray(data.painPoints)) {
    for (const raw of data.painPoints.slice(0, 12)) {
      if (!raw || typeof raw !== "object") continue;
      const rec = raw as Record<string, unknown>;
      const painPoint = asString(rec.painPoint, 300);
      const interpretation = asString(rec.interpretation, 400);
      if (!painPoint || !interpretation) continue;

      const verified = verifySingleCitation(
        asString(rec.sourceId, 32),
        asString(rec.url, 2048),
        registry
      );
      if (verified.droppedUnverifiedUrl) droppedUrls += 1;

      painPoints.push({
        painPoint,
        category: asEnum(
          rec.category,
          ["complaint", "unmet_need", "workflow_friction", "pricing", "other"] as const,
          "other"
        ),
        evidenceQuote: verified.sourceId
          ? asString(rec.evidenceQuote, 300)
          : null,
        interpretation,
        sourceId: verified.sourceId,
        url: verified.url,
        evidenceStatus: verified.sourceId ? "supported" : "unsupported",
      });
    }
  }

  const limitations = asStringArray(data.limitations, 10, 300);
  if (droppedUrls > 0) {
    const msg = `Stripped ${droppedUrls} unverified feedback URL(s) not present in collected sources.`;
    warnings.push(msg);
    limitations.push(msg);
  }

  return {
    ok: true,
    attempts: result.attempts,
    warnings,
    output: {
      summary:
        asString(data.summary, 800) ??
        "Analyzed available community discussions for pain points and unmet needs.",
      noEvidenceAvailable: false,
      actualEvidenceCount: feedbackSources.length,
      painPoints,
      unmetNeeds: asStringArray(data.unmetNeeds, 10, 250),
      limitations,
    },
  };
}
