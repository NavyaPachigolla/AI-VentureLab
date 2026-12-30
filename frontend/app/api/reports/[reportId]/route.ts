import { NextResponse } from "next/server";

import { requireSessionUser } from "@/lib/auth/session";
import { isValidProjectId } from "@/lib/projects/validate-project-payload";
import {
  getReportViewById,
  isResearchSchemaMissingError,
} from "@/lib/research-runs/repository";
import { classifyProjectError } from "@/lib/supabase/errors";

export const dynamic = "force-dynamic";

type RouteContext = {
  params: Promise<{ reportId: string }>;
};

export async function GET(_request: Request, context: RouteContext) {
  try {
    await requireSessionUser();

    const { reportId } = await context.params;
    if (!isValidProjectId(reportId)) {
      return NextResponse.json(
        { error: "Invalid report ID format.", code: "VALIDATION_ERROR" },
        { status: 400 }
      );
    }

    const view = await getReportViewById(reportId);
    if (!view) {
      return NextResponse.json(
        { error: "Report not found.", code: "NOT_FOUND" },
        { status: 404 }
      );
    }

    return NextResponse.json(view);
  } catch (error) {
    if (isResearchSchemaMissingError(error)) {
      return NextResponse.json(
        {
          error: "Reports table is not available yet.",
          code: "RESEARCH_SCHEMA_MISSING",
          details:
            "Apply the Phase 8 migration in Supabase to access persisted reports.",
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
