import { AuthRequiredError } from "@/lib/auth/errors";
import { SupabaseConfigError } from "@/lib/supabase/env";

export type ProjectApiErrorCode =
  | "VALIDATION_ERROR"
  | "AUTH_REQUIRED"
  | "NOT_FOUND"
  | "SUPABASE_CONFIG_ERROR"
  | "SUPABASE_UNREACHABLE"
  | "SUPABASE_DATABASE_ERROR"
  | "INTERNAL_ERROR";

export type ClassifiedProjectError = {
  code: ProjectApiErrorCode;
  message: string;
  status: number;
  details?: string;
};

function collectErrorText(error: unknown): string {
  if (!error) return "";
  if (typeof error === "string") return error;

  if (error instanceof Error) {
    const parts = [error.message];
    const withCause = error as Error & { cause?: unknown };
    if (withCause.cause) {
      parts.push(collectErrorText(withCause.cause));
    }
    return parts.join(" ");
  }

  if (typeof error === "object") {
    const record = error as Record<string, unknown>;
    return [record.message, record.details, record.hint, record.code]
      .filter((value) => typeof value === "string")
      .join(" ");
  }

  return String(error);
}

function isNetworkFailure(text: string): boolean {
  const normalized = text.toLowerCase();
  return (
    normalized.includes("fetch failed") ||
    normalized.includes("enotfound") ||
    normalized.includes("econnrefused") ||
    normalized.includes("econnreset") ||
    normalized.includes("etimedout") ||
    normalized.includes("network") ||
    normalized.includes("getaddrinfo") ||
    normalized.includes("cert") ||
    normalized.includes("ssl")
  );
}

/**
 * Classify repository/API failures into safe, actionable client responses.
 * Never include env values, keys, or credentials.
 */
export function classifyProjectError(error: unknown): ClassifiedProjectError {
  if (error instanceof AuthRequiredError) {
    return {
      code: "AUTH_REQUIRED",
      message: error.message,
      status: 401,
    };
  }

  if (error instanceof SupabaseConfigError) {
    return {
      code: "SUPABASE_CONFIG_ERROR",
      message: error.message,
      status: 500,
    };
  }

  const text = collectErrorText(error);

  if (isNetworkFailure(text)) {
    const dnsFailure = /enotfound|getaddrinfo/i.test(text);
    return {
      code: "SUPABASE_UNREACHABLE",
      message:
        "Unable to reach Supabase. Verify NEXT_PUBLIC_SUPABASE_URL in frontend/.env.local matches your active project URL from the Supabase dashboard (Settings → API), then restart the Next.js server.",
      status: 503,
      details: dnsFailure
        ? "DNS lookup failed for the configured Supabase host (ENOTFOUND). The project URL is incorrect, or the project no longer exists."
        : "A network error occurred while contacting Supabase.",
    };
  }

  if (error && typeof error === "object") {
    const record = error as {
      code?: string;
      message?: string;
      details?: string;
      hint?: string;
    };

    if (record.code === "PGRST116") {
      return {
        code: "NOT_FOUND",
        message: "Project not found.",
        status: 404,
      };
    }

    if (record.code === "22P02") {
      return {
        code: "VALIDATION_ERROR",
        message: "Invalid project ID format.",
        status: 400,
      };
    }

    if (record.message || record.code) {
      const safeMessage =
        typeof record.message === "string" && record.message.trim()
          ? record.message
          : "Supabase rejected the request.";

      return {
        code: "SUPABASE_DATABASE_ERROR",
        message: safeMessage,
        status: 502,
        details:
          [record.code, record.details, record.hint]
            .filter((value) => typeof value === "string" && value.trim())
            .join(" — ") || undefined,
      };
    }
  }

  if (error instanceof Error && error.message) {
    return {
      code: "INTERNAL_ERROR",
      message: error.message,
      status: 500,
    };
  }

  return {
    code: "INTERNAL_ERROR",
    message: "An unexpected server error occurred.",
    status: 500,
  };
}
