import { NextResponse } from "next/server";

import { requireSessionUser } from "@/lib/auth/session";
import { runResearchSearch } from "@/lib/research/orchestrator";
import { validateSearchRequest } from "@/lib/research/validate-search-request";
import { classifyProjectError } from "@/lib/supabase/errors";

export const dynamic = "force-dynamic";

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

export async function POST(request: Request) {
  try {
    // Require authenticated server-side session before parsing or calling external APIs.
    await requireSessionUser();

    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return jsonError(400, {
        error: "Request body must be valid JSON.",
        code: "VALIDATION_ERROR",
      });
    }

    const validation = validateSearchRequest(body);
    if (!validation.success) {
      return jsonError(400, {
        error: "Validation failed.",
        code: "VALIDATION_ERROR",
        errors: validation.errors,
      });
    }

    // Intentionally does NOT write to Supabase in Phase 9 (persistence connects in Phase 10+).
    const results = await runResearchSearch(validation.data);

    return NextResponse.json(results, { status: 200 });
  } catch (error) {
    const classified = classifyProjectError(error);
    return jsonError(classified.status, {
      error: classified.message,
      code: classified.code,
      details: classified.details,
    });
  }
}
