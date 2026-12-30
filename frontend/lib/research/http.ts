import type { FetchLike, NormalizedSource } from "@/lib/research/types";

export const DEFAULT_CONNECTOR_TIMEOUT_MS = 8000;
export const DEFAULT_RESULT_LIMIT = 5;
export const MAX_RESULT_LIMIT = 15;
export const MAX_URL_LENGTH = 2048;

const TRACKING_PARAMS = new Set([
  "fbclid",
  "gclid",
  "mc_cid",
  "mc_eid",
  "ref",
  "ref_src",
]);

export async function fetchWithTimeout(
  url: string,
  init: RequestInit = {},
  options: { timeoutMs?: number; fetchImpl?: FetchLike } = {}
): Promise<Response> {
  const timeoutMs = options.timeoutMs ?? DEFAULT_CONNECTOR_TIMEOUT_MS;
  const fetchImpl = options.fetchImpl ?? fetch;
  const controller = new AbortController();
  const timeoutId = setTimeout(() => {
    controller.abort(new DOMException(`Request timed out after ${timeoutMs}ms`, "TimeoutError"));
  }, timeoutMs);

  try {
    return await fetchImpl(url, {
      ...init,
      signal: controller.signal,
    });
  } finally {
    clearTimeout(timeoutId);
  }
}

export function isTimeoutError(error: unknown): boolean {
  if (!error || typeof error !== "object") return false;
  const candidate = error as { name?: string; code?: string; message?: string };
  const name = candidate.name ?? "";
  const code = candidate.code ?? "";
  const message = (candidate.message ?? "").toLowerCase();

  return (
    name === "AbortError" ||
    name === "TimeoutError" ||
    code === "ETIMEDOUT" ||
    code === "UND_ERR_CONNECT_TIMEOUT" ||
    message.includes("timed out") ||
    message.includes("timeout") ||
    message.includes("aborted")
  );
}

export function decodeBasicEntities(input: string): string {
  return input
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&#(\d+);/g, (_match, dec: string) => {
      const code = Number.parseInt(dec, 10);
      return Number.isFinite(code) && code >= 32 && code <= 126
        ? String.fromCharCode(code)
        : " ";
    });
}

export function sanitizeText(
  value: unknown,
  maxLength = 500
): string | null {
  if (typeof value !== "string") return null;

  const cleaned = decodeBasicEntities(value)
    // Strip ASCII control chars except whitespace.
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "")
    .replace(/\s+/g, " ")
    .trim();

  if (!cleaned) return null;
  if (cleaned.length <= maxLength) return cleaned;
  return `${cleaned.slice(0, Math.max(0, maxLength - 1)).trimEnd()}…`;
}

export function sanitizeHttpUrl(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  if (!trimmed || trimmed.length > MAX_URL_LENGTH) return null;

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return null;
  }

  if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
    return null;
  }

  if (!parsed.hostname || parsed.username || parsed.password) {
    return null;
  }

  const normalized = parsed.toString();
  return normalized.length <= MAX_URL_LENGTH ? normalized : null;
}

export function normalizeUrlForDedup(rawUrl: string): string {
  try {
    const parsed = new URL(rawUrl);
    parsed.hash = "";
    parsed.hostname = parsed.hostname.toLowerCase();

    for (const key of Array.from(parsed.searchParams.keys())) {
      const lower = key.toLowerCase();
      if (lower.startsWith("utm_") || TRACKING_PARAMS.has(lower)) {
        parsed.searchParams.delete(key);
      }
    }

    parsed.searchParams.sort();

    let pathname = parsed.pathname.replace(/\/+$/, "");
    if (!pathname) pathname = "/";
    parsed.pathname = pathname;

    return parsed.toString();
  } catch {
    return rawUrl.trim().toLowerCase();
  }
}

export function deduplicateSources(items: NormalizedSource[]): {
  items: NormalizedSource[];
  duplicatesRemoved: number;
} {
  const seen = new Set<string>();
  const unique: NormalizedSource[] = [];
  let duplicatesRemoved = 0;

  for (const item of items) {
    const key = normalizeUrlForDedup(item.url);
    if (seen.has(key)) {
      duplicatesRemoved += 1;
      continue;
    }
    seen.add(key);
    unique.push(item);
  }

  return { items: unique, duplicatesRemoved };
}

export function parseSafeIsoDate(value: unknown): string | null {
  if (value === null || value === undefined) return null;

  if (typeof value === "number") {
    if (!Number.isFinite(value) || value <= 0) return null;
    // Heuristic: values below 1e12 are Unix seconds; otherwise milliseconds.
    const ms = value < 1e12 ? value * 1000 : value;
    const date = new Date(ms);
    return Number.isNaN(date.getTime()) ? null : date.toISOString();
  }

  if (typeof value === "string") {
    const trimmed = value.trim();
    if (!trimmed) return null;
    const date = new Date(trimmed);
    return Number.isNaN(date.getTime()) ? null : date.toISOString();
  }

  return null;
}

export function parseRetryAfterSeconds(headers: Headers): number | undefined {
  const retryAfter = headers.get("retry-after");
  if (retryAfter) {
    const asSeconds = Number.parseInt(retryAfter.trim(), 10);
    if (Number.isFinite(asSeconds) && asSeconds >= 0) {
      return asSeconds;
    }
    const asDate = Date.parse(retryAfter);
    if (Number.isFinite(asDate)) {
      return Math.max(0, Math.ceil((asDate - Date.now()) / 1000));
    }
  }

  const resetEpoch = headers.get("x-ratelimit-reset");
  if (resetEpoch) {
    const resetSeconds = Number.parseInt(resetEpoch.trim(), 10);
    if (Number.isFinite(resetSeconds) && resetSeconds > 0) {
      const nowSeconds = Math.floor(Date.now() / 1000);
      return Math.max(0, resetSeconds - nowSeconds);
    }
  }

  return undefined;
}

export function clampLimit(value: number | undefined): number {
  if (typeof value !== "number" || !Number.isFinite(value)) {
    return DEFAULT_RESULT_LIMIT;
  }
  return Math.max(1, Math.min(MAX_RESULT_LIMIT, Math.trunc(value)));
}

export function getEnv(
  env: Record<string, string | undefined> | undefined,
  key: string
): string | undefined {
  const source = env ?? process.env;
  const raw = source[key];
  if (typeof raw !== "string") return undefined;
  const trimmed = raw.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}
