import { formatBriefForPrompt } from "@/lib/agents/brief";
import {
  sanitizeClaims,
  toVerifiedCitations,
  type EvidenceRegistry,
} from "@/lib/agents/evidence";
import { asString, asStringArray } from "@/lib/agents/json";
import type { LlmClient } from "@/lib/agents/llm/types";
import type { AgentRunResult } from "@/lib/agents/agents/research-coordinator";
import type {
  AgentExecutionRecord,
  CompetitorAnalysisOutput,
  FinalReportOutput,
  InnovationOutput,
  ProjectBrief,
  ProjectExistenceOutput,
  ResearchPlanOutput,
  UserFeedbackOutput,
} from "@/lib/agents/types";
import type { ConnectorResult, SelectableResearchSource } from "@/lib/research/types";

const SYSTEM_PROMPT = `You are the Report Generation Agent for AI VentureLab.
Synthesize the upstream agent outputs into a crisp, honest final research report.
STRICT ACCURACY RULES:
- Separate "facts" (directly supported by [SRC-x] sources) from "analysis" (interpretations).
- Cite ONLY exact sourceIds ("SRC-x") and exact urls from the provided verified sources list.
- NEVER invent citations, numbers, competitors, or reviews.
- Explicitly mention unavailable sources, empty results, and failed agents in "limitations".
Return ONLY a valid JSON object matching this schema:
{
  "title": "string",
  "executiveSummary": "string",
  "facts": [{ "statement": "string", "kind": "fact", "sourceIds": ["SRC-1"], "urls": ["https://..."] }],
  "analysis": [{ "statement": "string", "kind": "analysis", "sourceIds": ["SRC-1"], "urls": ["https://..."] }],
  "limitations": ["string"]
}`;

export async function runReportGenerationAgent(
  brief: ProjectBrief,
  registry: EvidenceRegistry,
  llm: LlmClient,
  context: {
    plan: ResearchPlanOutput | null;
    connectorResults: Record<string, ConnectorResult>;
    existence: AgentExecutionRecord<ProjectExistenceOutput>;
    competitors: AgentExecutionRecord<CompetitorAnalysisOutput>;
    feedback: AgentExecutionRecord<UserFeedbackOutput>;
    innovation: AgentExecutionRecord<InnovationOutput>;
  },
  options: { instruction?: string; timeoutMs?: number } = {}
): Promise<AgentRunResult<FinalReportOutput>> {
  const unavailableSources: FinalReportOutput["unavailableSources"] = [];
  for (const [key, res] of Object.entries(context.connectorResults)) {
    if (res.status !== "ok") {
      unavailableSources.push({
        source: key as SelectableResearchSource,
        status: res.status,
        reason: res.error?.message ?? `Source status: ${res.status}`,
      });
    } else if (res.items.length === 0) {
      unavailableSources.push({
        source: key as SelectableResearchSource,
        status: "ok",
        reason: "Connector succeeded but returned 0 matching results.",
      });
    }
  }

  const collectedLimitations = new Set<string>();
  for (const item of unavailableSources) {
    collectedLimitations.add(`${item.source}: ${item.reason}`);
  }
  for (const rec of [
    context.existence,
    context.competitors,
    context.feedback,
    context.innovation,
  ]) {
    if (rec.status === "failed" && rec.error) {
      collectedLimitations.add(`${rec.agentName} failed: ${rec.error.message}`);
    }
    if (rec.output && "limitations" in rec.output) {
      for (const lim of rec.output.limitations) {
        collectedLimitations.add(lim);
      }
    }
  }

  const sourceList = registry.items
    .slice(0, 30)
    .map((s) => `[${s.id}] (${s.sourceType}) ${s.title} — ${s.url}`)
    .join("\n");

  const userPrompt = [
    formatBriefForPrompt(brief),
    options.instruction ? `\nCoordinator Guidance: ${options.instruction}` : "",
    "\nVERIFIED CITATIONS:",
    sourceList || "NONE",
    "\nPROJECT EXISTENCE OUTPUT:",
    context.existence.output
      ? JSON.stringify(context.existence.output).slice(0, 2500)
      : `Unavailable (${context.existence.status})`,
    "\nCOMPETITOR ANALYSIS OUTPUT:",
    context.competitors.output
      ? JSON.stringify(context.competitors.output).slice(0, 2500)
      : `Unavailable (${context.competitors.status})`,
    "\nUSER FEEDBACK OUTPUT:",
    context.feedback.output
      ? JSON.stringify(context.feedback.output).slice(0, 2000)
      : `Unavailable (${context.feedback.status})`,
    "\nINNOVATION OUTPUT:",
    context.innovation.output
      ? JSON.stringify(context.innovation.output).slice(0, 2000)
      : `Unavailable (${context.innovation.status})`,
    "\nKNOWN LIMITATIONS:",
    Array.from(collectedLimitations).join("\n") || "None reported.",
  ]
    .filter(Boolean)
    .join("\n");

  const result = await llm.generateJson({
    systemPrompt: SYSTEM_PROMPT,
    userPrompt,
    temperature: 0.2,
    maxOutputTokens: 3000,
    timeoutMs: options.timeoutMs,
  });

  if (!result.ok) {
    return { ok: false, error: result.error, attempts: result.attempts };
  }

  const warnings: string[] = [];
  const data = result.data;

  const factsResult = sanitizeClaims(data.facts, "fact", registry);
  const analysisResult = sanitizeClaims(data.analysis, "analysis", registry);
  const droppedUnverifiedUrls =
    factsResult.droppedUrls + analysisResult.droppedUrls;

  for (const lim of asStringArray(data.limitations, 10, 300)) {
    collectedLimitations.add(lim);
  }
  if (droppedUnverifiedUrls > 0) {
    const msg = `Report Generation Agent dropped ${droppedUnverifiedUrls} unverified citation URL(s).`;
    warnings.push(msg);
    collectedLimitations.add(msg);
  }

  const allClaims = [...factsResult.claims, ...analysisResult.claims];
  const unsupportedClaimsCount = allClaims.filter(
    (claim) => claim.evidenceStatus === "unsupported"
  ).length;

  const verifiedCitations = toVerifiedCitations(registry);

  return {
    ok: true,
    attempts: result.attempts,
    warnings,
    output: {
      title:
        asString(data.title, 200) ??
        `${brief.projectName} — Research Report`,
      executiveSummary:
        asString(data.executiveSummary, 1200) ??
        "Synthesized available research findings and limitations.",
      facts: factsResult.claims,
      analysis: analysisResult.claims,
      recommendations: context.innovation.output?.recommendations ?? [],
      similarProjects: context.existence.output?.similarProjects ?? [],
      competitors: context.competitors.output?.competitors ?? [],
      userPainPoints: context.feedback.output?.painPoints ?? [],
      sources: verifiedCitations,
      unavailableSources,
      limitations: Array.from(collectedLimitations),
      verification: {
        totalEvidenceSources: registry.items.length,
        verifiedCitationsCount: verifiedCitations.length,
        droppedUnverifiedUrls,
        unsupportedClaimsCount,
      },
    },
  };
}
