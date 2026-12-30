import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";

import { requireSessionUser } from "@/lib/auth/session";
import {
  deleteProject,
  getProjectById,
  updateProject,
} from "@/lib/projects/repository";
import { mapProjectRecordToDashboardProject } from "@/lib/projects/map-project";
import {
  isValidProjectId,
  validateProjectPayload,
} from "@/lib/projects/validate-project-payload";
import { classifyProjectError } from "@/lib/supabase/errors";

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

function revalidateProjectPaths(id: string) {
  revalidatePath("/dashboard");
  revalidatePath("/dashboard/projects");
  revalidatePath(`/dashboard/projects/${id}`);
  revalidatePath(`/dashboard/projects/${id}/edit`);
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

    const record = await getProjectById(id);

    if (!record) {
      return jsonError(404, {
        error: "Project not found.",
        code: "NOT_FOUND",
      });
    }

    return NextResponse.json({
      project: mapProjectRecordToDashboardProject(record),
      record,
    });
  } catch (error) {
    const classified = classifyProjectError(error);
    return jsonError(classified.status, {
      error: classified.message,
      code: classified.code,
      details: classified.details,
    });
  }
}

export async function PATCH(request: Request, context: RouteContext) {
  try {
    await requireSessionUser();
    const { id } = await context.params;

    if (!isValidProjectId(id)) {
      return jsonError(400, {
        error: "Invalid project ID format.",
        code: "VALIDATION_ERROR",
      });
    }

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

    const updated = await updateProject(id, validation.data);

    if (!updated) {
      return jsonError(404, {
        error: "Project not found.",
        code: "NOT_FOUND",
      });
    }

    revalidateProjectPaths(id);

    return NextResponse.json({
      project: mapProjectRecordToDashboardProject(updated),
      record: updated,
    });
  } catch (error) {
    const classified = classifyProjectError(error);
    return jsonError(classified.status, {
      error: classified.message,
      code: classified.code,
      details: classified.details,
    });
  }
}

export async function DELETE(_request: Request, context: RouteContext) {
  try {
    await requireSessionUser();
    const { id } = await context.params;

    if (!isValidProjectId(id)) {
      return jsonError(400, {
        error: "Invalid project ID format.",
        code: "VALIDATION_ERROR",
      });
    }

    const deleted = await deleteProject(id);

    if (!deleted) {
      return jsonError(404, {
        error: "Project not found.",
        code: "NOT_FOUND",
      });
    }

    revalidateProjectPaths(id);

    return NextResponse.json({ deleted: true, id: id.trim() });
  } catch (error) {
    const classified = classifyProjectError(error);
    return jsonError(classified.status, {
      error: classified.message,
      code: classified.code,
      details: classified.details,
    });
  }
}
