import {
  DEFAULT_RESULT_LIMIT,
  MAX_RESULT_LIMIT,
} from "@/lib/research/http";
import {
  SELECTABLE_RESEARCH_SOURCES,
  type ResearchSearchRequest,
  type SelectableResearchSource,
} from "@/lib/research/types";

export const MIN_QUERY_LENGTH = 2;
export const MAX_QUERY_LENGTH = 300;

export type SearchValidationResult =
  | { success: true; data: ResearchSearchRequest }
  | { success: false; errors: Record<string, string> };

export function validateSearchRequest(body: unknown): SearchValidationResult {
  const errors: Record<string, string> = {};

  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return {
      success: false,
      errors: { form: "Request body must be a JSON object." },
    };
  }

  const payload = body as Record<string, unknown>;
  const rawQuery = payload.query;
  const rawSources = payload.sources;
  const rawLimit = payload.limitPerSource;

  let query = "";
  if (typeof rawQuery !== "string" || rawQuery.trim().length === 0) {
    errors.query = "Search query is required.";
  } else {
    query = rawQuery.trim();
    if (query.length < MIN_QUERY_LENGTH) {
      errors.query = `Search query must be at least ${MIN_QUERY_LENGTH} characters.`;
    } else if (query.length > MAX_QUERY_LENGTH) {
      errors.query = `Search query must be ${MAX_QUERY_LENGTH} characters or less.`;
    }
  }

  let sources: SelectableResearchSource[] = [...SELECTABLE_RESEARCH_SOURCES];
  if (rawSources !== undefined) {
    if (!Array.isArray(rawSources)) {
      errors.sources = "Sources must be an array of source names.";
    } else if (rawSources.length === 0) {
      errors.sources = "Select at least one research source.";
    } else if (
      rawSources.some(
        (source) =>
          typeof source !== "string" ||
          !SELECTABLE_RESEARCH_SOURCES.includes(
            source as SelectableResearchSource
          )
      )
    ) {
      errors.sources = "Sources contain one or more unsupported values.";
    } else {
      sources = Array.from(
        new Set(rawSources as SelectableResearchSource[])
      );
    }
  }

  let limitPerSource = DEFAULT_RESULT_LIMIT;
  if (rawLimit !== undefined) {
    if (
      typeof rawLimit !== "number" ||
      !Number.isInteger(rawLimit) ||
      rawLimit < 1 ||
      rawLimit > MAX_RESULT_LIMIT
    ) {
      errors.limitPerSource = `limitPerSource must be an integer between 1 and ${MAX_RESULT_LIMIT}.`;
    } else {
      limitPerSource = rawLimit;
    }
  }

  if (Object.keys(errors).length > 0) {
    return { success: false, errors };
  }

  return {
    success: true,
    data: {
      query,
      sources,
      limitPerSource,
    },
  };
}
