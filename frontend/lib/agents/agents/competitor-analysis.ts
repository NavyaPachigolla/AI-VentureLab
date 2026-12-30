import { formatBriefForPrompt } from "@/lib/agents/brief";
import {
  filterEvidenceByTypes,
  formatEvidenceForPrompt,
  sanitizeClaims,
  verifySingleCitation,
  type EvidenceRegistry,
} from "@/lib/agents/evidence";
import { asEnum, asString, asStringArray } from "@/lib/agents/json";
import type { LlmClient } from "@/lib/agents/llm/types";
import type { AgentRunResult } from "@/lib/agents/agents/research-coordinator";
import type {
  CompetitorAnalysisOutput,
  CompetitorEntry,
  ProjectBrief,
  ProjectExistenceOutput,
} from "@/lib/agents/types";

const SYSTEM_PROMPT = `You are the Competitor Analysis Agent for AI VentureLab.
Analyze ONLY the provided verified evidence items (products, repositories, and web search results) to compare existing competitors.
STRICT ACCURACY RULES:
- NEVER fabricate competitors, pricing, features, or URLs.
- Cite every competitor and factual comparison using exact sourceId ("SRC-x") and url from the prompt.
- If strengths/weaknesses are inferred rather than explicitly stated, frame them objectively.
Return ONLY a valid JSON object matching this schema:
{
  "summary": "string",
  "competitors": [
    {
      "name": "string",
      "sourceId": "SRC-1",
      "url": "https://...",
      "category": "product" | "open_source" | "web_solution" | "other",
      "features": ["string"],
      "strengths": ["string"],
      "weaknesses": ["string"],
      "positioningSummary": "string"
    }
  ],
  "featureComparison": [
    {
      "feature": "string",
      "notes": "string",
      "supportedBySourceIds": ["SRC-1"]
    }
  ],
  "keyFindings": [
    {
      "statement": "string",
      "kind": "fact" | "analysis",
      "sourceIds": ["SRC-1"],
      "urls": ["https://..."]
    }
  ],
  "limitations": ["string"]
}`;

export async function runCompetitorAnalysisAgent(
  brief: ProjectBrief,
  registry: EvidenceRegistry,
  llm: LlmClient,
  options: {
    instruction?: string;
    existenceOutput?: ProjectExistenceOutput | null;
    timeoutMs?: number;
  } = {}
): Promise<AgentRunResult<CompetitorAnalysisOutput>> {
  const relevant = filterEvidenceByTypes(registry, [
    "product_hunt",
    "github",
    "google_search",
    "web",
  ]);

  if (relevant.length === 0) {
    return {
      ok: true,
      attempts: 0,
      warnings: ["No product, repository, or web evidence was retrieved for competitor analysis."],
      output: {
        summary:
          "No verified product, repository, or web results were available to compare competitors.",
        noEvidenceAvailable: true,
        competitors: [],
        featureComparison: [],
        keyFindings: [],
        limitations: [
          "Competitor comparison could not be performed because no external competitor sources were returned.",
        ],
      },
    };
  }

  const userPrompt = [
    formatBriefForPrompt(brief),
    options.instruction ? `\nCoordinator Guidance: ${options.instruction}` : "",
    options.existenceOutput && options.existenceOutput.similarProjects.length > 0
      ? `\nSimilar Projects Identified:\n${options.existenceOutput.similarProjects
          .map((p) => `- ${p.name} (${p.matchLevel}) [${p.sourceId ?? "unverified"}]`)
          .join("\n")}`
      : "",
    "\nVERIFIED EVIDENCE SOURCES:",
    formatEvidenceForPrompt(relevant),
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

  const competitors: CompetitorEntry[] = [];
  if (Array.isArray(data.competitors)) {
    for (const raw of data.competitors.slice(0, 10)) {
      if (!raw || typeof raw !== "object") continue;
      const rec = raw as Record<string, unknown>;
      const name = asString(rec.name, 160);
      if (!name) continue;

      const verified = verifySingleCitation(
        asString(rec.sourceId, 32),
        asString(rec.url, 2048),
        registry
      );
      if (verified.droppedUnverifiedUrl) droppedUrls += 1;

      competitors.push({
        name,
        sourceId: verified.sourceId,
        url: verified.url,
        category: asEnum(
          rec.category,
          ["product", "open_source", "web_solution", "other"] as const,
          "other"
        ),
        features: asStringArray(rec.features, 8, 160),
        strengths: asStringArray(rec.strengths, 6, 200),
        weaknesses: asStringArray(rec.weaknesses, 6, 200),
        positioningSummary:
          asString(rec.positioningSummary, 400) ?? "No positioning details provided.",
        evidenceStatus: verified.sourceId ? "supported" : "unsupported",
      });
    }
  }

  const featureComparison: CompetitorAnalysisOutput["featureComparison"] = [];
  if (Array.isArray(data.featureComparison)) {
    for (const raw of data.featureComparison.slice(0, 12)) {
      if (!raw || typeof raw !== "object") continue;
      const rec = raw as Record<string, unknown>;
      const feature = asString(rec.feature, 160);
      const notes = asString(rec.notes, 300);
      if (!feature || !notes) continue;

      const supportedIds = asStringArray(rec.supportedBySourceIds, 6, 32).filter(
        (id) => registry.byId.has(id)
      );

      featureComparison.push({
        feature,
        notes,
        supportedBySourceIds: supportedIds,
        evidenceStatus: supportedIds.length > 0 ? "supported" : "unsupported",
      });
    }
  }

  const claimsResult = sanitizeClaims(data.keyFindings, "analysis", registry);
  droppedUrls += claimsResult.droppedUrls;

  const limitations = asStringArray(data.limitations, 10, 300);
  if (droppedUrls > 0) {
    const msg = `Stripped ${droppedUrls} unverified competitor URL(s) not present in collected sources.`;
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
        "Compared available products and repositories.",
      noEvidenceAvailable: false,
      competitors,
      featureComparison,
      keyFindings: claimsResult.claims,
      limitations,
    },
  };
}
