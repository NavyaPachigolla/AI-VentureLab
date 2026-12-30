import { NextResponse } from "next/server";

import { requireSessionUser } from "@/lib/auth/session";
import {
  isResearchSchemaMissingError,
  listAllUserReports,
} from "@/lib/research-runs/repository";
import { classifyProjectError } from "@/lib/supabase/errors";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    await requireSessionUser();
    const reports = await listAllUserReports(50);
    return NextResponse.json({ reports });
  } catch (error) {
    if (isResearchSchemaMissingError(error)) {
      return NextResponse.json(
        {
          error: "Reports table is not available yet.",
          code: "RESEARCH_SCHEMA_MISSING",
          details:
            "Apply the Phase 8 migration in Supabase to persist and list reports.",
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
