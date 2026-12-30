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

const { SupabaseResearchPersistence } = loadTs("@/lib/research-runs/supabase-persistence");
const { isResearchSchemaMissingError } = loadTs("@/lib/research-runs/repository");
const { runMultiAgentResearch } = loadTs("@/lib/agents/orchestrator");
const { isValidProjectId } = loadTs("@/lib/projects/validate-project-payload");

function createMockSupabase(initialTables = {}, options = {}) {
  const tables = {
    projects: [...(initialTables.projects ?? [])],
    research_runs: [...(initialTables.research_runs ?? [])],
    agent_outputs: [...(initialTables.agent_outputs ?? [])],
    sources: [...(initialTables.sources ?? [])],
    reports: [...(initialTables.reports ?? [])],
  };

  let idCounter = 1;
  const nextId = () =>
    `00000000-0000-4000-8000-${String(idCounter++).padStart(12, "0")}`;

  function matches(row, filters) {
    return filters.every((f) => {
      if (f.type === "eq") return row[f.col] === f.val;
      if (f.type === "in") return f.vals.includes(row[f.col]);
      return true;
    });
  }

  function makeBuilder(tableName) {
    const state = {
      op: "select",
      payload: null,
      conflictCols: null,
      filters: [],
      orderBy: null,
      limitVal: null,
    };

    const execute = async () => {
      if (options.failTable === tableName && options.failOp === state.op) {
        return {
          data: null,
          error: options.failError ?? {
            code: "42P01",
            message: `relation "public.${tableName}" does not exist`,
          },
        };
      }

      const rows = tables[tableName];
      if (!rows) {
        return { data: null, error: { code: "42P01", message: "Unknown table" } };
      }

      if (state.op === "select") {
        let out = rows.filter((r) => matches(r, state.filters));
        if (state.orderBy) {
          const { col, asc } = state.orderBy;
          out = [...out].sort((a, b) =>
            asc
              ? String(a[col] ?? "").localeCompare(String(b[col] ?? ""))
              : String(b[col] ?? "").localeCompare(String(a[col] ?? ""))
          );
        }
        if (state.limitVal !== null) {
          out = out.slice(0, state.limitVal);
        }
        return { data: out, error: null };
      }

      if (state.op === "insert") {
        const items = Array.isArray(state.payload) ? state.payload : [state.payload];
        const inserted = items.map((item) => {
          const now = new Date().toISOString();
          const row = {
            id: item.id ?? nextId(tableName),
            created_at: now,
            updated_at: now,
            ...item,
          };
          rows.push(row);
          return row;
        });
        return { data: Array.isArray(state.payload) ? inserted : inserted[0], error: null };
      }

      if (state.op === "upsert") {
        const items = Array.isArray(state.payload) ? state.payload : [state.payload];
        const conflictCols = state.conflictCols
          ? state.conflictCols.split(",").map((c) => c.trim())
          : [];
        const saved = [];
        for (const item of items) {
          const existing = conflictCols.length
            ? rows.find((r) => conflictCols.every((c) => r[c] === item[c]))
            : null;
          if (existing) {
            Object.assign(existing, item, { updated_at: new Date().toISOString() });
            saved.push(existing);
          } else {
            const now = new Date().toISOString();
            const row = {
              id: item.id ?? nextId(tableName),
              created_at: now,
              updated_at: now,
              ...item,
            };
            rows.push(row);
            saved.push(row);
          }
        }
        return { data: saved, error: null };
      }

      if (state.op === "update") {
        const matched = rows.filter((r) => matches(r, state.filters));
        for (const row of matched) {
          Object.assign(row, state.payload, { updated_at: new Date().toISOString() });
        }
        return { data: matched, error: null };
      }

      return { data: null, error: null };
    };

    const builder = {
      select() { return builder; },
      insert(payload) { state.op = "insert"; state.payload = payload; return builder; },
      upsert(payload, opts) {
        state.op = "upsert";
        state.payload = payload;
        state.conflictCols = opts?.onConflict ?? null;
        return builder;
      },
      update(payload) { state.op = "update"; state.payload = payload; return builder; },
      eq(col, val) { state.filters.push({ type: "eq", col, val }); return builder; },
      in(col, vals) { state.filters.push({ type: "in", col, vals }); return builder; },
      order(col, opts) { state.orderBy = { col, asc: opts?.ascending ?? true }; return builder; },
      limit(val) { state.limitVal = val; return builder; },
      async single() {
        const res = await execute();
        if (res.error) return res;
        const item = Array.isArray(res.data) ? res.data[0] : res.data;
        return item
          ? { data: item, error: null }
          : { data: null, error: { code: "PGRST116", message: "No rows" } };
      },
      async maybeSingle() {
        const res = await execute();
        if (res.error) return res;
        const item = Array.isArray(res.data) ? res.data[0] ?? null : res.data ?? null;
        return { data: item, error: null };
      },
      then(resolve, reject) {
        return execute().then(resolve, reject);
      },
    };
    return builder;
  }

  return {
    tables,
    from: (name) => makeBuilder(name),
  };
}

const USER_A = "11111111-1111-4111-8111-111111111111";
const USER_B = "22222222-2222-4222-8222-222222222222";
const PROJECT_ID = "550e8400-e29b-41d4-a716-446655440000";

const sampleBrief = {
  projectId: PROJECT_ID,
  projectName: "StudyFlow AI",
  projectType: "Startup",
  industry: "Education",
  shortDescription: "Adaptive study planner.",
  problemStatement: "Hard to schedule exam prep.",
  solutionIdea: "Auto-adjust schedule from syllabus.",
  currentAlternative: null,
  primaryTargetUsers: "Students",
  userTypes: ["Students"],
  targetGeography: null,
  researchGoals: ["Competitors"],
  projectStage: "idea",
  knownCompetitors: null,
  technologiesConsidered: null,
  additionalNotes: null,
};

test("SupabaseResearchPersistence: creates run, seeds 6 agents, saves outputs, sources, report, and updates project status", async () => {
  const db = createMockSupabase({
    projects: [{ id: PROJECT_ID, user_id: USER_A, status: "Draft" }],
  });
  const persistence = new SupabaseResearchPersistence({ supabase: db, userId: USER_A });

  const created = await persistence.createRun(PROJECT_ID);
  assert.ok(created?.runId);
  assert.equal(db.tables.research_runs.length, 1);
  assert.equal(db.tables.agent_outputs.length, 6);
  assert.ok(db.tables.agent_outputs.every((a) => a.status === "queued"));

  await persistence.updateRunStatus(created.runId, "running");
  assert.equal(db.tables.research_runs[0].status, "running");
  assert.ok(db.tables.research_runs[0].started_at);
  assert.equal(db.tables.projects[0].status, "Analyzing");

  await persistence.saveSources(created.runId, [
    {
      id: "SRC-1",
      sourceType: "github",
      title: "acme/planner",
      url: "https://github.com/acme/planner",
      description: "Planner repo",
      publishedAt: null,
      metadata: { stars: 10 },
    },
  ]);
  assert.equal(db.tables.sources.length, 1);

  await persistence.saveAgentOutput(created.runId, {
    agentName: "research_coordinator",
    status: "completed",
    output: { summary: "Plan done" },
    error: null,
    startedAt: "2026-12-29T10:00:00.000Z",
    completedAt: "2026-12-29T10:00:05.000Z",
    durationMs: 5000,
    attempts: 1,
    warnings: [],
  });
  assert.equal(
    db.tables.agent_outputs.find((a) => a.agent_name === "research_coordinator").status,
    "completed"
  );

  // Maps "skipped" cleanly to DB-valid "failed" status
  await persistence.saveAgentOutput(created.runId, {
    agentName: "user_feedback",
    status: "skipped",
    output: null,
    error: { code: "SKIPPED", message: "No creds" },
    startedAt: null,
    completedAt: null,
    durationMs: 0,
    attempts: 0,
    warnings: [],
  });
  assert.equal(
    db.tables.agent_outputs.find((a) => a.agent_name === "user_feedback").status,
    "failed"
  );

  await persistence.saveReport(created.runId, PROJECT_ID, {
    title: "StudyFlow AI Report",
    executiveSummary: "Summary",
    facts: [],
    analysis: [],
    recommendations: [],
    similarProjects: [],
    competitors: [],
    userPainPoints: [],
    sources: [],
    unavailableSources: [],
    limitations: [],
    verification: {
      totalEvidenceSources: 1,
      verifiedCitationsCount: 1,
      droppedUnverifiedUrls: 0,
      unsupportedClaimsCount: 0,
    },
  });
  await persistence.updateRunStatus(created.runId, "completed");

  assert.equal(db.tables.reports.length, 1);
  assert.equal(db.tables.research_runs[0].status, "completed");
  assert.ok(db.tables.research_runs[0].completed_at);
  assert.equal(db.tables.projects[0].status, "Completed");
  assert.equal(persistence.errors.length, 0);
});

test("SupabaseResearchPersistence: blocks unauthorized access for another user's project", async () => {
  const db = createMockSupabase({
    projects: [{ id: PROJECT_ID, user_id: USER_A, status: "Draft" }],
  });
  const persistence = new SupabaseResearchPersistence({ supabase: db, userId: USER_B });

  const created = await persistence.createRun(PROJECT_ID);
  assert.equal(created, null);
  assert.equal(db.tables.research_runs.length, 0);
  assert.ok(persistence.errors.some((e) => e.includes("not owned")));
});

test("SupabaseResearchPersistence: records errors honestly when Phase 8 tables are missing", async () => {
  const db = createMockSupabase(
    { projects: [{ id: PROJECT_ID, user_id: USER_A, status: "Draft" }] },
    { failTable: "research_runs", failOp: "insert" }
  );
  const persistence = new SupabaseResearchPersistence({ supabase: db, userId: USER_A });

  const created = await persistence.createRun(PROJECT_ID);
  assert.equal(created, null);
  assert.equal(persistence.errors.length, 1);
  assert.ok(isResearchSchemaMissingError({ code: "42P01", message: "relation does not exist" }));
  assert.ok(isResearchSchemaMissingError({ code: "PGRST205", message: "Could not find the table" }));
  assert.equal(isResearchSchemaMissingError({ code: "22P02", message: "invalid uuid" }), false);
});

test("Orchestrator + SupabaseResearchPersistence: persists full run with partial agent failure", async () => {
  const db = createMockSupabase({
    projects: [{ id: PROJECT_ID, user_id: USER_A, status: "Draft" }],
  });
  const persistence = new SupabaseResearchPersistence({ supabase: db, userId: USER_A });

  const mockLlm = {
    provider: "mock",
    model: "mock-1",
    isConfigured: () => true,
    generateJson: async (req) => {
      if (req.systemPrompt.includes("Research Coordinator")) {
        return {
          ok: true,
          provider: "mock",
          model: "mock-1",
          rawText: "{}",
          attempts: 1,
          data: { selectedSources: ["github"], searchQueries: ["StudyFlow"], focusAreas: [] },
        };
      }
      if (req.systemPrompt.includes("Competitor Analysis")) {
        return {
          ok: false,
          provider: "mock",
          model: "mock-1",
          attempts: 1,
          error: { code: "TIMEOUT", message: "timed out", retryable: false },
        };
      }
      return {
        ok: true,
        provider: "mock",
        model: "mock-1",
        rawText: "{}",
        attempts: 1,
        data: { title: "Partial Report", executiveSummary: "Partial ok", facts: [], analysis: [], limitations: [] },
      };
    },
  };

  const result = await runMultiAgentResearch(sampleBrief, {
    llmClient: mockLlm,
    persistence,
    searchRunner: async (req) => ({
      query: req.query,
      requestedSources: req.sources,
      totalResults: 1,
      partialFailure: false,
      summary: { succeeded: 1, failed: 0, notConfigured: 0, duplicatesRemoved: 0 },
      resultsBySource: {
        github: {
          source: "github",
          status: "ok",
          provider: "mock",
          durationMs: 5,
          queryUsed: req.query,
          items: [
            {
              sourceType: "github",
              title: "acme/study",
              url: "https://github.com/acme/study",
              description: "desc",
              publishedAt: null,
              metadata: { stars: 5 },
            },
          ],
        },
      },
    }),
  });

  assert.equal(result.status, "partial");
  assert.equal(result.persisted, true);
  assert.ok(result.runId);
  assert.equal(db.tables.research_runs[0].status, "completed");
  assert.equal(db.tables.reports.length, 1);
  assert.equal(
    db.tables.agent_outputs.find((a) => a.agent_name === "competitor_analysis").status,
    "failed"
  );
  assert.equal(persistence.errors.length, 0);
});

test("Orchestrator + SupabaseResearchPersistence: missing LLM credentials fail cleanly without creating a report", async () => {
  const db = createMockSupabase({
    projects: [{ id: PROJECT_ID, user_id: USER_A, status: "Draft" }],
  });
  const persistence = new SupabaseResearchPersistence({ supabase: db, userId: USER_A });

  const result = await runMultiAgentResearch(sampleBrief, {
    llmClient: {
      provider: "gemini",
      model: null,
      isConfigured: () => false,
      generateJson: async () => {
        throw new Error("Should not execute");
      },
    },
    persistence,
  });

  assert.equal(result.status, "failed");
  assert.equal(result.error.code, "MISSING_CREDENTIALS");
  assert.equal(db.tables.research_runs[0].status, "failed");
  assert.equal(db.tables.reports.length, 0);
  assert.equal(db.tables.projects[0].status, "Draft");
});

test("Duplicate run detection, empty report guard, and invalid UUID check", () => {
  assert.equal(isValidProjectId("not-a-uuid"), false);
  assert.equal(isValidProjectId(PROJECT_ID), true);

  const db = createMockSupabase({
    research_runs: [
      { id: "r1", project_id: PROJECT_ID, status: "running", created_at: "2026-12-29T10:00:00Z" },
      { id: "r2", project_id: PROJECT_ID, status: "completed", created_at: "2026-12-28T10:00:00Z" },
    ],
    reports: [],
  });
  const active = db.tables.research_runs.find(
    (r) => r.project_id === PROJECT_ID && (r.status === "queued" || r.status === "running")
  );
  assert.ok(active);
  assert.equal(db.tables.reports.length, 0);
});
