/**
 * Safe Supabase environment helpers.
 * Never log or return secret values — only presence and validation status.
 */

export type SupabaseEnv = {
  url: string;
  publishableKey: string;
};

export class SupabaseConfigError extends Error {
  readonly code = "SUPABASE_CONFIG_ERROR" as const;

  constructor(message: string) {
    super(message);
    this.name = "SupabaseConfigError";
  }
}

export function getSupabaseEnv(): SupabaseEnv {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const publishableKey =
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim();

  const missing: string[] = [];
  if (!url) missing.push("NEXT_PUBLIC_SUPABASE_URL");
  if (!publishableKey) missing.push("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY");

  if (missing.length > 0) {
    throw new SupabaseConfigError(
      `Missing required Supabase environment variable(s): ${missing.join(", ")}. Set them in frontend/.env.local and restart the Next.js server.`
    );
  }

  let parsed: URL;
  try {
    parsed = new URL(url!);
  } catch {
    throw new SupabaseConfigError(
      "NEXT_PUBLIC_SUPABASE_URL is not a valid URL. Copy the Project URL from your Supabase dashboard (Settings → API)."
    );
  }

  if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
    throw new SupabaseConfigError(
      "NEXT_PUBLIC_SUPABASE_URL must use http or https."
    );
  }

  if (!parsed.hostname) {
    throw new SupabaseConfigError(
      "NEXT_PUBLIC_SUPABASE_URL is missing a hostname."
    );
  }

  return {
    url: normalizeSupabaseUrl(parsed),
    publishableKey: publishableKey!,
  };
}

/**
 * supabase-js appends /auth/v1 and /rest/v1 itself.
 * Strip a copied REST endpoint path so Auth and PostgREST both resolve.
 */
function normalizeSupabaseUrl(parsed: URL): string {
  const trimmedPath = parsed.pathname.replace(/\/+$/, "");
  if (trimmedPath === "/rest/v1" || trimmedPath.endsWith("/rest/v1")) {
    return parsed.origin;
  }
  return trimmedPath && trimmedPath !== "/"
    ? `${parsed.origin}${trimmedPath}`
    : parsed.origin;
}
