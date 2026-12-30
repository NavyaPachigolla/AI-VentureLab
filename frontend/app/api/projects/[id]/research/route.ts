import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";

import { projectRecordToBrief } from "@/lib/agents/brief";
import { createLlmClient } from "@/lib/agents/llm/provider";
import { runMultiAgentResearch } from "@/lib/agents/orchestrator";
import { requireSessionUser } from "@/lib/auth/session";
import { getProjectById } from "@/lib/projects/repository";
import { isValidProjectId } from "@/lib/projects/validate-project-payload";
import {
  hasActiveResearchRun,
  isResearchSchemaMissingError,
  listResearchRunsByProject,
} from "@/lib/research-runs/repository";
import { SupabaseResearchPersistence } from "@/lib/research-runs/supabase-persistence";
import {
  DEFAULT_RESULT_LIMIT,
  MAX_RESULT_LIMIT,
} from "@/lib/research/http";
import {
  SELECTABLE_RESEARCH_SOURCES,
  type SelectableResearchSource,
} from "@/lib/research/types";
import { classifyProjectError } from "@/lib/supabase/errors";
import { createServerSupabaseClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

type RouteContext = {
  params: Promise<{ id: string }>;
};

function jsonError(
  status: number,
  payload: {
    error: string;
    code: string;
    details?: string;
    errors?: Record<string, string>;
  }
) {
  return NextResponse.json(payload, { status });
}

function validateOrchestrationOptions(body: unknown):
  | {
      success: true;
      data: {
        sourcesOverride?: SelectableResearchSource[];
        limitPerSource: number;
      };
    }
  | { success: false; errors: Record<string, string> } {
  if (body === undefined || body === null) {
    return { success: true, data: { limitPerSource: DEFAULT_RESULT_LIMIT } };
  }

  if (typeof body !== "object" || Array.isArray(body)) {
    return {
      success: false,
      errors: { form: "Request body must be a JSON object." },
    };
  }

  const payload = body as Record<string, unknown>;
  const errors: Record<string, string> = {};

  let sourcesOverride: SelectableResearchSource[] | undefined;
  if (payload.sources !== undefined) {
    if (
      !Array.isArray(payload.sources) ||
      payload.sources.length === 0 ||
      payload.sources.some(
        (source) =>
          typeof source !== "string" ||
          !SELECTABLE_RESEARCH_SOURCES.includes(
            source as SelectableResearchSource
          )
      )
    ) {
      errors.sources =
        "sources must be a non-empty array of supported research source names.";
    } else {
      sourcesOverride = Array.from(
        new Set(payload.sources as SelectableResearchSource[])
      );
    }
  }

  let limitPerSource = DEFAULT_RESULT_LIMIT;
  if (payload.limitPerSource !== undefined) {
    if (
      typeof payload.limitPerSource !== "number" ||
      !Number.isInteger(payload.limitPerSource) ||
      payload.limitPerSource < 1 ||
      payload.limitPerSource > MAX_RESULT_LIMIT
    ) {
      errors.limitPerSource = `limitPerSource must be an integer between 1 and ${MAX_RESULT_LIMIT}.`;
    } else {
      limitPerSource = payload.limitPerSource;
    }
  }

  if (Object.keys(errors).length > 0) {
    return { success: false, errors };
  }

  return {
    success: true,
    data: { sourcesOverride, limitPerSource },
  };
}

export async function GET(_request: Request, context: RouteContext) {
  try {
    await requireSessionUser();

    const { id } = await context.params;
    if (!isValidProjectId(id)) {
      return jsonError(400, {
        error: "Invalid project ID format.",
        code: "VALIDATION_ERROR",
      });
    }

    const project = await getProjectById(id);
    if (!project) {
      return jsonError(404, {
        error: "Project not found.",
        code: "NOT_FOUND",
      });
    }

    const runs = await listResearchRunsByProject(id, 25);
    const activeRun =
      runs.find((r) => r.status === "queued" || r.status === "running") ?? null;
    const latestRun = runs[0] ?? null;

    return NextResponse.json({
      projectId: project.id,
      activeRun,
      latestRun,
      runs,
      schemaReady: true,
    });
  } catch (error) {
    if (isResearchSchemaMissingError(error)) {
      return jsonError(503, {
        error: "Research tables are not available yet.",
        code: "RESEARCH_SCHEMA_MISSING",
        details:
          "Apply the Phase 8 migration (20261229210000_create_research_tables.sql) in Supabase to enable persistence and history.",
      });
    }

    const classified = classifyProjectError(error);
    return jsonError(classified.status, {
      error: classified.message,
      code: classified.code,
      details: classified.details,
    });
  }
}

export async function POST(request: Request, context: RouteContext) {
  try {
    const user = await requireSessionUser();

    const { id } = await context.params;
    if (!isValidProjectId(id)) {
      return jsonError(400, {
        error: "Invalid project ID format.",
        code: "VALIDATION_ERROR",
      });
    }

    let rawBody: unknown = undefined;
    const rawText = await request.text();
    if (rawText.trim().length > 0) {
      try {
        rawBody = JSON.parse(rawText);
      } catch {
        return jsonError(400, {
          error: "Request body must be valid JSON.",
          code: "VALIDATION_ERROR",
        });
      }
    }

    const validation = validateOrchestrationOptions(rawBody);
    if (!validation.success) {
      return jsonError(400, {
        error: "Validation failed.",
        code: "VALIDATION_ERROR",
        errors: validation.errors,
      });
    }

    const project = await getProjectById(id);
    if (!project) {
      return jsonError(404, {
        error: "Project not found.",
        code: "NOT_FOUND",
      });
    }

    // Check duplicate active run if research_runs table is already migrated.
    let persistenceSchemaUnavailable = false;
    try {
      const alreadyRunning = await hasActiveResearchRun(id);
      if (alreadyRunning) {
        return jsonError(409, {
          error: "A research run is already in progress for this project.",
          code: "RESEARCH_ALREADY_RUNNING",
        });
      }
    } catch (error) {
      if (isResearchSchemaMissingError(error)) {
        persistenceSchemaUnavailable = true;
      } else {
        throw error;
      }
    }

    const llmClient = createLlmClient();
    if (!llmClient.isConfigured()) {
      return jsonError(503, {
        error: `LLM provider "${llmClient.provider}" is not configured.`,
        code: "LLM_CONFIG_ERROR",
        details:
          "Set GEMINI_API_KEY (recommended free tier) or LLM_PROVIDER=openai_compatible with LLM_API_KEY on the server.",
      });
    }

    const supabase = await createServerSupabaseClient();
    const persistence = new SupabaseResearchPersistence({
      supabase,
      userId: user.id,
    });

    const result = await runMultiAgentResearch(projectRecordToBrief(project), {
      llmClient,
      persistence,
      sourcesOverride: validation.data.sourcesOverride,
      limitPerSource: validation.data.limitPerSource,
    });

    const fullyPersisted =
      Boolean(result.runId) &&
      !persistenceSchemaUnavailable &&
      persistence.errors.length === 0;

    let reportId: string | null = null;
    if (fullyPersisted && result.runId) {
      const { data: rep } = await supabase
        .from("reports")
        .select("id")
        .eq("research_run_id", result.runId)
        .maybeSingle();
      reportId = (rep as { id: string } | null)?.id ?? null;

      revalidatePath("/dashboard");
      revalidatePath(`/dashboard/projects/${id}`);
      revalidatePath("/dashboard/reports");
      if (reportId) {
        revalidatePath(`/dashboard/reports/${reportId}`);
      }
    }

    const persistenceNote = fullyPersisted
      ? "Research run, agent outputs, sources, and report were persisted to Supabase."
      : persistenceSchemaUnavailable
        ? "Research completed without database persistence because the Phase 8 tables are not migrated in Supabase yet."
        : `Research completed, but persistence encountered errors: ${persistence.errors.join("; ")}`;

    const httpStatus = result.status === "failed" ? 502 : 200;
    return NextResponse.json(
      {
        ...result,
        reportId,
        persisted: fullyPersisted,
        persistenceNote,
        persistenceErrors: persistence.errors,
      },
      { status: httpStatus }
    );
  } catch (error) {
    const classified = classifyProjectError(error);
    return jsonError(classified.status, {
      error: classified.message,
      code: classified.code,
      details: classified.details,
    });
  }
}
