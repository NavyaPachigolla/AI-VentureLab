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
  ProjectBrief,
  ProjectExistenceOutput,
  SimilarProject,
} from "@/lib/agents/types";

const SYSTEM_PROMPT = `You are the Project Existence Agent for AI VentureLab.
Analyze ONLY the provided verified evidence items (GitHub repositories, research papers, web search results, and Product Hunt launches) to determine whether similar projects already exist.
STRICT ACCURACY RULES:
- Use ONLY the provided [SRC-x] sources. NEVER invent URLs, repositories, papers, or products.
- Cite every factual match using its exact sourceId (e.g., "SRC-1") and exact url from the prompt.
- Clearly distinguish facts ("fact") from interpretation ("analysis").
Return ONLY a valid JSON object matching this schema:
{
  "summary": "string",
  "existingSolutionLevel": "saturated" | "moderate" | "emerging" | "unknown",
  "similarProjects": [
    {
      "name": "string",
      "sourceId": "SRC-1",
      "url": "https://...",
      "sourceType": "github | research_paper | google_search | product_hunt",
      "matchLevel": "high" | "medium" | "low",
      "similarityReason": "string",
      "differences": ["string"]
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

export async function runProjectExistenceAgent(
  brief: ProjectBrief,
  registry: EvidenceRegistry,
  llm: LlmClient,
  options: { instruction?: string; timeoutMs?: number } = {}
): Promise<AgentRunResult<ProjectExistenceOutput>> {
  const relevant = filterEvidenceByTypes(registry, [
    "github",
    "research_paper",
    "google_search",
    "product_hunt",
    "web",
  ]);

  if (relevant.length === 0) {
    return {
      ok: true,
      attempts: 0,
      warnings: ["No GitHub, paper, Product Hunt, or web evidence was retrieved."],
      output: {
        summary:
          "No external project, paper, or web search results were available to assess existing solutions.",
        noEvidenceAvailable: true,
        existingSolutionLevel: "unknown",
        similarProjects: [],
        keyFindings: [],
        limitations: [
          "No verified external evidence was returned from GitHub, arXiv, Product Hunt, or web search connectors.",
        ],
      },
    };
  }

  const userPrompt = [
    formatBriefForPrompt(brief),
    options.instruction ? `\nCoordinator Guidance: ${options.instruction}` : "",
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

  const similarProjects: SimilarProject[] = [];
  if (Array.isArray(data.similarProjects)) {
    for (const raw of data.similarProjects.slice(0, 12)) {
      if (!raw || typeof raw !== "object") continue;
      const rec = raw as Record<string, unknown>;
      const name = asString(rec.name, 160);
      const similarityReason = asString(rec.similarityReason, 400);
      if (!name || !similarityReason) continue;

      const rawSourceId = asString(rec.sourceId, 32);
      const rawUrl = asString(rec.url, 2048);
      const verified = verifySingleCitation(rawSourceId, rawUrl, registry);
      if (verified.droppedUnverifiedUrl) droppedUrls += 1;

      similarProjects.push({
        name,
        sourceId: verified.sourceId,
        url: verified.url,
        sourceType: asString(rec.sourceType, 64) ?? "unknown",
        matchLevel: asEnum(
          rec.matchLevel,
          ["high", "medium", "low"] as const,
          "medium"
        ),
        similarityReason,
        differences: asStringArray(rec.differences, 5, 200),
        evidenceStatus: verified.sourceId ? "supported" : "unsupported",
      });
    }
  }

  const claimsResult = sanitizeClaims(data.keyFindings, "fact", registry);
  droppedUrls += claimsResult.droppedUrls;

  const limitations = asStringArray(data.limitations, 10, 300);
  if (droppedUrls > 0) {
    const msg = `Stripped ${droppedUrls} unverified or fabricated URL(s) not present in collected sources.`;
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
        "Analyzed available external sources for similar existing solutions.",
      noEvidenceAvailable: false,
      existingSolutionLevel: asEnum(
        data.existingSolutionLevel,
        ["saturated", "moderate", "emerging", "unknown"] as const,
        "unknown"
      ),
      similarProjects,
      keyFindings: claimsResult.claims,
      limitations,
    },
  };
}
