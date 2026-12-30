import { NextResponse } from "next/server";

import { requireSessionUser } from "@/lib/auth/session";
import { getProjectById } from "@/lib/projects/repository";
import { isValidProjectId } from "@/lib/projects/validate-project-payload";
import {
  getResearchRunById,
  isResearchSchemaMissingError,
} from "@/lib/research-runs/repository";
import { classifyProjectError } from "@/lib/supabase/errors";

export const dynamic = "force-dynamic";

type RouteContext = {
  params: Promise<{ id: string; runId: string }>;
};

export async function GET(_request: Request, context: RouteContext) {
  try {
    await requireSessionUser();

    const { id, runId } = await context.params;
    if (!isValidProjectId(id) || !isValidProjectId(runId)) {
      return NextResponse.json(
        {
          error: "Invalid project ID or research run ID format.",
          code: "VALIDATION_ERROR",
        },
        { status: 400 }
      );
    }

    const project = await getProjectById(id);
    if (!project) {
      return NextResponse.json(
        { error: "Project not found.", code: "NOT_FOUND" },
        { status: 404 }
      );
    }

    const details = await getResearchRunById(id, runId);
    if (!details) {
      return NextResponse.json(
        { error: "Research run not found.", code: "NOT_FOUND" },
        { status: 404 }
      );
    }

    return NextResponse.json(details);
  } catch (error) {
    if (isResearchSchemaMissingError(error)) {
      return NextResponse.json(
        {
          error: "Research tables are not available yet.",
          code: "RESEARCH_SCHEMA_MISSING",
          details:
            "Apply the Phase 8 migration in Supabase to access research run history.",
        },
        { status: 503 }
      );
    }

    const classified = classifyProjectError(error);
    return NextResponse.json(
      {
        error: classified.message,
        code: classified.code,
        details: classified.details,
      },
      { status: classified.status }
    );
  }
}
