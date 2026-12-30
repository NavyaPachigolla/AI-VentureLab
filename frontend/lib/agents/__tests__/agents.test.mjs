import assert from "node:assert/strict";
import fs from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const frontendDir = path.resolve(__dirname, "../../..");
const nodeRequire = createRequire(path.join(frontendDir, "package.json"));
const ts = nodeRequire("typescript");

const moduleCache = new Map();

function loadTs(specifier) {
  const basePath = specifier.startsWith("@/")
    ? path.join(frontendDir, specifier.slice(2))
    : path.resolve(specifier);

  const resolved = fs.existsSync(`${basePath}.ts`)
    ? `${basePath}.ts`
    : fs.existsSync(basePath)
      ? basePath
      : `${basePath}.tsx`;

  if (moduleCache.has(resolved)) {
    return moduleCache.get(resolved).exports;
  }

  const source = fs.readFileSync(resolved, "utf8");
  const transpiled = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2020,
      esModuleInterop: true,
    },
    fileName: resolved,
  }).outputText;

  const mod = { exports: {} };
  moduleCache.set(resolved, mod);

  const localRequire = (id) => {
    if (id.startsWith("@/")) return loadTs(id);
    if (id.startsWith(".")) return loadTs(path.resolve(path.dirname(resolved), id));
    return nodeRequire(id);
  };

  const fn = new Function(
    "exports",
    "require",
    "module",
    "__filename",
    "__dirname",
    transpiled
  );
  fn(mod.exports, localRequire, mod, resolved, path.dirname(resolved));
  return mod.exports;
}

const { createLlmClient } = loadTs("@/lib/agents/llm/provider");
const { buildEvidenceRegistry } = loadTs("@/lib/agents/evidence");
const { runResearchCoordinatorAgent } = loadTs("@/lib/agents/agents/research-coordinator");
const { runProjectExistenceAgent } = loadTs("@/lib/agents/agents/project-existence");
const { runCompetitorAnalysisAgent } = loadTs("@/lib/agents/agents/competitor-analysis");
const { runUserFeedbackAgent } = loadTs("@/lib/agents/agents/user-feedback");
const { runInnovationAgent } = loadTs("@/lib/agents/agents/innovation");
const { runReportGenerationAgent } = loadTs("@/lib/agents/agents/report-generation");
const { runMultiAgentResearch } = loadTs("@/lib/agents/orchestrator");

const sampleBrief = {
  projectId: "550e8400-e29b-41d4-a716-446655440000",
  projectName: "StudyFlow AI",
  projectType: "Startup",
  industry: "Education",
  shortDescription: "Adaptive AI study planner for university students.",
  problemStatement: "Students struggle to break exam syllabi into daily schedules.",
  solutionIdea: "Auto-generate adaptive schedules from syllabus PDFs and deadlines.",
  currentAlternative: "Manual spreadsheets and calendar apps",
  primaryTargetUsers: "College students",
  userTypes: ["Students"],
  targetGeography: "Global",
  researchGoals: ["Existing Solutions", "Competitors", "User Pain Points"],
  projectStage: "idea",
  knownCompetitors: "Notion Calendar",
  technologiesConsidered: "Next.js, Supabase",
  additionalNotes: null,
};

const sampleSources = [
  {
    sourceType: "github",
    title: "acme/study-scheduler",
    url: "https://github.com/acme/study-scheduler",
    description: "Open-source study scheduling tool for students.",
    publishedAt: "2026-09-01T00:00:00.000Z",
    metadata: { stars: 350, primaryLanguage: "TypeScript" },
  },
  {
    sourceType: "research_paper",
    title: "Adaptive Scheduling for Self-Regulated Learning",
    url: "https://arxiv.org/abs/2601.00001",
    description: "Empirical study of spaced-repetition scheduling.",
    publishedAt: "2026-01-10T00:00:00.000Z",
    metadata: { authors: ["A. Researcher"], categories: ["cs.AI"] },
  },
  {
    sourceType: "reddit",
    title: "Why do I always abandon study planner apps?",
    url: "https://www.reddit.com/r/college/comments/abc/study_planner/",
    description: "Manual data entry takes too long when professors change exam dates.",
    publishedAt: "2026-08-20T00:00:00.000Z",
    metadata: { subreddit: "college", score: 120 },
  },
  {
    sourceType: "product_hunt",
    title: "ExamMate",
    url: "https://www.producthunt.com/posts/exammate",
    description: "AI flashcard and calendar app for finals.",
    publishedAt: "2026-07-05T00:00:00.000Z",
    metadata: { votesCount: 280, topics: ["Education"] },
  },
];

function makeMockLlm(handler, meta = {}) {
  return {
    provider: meta.provider ?? "mock_llm",
    model: meta.model ?? "mock-model-1",
    isConfigured: () => meta.configured ?? true,
    generateJson: async (req) => {
      const res = await handler(req);
      if (res && typeof res === "object" && "ok" in res) return res;
      return {
        ok: true,
        provider: meta.provider ?? "mock_llm",
        model: meta.model ?? "mock-model-1",
        data: res,
        rawText: JSON.stringify(res),
        attempts: 1,
      };
    },
  };
}

function jsonResponse(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

test("LLM provider: reports missing credentials and unsupported providers cleanly", async () => {
  const geminiUnconfigured = createLlmClient({ env: {} });
  assert.equal(geminiUnconfigured.isConfigured(), false);
  const res = await geminiUnconfigured.generateJson({
    systemPrompt: "sys",
    userPrompt: "usr",
  });
  assert.equal(res.ok, false);
  assert.equal(res.error.code, "MISSING_CREDENTIALS");

  const compatUnconfigured = createLlmClient({
    env: { LLM_PROVIDER: "openai_compatible" },
  });
  assert.equal(compatUnconfigured.isConfigured(), false);

  const unsupported = createLlmClient({ env: { LLM_PROVIDER: "unknown_llm" } });
  const badRes = await unsupported.generateJson({ systemPrompt: "s", userPrompt: "u" });
  assert.equal(badRes.ok, false);
  assert.equal(badRes.error.code, "UNSUPPORTED_PROVIDER");
});

test("LLM provider: Gemini parses fenced JSON and retries transient 503", async () => {
  let calls = 0;
  const client = createLlmClient({
    env: { LLM_PROVIDER: "gemini", GEMINI_API_KEY: "test-gemini-key" },
    fetchImpl: async (url, init) => {
      calls += 1;
      assert.ok(url.includes("generativelanguage.googleapis.com"));
      assert.equal(init.headers["x-goog-api-key"], "test-gemini-key");
      if (calls === 1) return jsonResponse({ error: "busy" }, 503);
      return jsonResponse({
        candidates: [
          {
            content: {
              parts: [{ text: "```json\n{\"hello\":\"world\"}\n```" }],
            },
          },
        ],
      });
    },
  });

  const res = await client.generateJson({
    systemPrompt: "sys",
    userPrompt: "usr",
    maxRetries: 1,
  });
  assert.equal(res.ok, true);
  assert.equal(res.attempts, 2);
  assert.deepEqual(res.data, { hello: "world" });
});

test("LLM provider: OpenAI-compatible rejects invalid JSON and handles timeouts", async () => {
  const badClient = createLlmClient({
    env: {
      LLM_PROVIDER: "openai_compatible",
      LLM_API_KEY: "test-key",
    },
    fetchImpl: async () =>
      jsonResponse({
        choices: [{ message: { content: "sorry not json at all" } }],
      }),
  });
  const badRes = await badClient.generateJson({ systemPrompt: "s", userPrompt: "u" });
  assert.equal(badRes.ok, false);
  assert.equal(badRes.error.code, "INVALID_RESPONSE");

  const timeoutClient = createLlmClient({
    env: { LLM_PROVIDER: "gemini", GEMINI_API_KEY: "test-key" },
    defaultTimeoutMs: 25,
    fetchImpl: (_url, init) =>
      new Promise((_resolve, reject) => {
        init.signal.addEventListener("abort", () => {
          reject(new DOMException("Aborted", "TimeoutError"));
        });
      }),
  });
  const timeoutRes = await timeoutClient.generateJson({ systemPrompt: "s", userPrompt: "u" });
  assert.equal(timeoutRes.ok, false);
  assert.equal(timeoutRes.error.code, "TIMEOUT");
});

test("Research Coordinator Agent: validates sources and applies fallback on invalid output", async () => {
  const llm = makeMockLlm(() => ({
    summary: "Plan ready",
    selectedSources: ["github", "fake_source", "reddit"],
    searchQueries: ["AI study planner", "exam scheduling app", "q3", "q4", "q5_dropped"],
    focusAreas: ["Existing tools", "Pain points"],
    agentInstructions: { project_existence: "Check repos" },
  }));

  const res = await runResearchCoordinatorAgent(sampleBrief, llm);
  assert.equal(res.ok, true);
  assert.deepEqual(res.output.selectedSources, ["github", "reddit"]);
  assert.equal(res.output.searchQueries.length, 4);
  assert.equal(res.output.agentInstructions.project_existence, "Check repos");

  const fallbackLlm = makeMockLlm(() => ({
    selectedSources: ["bogus"],
    searchQueries: [],
  }));
  const fallbackRes = await runResearchCoordinatorAgent(sampleBrief, fallbackLlm);
  assert.equal(fallbackRes.ok, true);
  assert.equal(fallbackRes.warnings.length, 2);
  assert.ok(fallbackRes.output.selectedSources.includes("github"));
  assert.deepEqual(fallbackRes.output.searchQueries, ["StudyFlow AI"]);
});

test("Project Existence Agent: strips fabricated URLs and handles empty evidence honestly", async () => {
  const emptyRes = await runProjectExistenceAgent(
    sampleBrief,
    buildEvidenceRegistry([]),
    makeMockLlm(() => {
      throw new Error("Should not call LLM when no evidence exists");
    })
  );
  assert.equal(emptyRes.ok, true);
  assert.equal(emptyRes.output.noEvidenceAvailable, true);
  assert.equal(emptyRes.attempts, 0);

  const registry = buildEvidenceRegistry(sampleSources);
  const res = await runProjectExistenceAgent(
    sampleBrief,
    registry,
    makeMockLlm(() => ({
      summary: "Found related open-source project.",
      existingSolutionLevel: "moderate",
      similarProjects: [
        {
          name: "acme/study-scheduler",
          sourceId: "SRC-1",
          url: "https://github.com/acme/study-scheduler",
          sourceType: "github",
          matchLevel: "high",
          similarityReason: "Both build study schedules for students.",
          differences: ["No PDF syllabus ingestion"],
        },
        {
          name: "HallucinatedApp",
          url: "https://hallucinated.example.com/fake",
          sourceType: "google_search",
          matchLevel: "high",
          similarityReason: "Made-up product",
        },
      ],
      keyFindings: [
        {
          statement: "Open-source scheduler exists with 350 stars.",
          kind: "fact",
          sourceIds: ["SRC-1"],
          urls: [],
        },
        {
          statement: "Market has 50M users (no source).",
          kind: "fact",
          sourceIds: [],
          urls: ["https://fake-stats.example.com"],
        },
      ],
      limitations: [],
    }))
  );

  assert.equal(res.ok, true);
  assert.equal(res.output.similarProjects[0].evidenceStatus, "supported");
  assert.equal(res.output.similarProjects[1].url, null);
  assert.equal(res.output.similarProjects[1].evidenceStatus, "unsupported");
  assert.equal(res.output.keyFindings[0].evidenceStatus, "supported");
  assert.equal(res.output.keyFindings[1].evidenceStatus, "unsupported");
  assert.ok(res.warnings.some((w) => w.includes("Stripped 2 unverified")));
});

test("Competitor Analysis Agent: produces structured comparisons with evidence checks", async () => {
  const registry = buildEvidenceRegistry(sampleSources);
  const res = await runCompetitorAnalysisAgent(
    sampleBrief,
    registry,
    makeMockLlm(() => ({
      summary: "Two main alternatives found.",
      competitors: [
        {
          name: "ExamMate",
          sourceId: "SRC-4",
          url: "https://www.producthunt.com/posts/exammate",
          category: "product",
          features: ["AI flashcards", "Calendar"],
          strengths: ["Strong launch traction"],
          weaknesses: ["Not adaptive to syllabus PDFs"],
          positioningSummary: "Finals-focused study tool.",
        },
      ],
      featureComparison: [
        {
          feature: "Open source",
          notes: "acme/study-scheduler is open source.",
          supportedBySourceIds: ["SRC-1", "SRC-999"],
        },
      ],
      keyFindings: [],
      limitations: [],
    }))
  );

  assert.equal(res.ok, true);
  assert.equal(res.output.competitors[0].evidenceStatus, "supported");
  assert.deepEqual(res.output.featureComparison[0].supportedBySourceIds, ["SRC-1"]);
});

test("User Feedback Agent: separates evidence quotes from interpretation and never fabricates when empty", async () => {
  const emptyRes = await runUserFeedbackAgent(
    sampleBrief,
    buildEvidenceRegistry([sampleSources[0]]), // GitHub only, no Reddit
    makeMockLlm(() => {
      throw new Error("Should not call LLM without Reddit feedback sources");
    })
  );
  assert.equal(emptyRes.ok, true);
  assert.equal(emptyRes.output.noEvidenceAvailable, true);
  assert.equal(emptyRes.output.actualEvidenceCount, 0);

  const registry = buildEvidenceRegistry(sampleSources);
  const res = await runUserFeedbackAgent(
    sampleBrief,
    registry,
    makeMockLlm(() => ({
      summary: "Users dislike manual schedule maintenance.",
      painPoints: [
        {
          painPoint: "Manual updates break habit",
          category: "workflow_friction",
          evidenceQuote: "Manual data entry takes too long when professors change exam dates.",
          interpretation: "Automated rescheduling would lower abandonment.",
          sourceId: "SRC-3",
          url: "https://www.reddit.com/r/college/comments/abc/study_planner/",
        },
      ],
      unmetNeeds: ["One-click syllabus rescheduling"],
      limitations: ["Single Reddit post sample size."],
    }))
  );

  assert.equal(res.ok, true);
  assert.equal(res.output.actualEvidenceCount, 1);
  assert.equal(res.output.painPoints[0].evidenceStatus, "supported");
  assert.ok(res.output.painPoints[0].evidenceQuote.includes("Manual data entry"));
});

test("Innovation & Report Generation Agents: combine upstream data, verify URLs, and record limitations", async () => {
  const registry = buildEvidenceRegistry(sampleSources);
  const innovationRes = await runInnovationAgent(
    sampleBrief,
    registry,
    makeMockLlm(() => ({
      summary: "Focus on adaptive syllabus automation.",
      missingFeatures: ["Automatic exam date rescheduling"],
      opportunities: ["Syllabus PDF ingestion"],
      recommendations: [
        {
          title: "Dynamic Syllabus Sync",
          description: "Rebalance study plans when dates shift.",
          whyUseful: "Directly solves abandonment noted in Reddit feedback.",
          priority: "high",
          basedOn: ["user_feedback"],
          supportingSourceIds: ["SRC-3", "SRC-404"],
        },
        {
          title: "Study Buddy Matching",
          description: "Pair peers taking the same exam.",
          whyUseful: "Adds accountability.",
          priority: "low",
          basedOn: ["project_brief"],
          supportingSourceIds: [],
        },
      ],
      limitations: [],
    })),
    { existence: null, competitors: null, feedback: null }
  );

  assert.equal(innovationRes.ok, true);
  assert.deepEqual(innovationRes.output.recommendations[0].supportingSourceIds, ["SRC-3"]);
  assert.equal(innovationRes.output.recommendations[0].evidenceStatus, "supported");
  assert.equal(innovationRes.output.recommendations[1].evidenceStatus, "inferred");

  const reportRes = await runReportGenerationAgent(
    sampleBrief,
    registry,
    makeMockLlm(() => ({
      title: "StudyFlow AI — Research Report",
      executiveSummary: "Moderate existing solutions with clear scheduling friction.",
      facts: [
        {
          statement: "Reddit users report manual data entry friction.",
          kind: "fact",
          sourceIds: ["SRC-3"],
          urls: [],
        },
        {
          statement: "Fake claim citing nonexistent URL.",
          kind: "fact",
          sourceIds: [],
          urls: ["https://fabricated.example.com"],
        },
      ],
      analysis: [
        {
          statement: "Adaptive rescheduling differentiates from static planners.",
          kind: "analysis",
          sourceIds: ["SRC-1", "SRC-3"],
          urls: [],
        },
      ],
      limitations: [],
    })),
    {
      plan: null,
      connectorResults: {
        google_search: {
          source: "google_search",
          status: "not_configured",
          provider: "web_search",
          items: [],
          durationMs: 1,
          queryUsed: "StudyFlow AI",
          error: { code: "MISSING_CREDENTIALS", message: "Web search not configured." },
        },
      },
      existence: { agentName: "project_existence", status: "completed", output: null, error: null, startedAt: null, completedAt: null, durationMs: 0, attempts: 0, warnings: [] },
      competitors: { agentName: "competitor_analysis", status: "failed", output: null, error: { code: "TIMEOUT", message: "Timed out" }, startedAt: null, completedAt: null, durationMs: 0, attempts: 1, warnings: [] },
      feedback: { agentName: "user_feedback", status: "completed", output: null, error: null, startedAt: null, completedAt: null, durationMs: 0, attempts: 0, warnings: [] },
      innovation: { agentName: "innovation", status: "completed", output: innovationRes.output, error: null, startedAt: null, completedAt: null, durationMs: 0, attempts: 1, warnings: [] },
    }
  );

  assert.equal(reportRes.ok, true);
  assert.equal(reportRes.output.verification.totalEvidenceSources, 4);
  assert.equal(reportRes.output.verification.droppedUnverifiedUrls, 1);
  assert.equal(reportRes.output.verification.unsupportedClaimsCount, 1);
  assert.equal(reportRes.output.unavailableSources.length, 1);
  assert.ok(reportRes.output.limitations.some((l) => l.includes("competitor_analysis failed")));
});

test("Orchestrator: fails fast without LLM credentials", async () => {
  const result = await runMultiAgentResearch(sampleBrief, {
    llmClient: makeMockLlm(() => ({}), { configured: false, provider: "gemini" }),
    searchRunner: async () => {
      throw new Error("Should not call connectors when LLM is unconfigured");
    },
  });

  assert.equal(result.status, "failed");
  assert.equal(result.error.code, "MISSING_CREDENTIALS");
  assert.equal(result.agents.research_coordinator.status, "failed");
  assert.equal(result.agents.report_generation.status, "skipped");
  assert.equal(result.persisted, false);
});

test("Orchestrator: runs full workflow once, tolerates partial failures, and deduplicates across queries", async () => {
  let llmCallCount = 0;
  const mockLlm = makeMockLlm((req) => {
    llmCallCount += 1;
    if (req.systemPrompt.includes("Research Coordinator Agent")) {
      return {
        summary: "Coordinated plan",
        selectedSources: ["github", "research_paper", "reddit", "product_hunt"],
        searchQueries: ["StudyFlow AI", "adaptive study planner"],
        focusAreas: ["Competition", "Pain points"],
        agentInstructions: {},
      };
    }
    if (req.systemPrompt.includes("Project Existence Agent")) {
      return {
        summary: "Existence checked",
        existingSolutionLevel: "moderate",
        similarProjects: [],
        keyFindings: [],
        limitations: [],
      };
    }
    if (req.systemPrompt.includes("Competitor Analysis Agent")) {
      // Simulate partial agent failure!
      return {
        ok: false,
        provider: "mock_llm",
        model: "mock-model-1",
        attempts: 1,
        error: { code: "TIMEOUT", message: "Competitor agent timed out", retryable: false },
      };
    }
    if (req.systemPrompt.includes("User Feedback Agent")) {
      return {
        summary: "Feedback analyzed",
        painPoints: [],
        unmetNeeds: [],
        limitations: [],
      };
    }
    if (req.systemPrompt.includes("Innovation Agent")) {
      return {
        summary: "Innovation generated",
        missingFeatures: ["Auto rescheduling"],
        opportunities: [],
        recommendations: [],
        limitations: [],
      };
    }
    return {
      title: "StudyFlow AI Final Report",
      executiveSummary: "Partial report with explicit limitations.",
      facts: [],
      analysis: [],
      limitations: [],
    };
  });

  const searchRunner = async (req) => ({
    query: req.query,
    requestedSources: req.sources,
    totalResults: sampleSources.length,
    partialFailure: true,
    summary: { succeeded: 3, failed: 1, notConfigured: 0, duplicatesRemoved: 0 },
    resultsBySource: {
      github: { source: "github", status: "ok", provider: "mock", items: [sampleSources[0]], durationMs: 10, queryUsed: req.query },
      research_paper: { source: "research_paper", status: "ok", provider: "mock", items: [sampleSources[1]], durationMs: 10, queryUsed: req.query },
      reddit: { source: "reddit", status: "ok", provider: "mock", items: [sampleSources[2]], durationMs: 10, queryUsed: req.query },
      product_hunt: { source: "product_hunt", status: "rate_limited", provider: "mock", items: [], durationMs: 5, queryUsed: req.query, error: { code: "RATE_LIMITED", message: "429" } },
    },
  });

  const result = await runMultiAgentResearch(sampleBrief, {
    llmClient: mockLlm,
    searchRunner,
  });

  assert.equal(llmCallCount, 6); // Each agent runs exactly once!
  assert.equal(result.status, "partial");
  assert.equal(result.partialFailure, true);
  assert.equal(result.evidence.length, 3); // Deduplicated across 2 search queries!
  assert.equal(result.agents.research_coordinator.status, "completed");
  assert.equal(result.agents.project_existence.status, "completed");
  assert.equal(result.agents.competitor_analysis.status, "failed");
  assert.equal(result.agents.user_feedback.status, "completed");
  assert.equal(result.agents.innovation.status, "completed");
  assert.equal(result.agents.report_generation.status, "completed");
  assert.equal(result.report.title, "StudyFlow AI Final Report");
  assert.ok(result.report.limitations.some((l) => l.includes("competitor_analysis failed")));
  assert.ok(result.report.limitations.some((l) => l.includes("product_hunt")));
  assert.equal(result.persisted, false);
});
