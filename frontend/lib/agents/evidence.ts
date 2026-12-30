import { normalizeUrlForDedup, sanitizeHttpUrl } from "@/lib/research/http";
import type { NormalizedSource } from "@/lib/research/types";
import type {
  ClaimWithEvidence,
  EvidenceItem,
  EvidenceStatus,
  VerifiedCitation,
} from "@/lib/agents/types";
import type { ResearchSourceType } from "@/types/database";

export type EvidenceRegistry = {
  items: EvidenceItem[];
  byId: Map<string, EvidenceItem>;
  byNormalizedUrl: Map<string, EvidenceItem>;
};

export function buildEvidenceRegistry(
  sources: NormalizedSource[]
): EvidenceRegistry {
  const items: EvidenceItem[] = [];
  const byId = new Map<string, EvidenceItem>();
  const byNormalizedUrl = new Map<string, EvidenceItem>();

  for (const source of sources) {
    const safeUrl = sanitizeHttpUrl(source.url);
    if (!safeUrl) continue;

    const dedupKey = normalizeUrlForDedup(safeUrl);
    if (byNormalizedUrl.has(dedupKey)) continue;

    const id = `SRC-${items.length + 1}`;
    const item: EvidenceItem = {
      id,
      sourceType: source.sourceType,
      title: source.title,
      url: safeUrl,
      description: source.description,
      publishedAt: source.publishedAt,
      metadata: { ...source.metadata },
    };

    items.push(item);
    byId.set(id, item);
    byNormalizedUrl.set(dedupKey, item);
  }

  return { items, byId, byNormalizedUrl };
}

export function filterEvidenceByTypes(
  registry: EvidenceRegistry,
  types: readonly ResearchSourceType[]
): EvidenceItem[] {
  const allowed = new Set<ResearchSourceType>(types);
  return registry.items.filter((item) => allowed.has(item.sourceType));
}

export function verifySingleCitation(
  sourceId: string | null | undefined,
  url: string | null | undefined,
  registry: EvidenceRegistry
): {
  sourceId: string | null;
  url: string | null;
  droppedUnverifiedUrl: boolean;
} {
  if (sourceId && registry.byId.has(sourceId)) {
    const match = registry.byId.get(sourceId)!;
    return {
      sourceId: match.id,
      url: match.url,
      droppedUnverifiedUrl: false,
    };
  }

  if (url) {
    const safeUrl = sanitizeHttpUrl(url);
    if (safeUrl) {
      const match = registry.byNormalizedUrl.get(normalizeUrlForDedup(safeUrl));
      if (match) {
        return {
          sourceId: match.id,
          url: match.url,
          droppedUnverifiedUrl: false,
        };
      }
    }
    return {
      sourceId: null,
      url: null,
      droppedUnverifiedUrl: true,
    };
  }

  return {
    sourceId: null,
    url: null,
    droppedUnverifiedUrl: false,
  };
}

export function verifyClaimRefs(
  rawSourceIds: string[],
  rawUrls: string[],
  registry: EvidenceRegistry
): {
  sourceIds: string[];
  urls: string[];
  evidenceStatus: EvidenceStatus;
  droppedUnverifiedUrls: number;
} {
  const verifiedIds = new Set<string>();
  const verifiedUrls = new Set<string>();
  let droppedUnverifiedUrls = 0;

  for (const rawId of rawSourceIds) {
    const match = registry.byId.get(rawId.trim());
    if (match) {
      verifiedIds.add(match.id);
      verifiedUrls.add(match.url);
    }
  }

  for (const rawUrl of rawUrls) {
    const safeUrl = sanitizeHttpUrl(rawUrl);
    if (!safeUrl) {
      droppedUnverifiedUrls += 1;
      continue;
    }
    const match = registry.byNormalizedUrl.get(normalizeUrlForDedup(safeUrl));
    if (match) {
      verifiedIds.add(match.id);
      verifiedUrls.add(match.url);
    } else {
      droppedUnverifiedUrls += 1;
    }
  }

  const evidenceStatus: EvidenceStatus =
    verifiedIds.size > 0 ? "supported" : "unsupported";

  return {
    sourceIds: Array.from(verifiedIds),
    urls: Array.from(verifiedUrls),
    evidenceStatus,
    droppedUnverifiedUrls,
  };
}

export function toVerifiedCitations(registry: EvidenceRegistry): VerifiedCitation[] {
  return registry.items.map((item) => ({
    sourceId: item.id,
    url: item.url,
    title: item.title,
    sourceType: item.sourceType,
  }));
}

export function formatEvidenceForPrompt(
  items: EvidenceItem[],
  maxItems = 25
): string {
  if (items.length === 0) {
    return "NO VERIFIED EXTERNAL SOURCES WERE RETRIEVED FOR THIS STAGE.";
  }

  return items
    .slice(0, maxItems)
    .map((item) => {
      const snippet = item.description ? item.description.slice(0, 320) : "No description provided.";
      const metaParts: string[] = [];
      if (typeof item.metadata.stars === "number") metaParts.push(`stars=${item.metadata.stars}`);
      if (typeof item.metadata.subreddit === "string") metaParts.push(`r/${item.metadata.subreddit}`);
      if (typeof item.metadata.score === "number") metaParts.push(`score=${item.metadata.score}`);
      if (typeof item.metadata.votesCount === "number") metaParts.push(`votes=${item.metadata.votesCount}`);
      if (Array.isArray(item.metadata.authors) && item.metadata.authors.length > 0) {
        metaParts.push(`authors=${item.metadata.authors.slice(0, 3).join(", ")}`);
      }
      const meta = metaParts.length > 0 ? ` | ${metaParts.join(", ")}` : "";
      return `[${item.id}] (${item.sourceType}) ${item.title}\nURL: ${item.url}${meta}\nSummary: ${snippet}`;
    })
    .join("\n\n");
}

export function sanitizeClaims(
  rawClaims: unknown,
  defaultKind: ClaimWithEvidence["kind"],
  registry: EvidenceRegistry
): { claims: ClaimWithEvidence[]; droppedUrls: number } {
  if (!Array.isArray(rawClaims)) return { claims: [], droppedUrls: 0 };

  const claims: ClaimWithEvidence[] = [];
  let droppedUrls = 0;

  for (const raw of rawClaims.slice(0, 12)) {
    if (!raw || typeof raw !== "object") continue;
    const rec = raw as Record<string, unknown>;
    const statement =
      typeof rec.statement === "string" ? rec.statement.trim().slice(0, 500) : "";
    if (!statement) continue;

    const kind: ClaimWithEvidence["kind"] =
      rec.kind === "fact" ||
      rec.kind === "analysis" ||
      rec.kind === "recommendation"
        ? rec.kind
        : defaultKind;

    const sourceIds = Array.isArray(rec.sourceIds)
      ? rec.sourceIds.filter((v): v is string => typeof v === "string")
      : [];
    const urls = Array.isArray(rec.urls)
      ? rec.urls.filter((v): v is string => typeof v === "string")
      : [];

    const verified = verifyClaimRefs(sourceIds, urls, registry);
    droppedUrls += verified.droppedUnverifiedUrls;

    const evidenceStatus: EvidenceStatus =
      verified.sourceIds.length > 0
        ? "supported"
        : kind === "fact"
          ? "unsupported"
          : "inferred";

    claims.push({
      statement,
      kind,
      evidenceStatus,
      sourceIds: verified.sourceIds,
      urls: verified.urls,
    });
  }

  return { claims, droppedUrls };
}
