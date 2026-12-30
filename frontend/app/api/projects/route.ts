import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";

import { requireSessionUser } from "@/lib/auth/session";
import { createProject, listProjects } from "@/lib/projects/repository";
import { validateProjectPayload } from "@/lib/projects/validate-project-payload";
import { mapProjectRecordToDashboardProject } from "@/lib/projects/map-project";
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

export async function GET() {
  try {
    await requireSessionUser();
    const projects = await listProjects(100);
    return NextResponse.json({ projects });
  } catch (error) {
    const classified = classifyProjectError(error);
    return jsonError(classified.status, {
      error: classified.message,
      code: classified.code,
      details: classified.details,
    });
  }
}

export async function POST(request: Request) {
  try {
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

    const validation = validateProjectPayload(body);

    if (!validation.success) {
      return jsonError(400, {
        error: "Validation failed.",
        code: "VALIDATION_ERROR",
        errors: validation.errors,
      });
    }

    const project = await createProject(validation.data);

    revalidatePath("/dashboard");
    revalidatePath("/dashboard/projects");

    return NextResponse.json(
      {
        project: mapProjectRecordToDashboardProject(project),
      },
      { status: 201 }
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
