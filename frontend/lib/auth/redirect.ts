const DEFAULT_REDIRECT = "/dashboard";

export function getSafeRedirectPath(next: string | null | undefined) {
  if (!next || !next.startsWith("/") || next.startsWith("//")) {
    return DEFAULT_REDIRECT;
  }

  if (next.startsWith("/login") || next.startsWith("/signup")) {
    return DEFAULT_REDIRECT;
  }

  if (next.includes("\\") || next.includes("://")) {
    return DEFAULT_REDIRECT;
  }

  return next;
}
