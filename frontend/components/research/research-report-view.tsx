import {
  AlertTriangle,
  ExternalLink,
  Lightbulb,
  MessageSquare,
  Search,
  ShieldAlert,
  Sparkles,
  Target,
} from "lucide-react";

import type {
  ClaimWithEvidence,
  CompetitorAnalysisOutput,
  EvidenceStatus,
  FinalReportOutput,
  InnovationOutput,
  ProjectExistenceOutput,
} from "@/lib/agents/types";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { cn } from "@/lib/utils";

type ResearchReportViewProps = {
  report: FinalReportOutput;
  project?: {
    name: string;
    industry?: string | null;
    projectType?: string;
    projectStage?: string;
    shortDescription?: string;
  };
  existenceOutput?: ProjectExistenceOutput | null;
  competitorOutput?: CompetitorAnalysisOutput | null;
  innovationOutput?: InnovationOutput | null;
};

const EVIDENCE_BADGE: Record<EvidenceStatus, { label: string; className: string }> = {
  supported: {
    label: "Supported",
    className: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400",
  },
  inferred: {
    label: "Inferred",
    className: "bg-sky-500/15 text-sky-700 dark:text-sky-400",
  },
  unsupported: {
    label: "Unsupported",
    className: "bg-amber-500/15 text-amber-700 dark:text-amber-400",
  },
};

const PRIORITY_BADGE: Record<string, string> = {
  high: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400",
  medium: "bg-sky-500/15 text-sky-700 dark:text-sky-400",
  low: "bg-muted text-muted-foreground",
};

function ClaimList({ claims, emptyText }: { claims: ClaimWithEvidence[]; emptyText: string }) {
  if (claims.length === 0) {
    return <p className="text-sm text-muted-foreground">{emptyText}</p>;
  }

  return (
    <ul className="space-y-3">
      {claims.map((claim, index) => {
        const badge = EVIDENCE_BADGE[claim.evidenceStatus];
        return (
          <li
            key={`${claim.kind}-${index}`}
            className="rounded-xl border border-border/60 bg-background/70 p-3.5"
          >
            <div className="flex flex-wrap items-start justify-between gap-2">
              <p className="text-sm leading-relaxed">{claim.statement}</p>
              <div className="flex shrink-0 items-center gap-1.5">
                <Badge variant="outline" className="text-[10px] uppercase">
                  {claim.kind}
                </Badge>
                <Badge
                  variant="secondary"
                  className={cn("text-[10px] uppercase", badge.className)}
                >
                  {badge.label}
                </Badge>
              </div>
            </div>
            {claim.urls.length > 0 ? (
              <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-xs">
                {claim.urls.map((url, urlIdx) => (
                  <a
                    key={url}
                    href={url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-primary hover:underline"
                  >
                    {claim.sourceIds[urlIdx] ?? "Source"}
                    <ExternalLink className="size-3" aria-hidden="true" />
                  </a>
                ))}
              </div>
            ) : null}
          </li>
        );
      })}
    </ul>
  );
}

function safeHref(url: string | null | undefined): string | null {
  if (!url) return null;
  try {
    const parsed = new URL(url);
    return parsed.protocol === "https:" || parsed.protocol === "http:"
      ? parsed.toString()
      : null;
  } catch {
    return null;
  }
}

export function ResearchReportView({
  report,
  project,
  existenceOutput,
  competitorOutput,
  innovationOutput,
}: ResearchReportViewProps) {
  const sourceById = new Map(
    (report.sources ?? []).map((src) => [src.sourceId ?? src.url, src])
  );
  const featureComparison = competitorOutput?.featureComparison ?? [];
  const missingFeatures = innovationOutput?.missingFeatures ?? [];
  const opportunities = innovationOutput?.opportunities ?? [];

  return (
    <div className="space-y-6">
      {/* 1. Project Overview */}
      <Card className="border-border/70">
        <CardHeader>
          <CardTitle className="font-heading text-2xl sm:text-3xl">
            {report.title}
          </CardTitle>
          <CardDescription className="text-base leading-relaxed">
            {report.executiveSummary}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {project ? (
            <div className="grid gap-4 rounded-xl border border-border/60 bg-muted/20 p-4 sm:grid-cols-3">
              <div>
                <p className="text-xs font-medium text-muted-foreground uppercase">
                  Project
                </p>
                <p className="mt-1 text-sm font-medium">{project.name}</p>
              </div>
              <div>
                <p className="text-xs font-medium text-muted-foreground uppercase">
                  Industry
                </p>
                <p className="mt-1 text-sm">
                  {project.industry || "Not specified"}
                </p>
              </div>
              <div>
                <p className="text-xs font-medium text-muted-foreground uppercase">
                  Type / Stage
                </p>
                <p className="mt-1 text-sm">
                  {[project.projectType, project.projectStage]
                    .filter(Boolean)
                    .join(" · ") || "—"}
                </p>
              </div>
            </div>
          ) : null}

          <div className="flex flex-wrap gap-2 text-xs">
            <Badge variant="secondary">
              Verified sources: {report.verification?.totalEvidenceSources ?? 0}
            </Badge>
            <Badge variant="secondary">
              Citations preserved: {report.verification?.verifiedCitationsCount ?? 0}
            </Badge>
            {(report.verification?.droppedUnverifiedUrls ?? 0) > 0 ? (
              <Badge
                variant="secondary"
                className="bg-amber-500/15 text-amber-700 dark:text-amber-400"
              >
                Dropped unverified URLs:{" "}
                {report.verification.droppedUnverifiedUrls}
              </Badge>
            ) : null}
            {(report.verification?.unsupportedClaimsCount ?? 0) > 0 ? (
              <Badge
                variant="secondary"
                className="bg-amber-500/15 text-amber-700 dark:text-amber-400"
              >
                Unsupported claims: {report.verification.unsupportedClaimsCount}
              </Badge>
            ) : null}
          </div>
        </CardContent>
      </Card>

      {/* 2. Project Existence Analysis */}
      <Card className="border-border/70">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Search className="size-4 text-primary" aria-hidden="true" />
            Project Existence Analysis
          </CardTitle>
          {existenceOutput ? (
            <CardDescription>{existenceOutput.summary}</CardDescription>
          ) : null}
        </CardHeader>
        <CardContent className="space-y-4">
          {existenceOutput ? (
            <Badge variant="outline" className="capitalize">
              Existing solutions level: {existenceOutput.existingSolutionLevel}
            </Badge>
          ) : null}
          <ClaimList
            claims={report.facts ?? []}
            emptyText="No evidence-backed factual claims were produced for this report."
          />
        </CardContent>
      </Card>

      {/* 3. Similar Projects */}
      <Card className="border-border/70">
        <CardHeader>
          <CardTitle className="text-base">Similar Projects</CardTitle>
          <CardDescription>
            Existing repositories, papers, products, or web solutions matched to
            your idea.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {(report.similarProjects ?? []).length === 0 ? (
            <p className="text-sm text-muted-foreground">
              No similar projects were identified from the collected evidence.
            </p>
          ) : (
            <div className="grid gap-4 md:grid-cols-2">
              {report.similarProjects.map((item, idx) => {
                const href = safeHref(item.url);
                const badge = EVIDENCE_BADGE[item.evidenceStatus];
                return (
                  <div
                    key={`${item.name}-${idx}`}
                    className="rounded-xl border border-border/60 bg-background/70 p-4 space-y-2"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="font-medium text-sm">{item.name}</p>
                        <p className="text-xs text-muted-foreground capitalize">
                          {item.sourceType.replace(/_/g, " ")} · Match:{" "}
                          {item.matchLevel}
                        </p>
                      </div>
                      <Badge
                        variant="secondary"
                        className={cn("text-[10px] uppercase", badge.className)}
                      >
                        {badge.label}
                      </Badge>
                    </div>
                    <p className="text-sm text-muted-foreground">
                      {item.similarityReason}
                    </p>
                    {item.differences.length > 0 ? (
                      <ul className="list-disc pl-4 text-xs text-muted-foreground space-y-0.5">
                        {item.differences.map((diff) => (
                          <li key={diff}>{diff}</li>
                        ))}
                      </ul>
                    ) : null}
                    {href ? (
                      <a
                        href={href}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
                      >
                        View source {item.sourceId ? `(${item.sourceId})` : ""}
                        <ExternalLink className="size-3" aria-hidden="true" />
                      </a>
                    ) : null}
                  </div>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>

      {/* 4. Competitor Analysis */}
      <Card className="border-border/70">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Target className="size-4 text-primary" aria-hidden="true" />
            Competitor Analysis
          </CardTitle>
          {competitorOutput ? (
            <CardDescription>{competitorOutput.summary}</CardDescription>
          ) : null}
        </CardHeader>
        <CardContent>
          {(report.competitors ?? []).length === 0 ? (
            <p className="text-sm text-muted-foreground">
              No verified competitors were available in the collected sources.
            </p>
          ) : (
            <div className="space-y-4">
              {report.competitors.map((comp, idx) => {
                const href = safeHref(comp.url);
                const badge = EVIDENCE_BADGE[comp.evidenceStatus];
                return (
                  <div
                    key={`${comp.name}-${idx}`}
                    className="rounded-xl border border-border/60 bg-background/70 p-4 space-y-3"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <p className="font-medium">{comp.name}</p>
                        <p className="text-xs text-muted-foreground capitalize">
                          {comp.category.replace(/_/g, " ")}
                        </p>
                      </div>
                      <Badge
                        variant="secondary"
                        className={cn("text-[10px] uppercase", badge.className)}
                      >
                        {badge.label}
                      </Badge>
                    </div>
                    <p className="text-sm text-muted-foreground">
                      {comp.positioningSummary}
                    </p>
                    <div className="grid gap-3 sm:grid-cols-2 text-xs">
                      <div>
                        <p className="font-medium text-foreground">Strengths</p>
                        {comp.strengths.length > 0 ? (
                          <ul className="mt-1 list-disc pl-4 space-y-0.5 text-muted-foreground">
                            {comp.strengths.map((s) => (
                              <li key={s}>{s}</li>
                            ))}
                          </ul>
                        ) : (
                          <p className="mt-1 text-muted-foreground">—</p>
                        )}
                      </div>
                      <div>
                        <p className="font-medium text-foreground">Weaknesses</p>
                        {comp.weaknesses.length > 0 ? (
                          <ul className="mt-1 list-disc pl-4 space-y-0.5 text-muted-foreground">
                            {comp.weaknesses.map((w) => (
                              <li key={w}>{w}</li>
                            ))}
                          </ul>
                        ) : (
                          <p className="mt-1 text-muted-foreground">—</p>
                        )}
                      </div>
                    </div>
                    {href ? (
                      <a
                        href={href}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
                      >
                        Source {comp.sourceId ? `(${comp.sourceId})` : ""}
                        <ExternalLink className="size-3" aria-hidden="true" />
                      </a>
                    ) : null}
                  </div>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>

      {/* 5. Feature Comparison */}
      <Card className="border-border/70">
        <CardHeader>
          <CardTitle className="text-base">Feature Comparison</CardTitle>
          <CardDescription>
            Comparative observations grounded in retrieved competitor evidence.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {featureComparison.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              No structured feature comparison table was generated for this run.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[540px] text-left text-sm">
                <thead className="border-b border-border/60 bg-muted/20">
                  <tr>
                    <th className="px-3 py-2.5 font-medium">Feature</th>
                    <th className="px-3 py-2.5 font-medium">Observation</th>
                    <th className="px-3 py-2.5 font-medium">Evidence</th>
                  </tr>
                </thead>
                <tbody>
                  {featureComparison.map((row, idx) => {
                    const badge = EVIDENCE_BADGE[row.evidenceStatus];
                    return (
                      <tr
                        key={`${row.feature}-${idx}`}
                        className="border-b border-border/60 last:border-0"
                      >
                        <td className="px-3 py-3 font-medium">{row.feature}</td>
                        <td className="px-3 py-3 text-muted-foreground">
                          {row.notes}
                        </td>
                        <td className="px-3 py-3">
                          <Badge
                            variant="secondary"
                            className={cn("text-[10px] uppercase", badge.className)}
                          >
                            {badge.label}
                          </Badge>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      {/* 6. User Feedback and Pain Points */}
      <Card className="border-border/70">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <MessageSquare className="size-4 text-primary" aria-hidden="true" />
            User Feedback &amp; Pain Points
          </CardTitle>
          <CardDescription>
            Direct community excerpts separated from analytical interpretation.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {(report.userPainPoints ?? []).length === 0 ? (
            <p className="text-sm text-muted-foreground">
              No verified user feedback discussions were available. No customer
              reviews or complaints were fabricated.
            </p>
          ) : (
            <div className="space-y-4">
              {report.userPainPoints.map((fp, idx) => {
                const href = safeHref(fp.url);
                const badge = EVIDENCE_BADGE[fp.evidenceStatus];
                return (
                  <div
                    key={`${fp.painPoint}-${idx}`}
                    className="rounded-xl border border-border/60 bg-background/70 p-4 space-y-2"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <p className="text-sm font-medium">{fp.painPoint}</p>
                      <Badge
                        variant="secondary"
                        className={cn("text-[10px] uppercase", badge.className)}
                      >
                        {badge.label}
                      </Badge>
                    </div>
                    {fp.evidenceQuote ? (
                      <blockquote className="border-l-2 border-primary/40 pl-3 text-xs italic text-muted-foreground">
                        “{fp.evidenceQuote}”
                      </blockquote>
                    ) : null}
                    <p className="text-sm text-muted-foreground">
                      <span className="font-medium text-foreground">
                        Analysis:{" "}
                      </span>
                      {fp.interpretation}
                    </p>
                    {href ? (
                      <a
                        href={href}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
                      >
                        Discussion {fp.sourceId ? `(${fp.sourceId})` : ""}
                        <ExternalLink className="size-3" aria-hidden="true" />
                      </a>
                    ) : null}
                  </div>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>

      {/* 7. Market Gaps */}
      <Card className="border-border/70">
        <CardHeader>
          <CardTitle className="text-base">Market Gaps &amp; Opportunities</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          {missingFeatures.length === 0 && opportunities.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              No specific market gaps were identified for this run.
            </p>
          ) : (
            <div className="grid gap-4 md:grid-cols-2">
              <div>
                <p className="mb-2 text-xs font-medium uppercase text-muted-foreground">
                  Missing Features
                </p>
                {missingFeatures.length > 0 ? (
                  <ul className="list-disc pl-4 space-y-1 text-sm">
                    {missingFeatures.map((item) => (
                      <li key={item}>{item}</li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-sm text-muted-foreground">None listed</p>
                )}
              </div>
              <div>
                <p className="mb-2 text-xs font-medium uppercase text-muted-foreground">
                  Opportunities
                </p>
                {opportunities.length > 0 ? (
                  <ul className="list-disc pl-4 space-y-1 text-sm">
                    {opportunities.map((item) => (
                      <li key={item}>{item}</li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-sm text-muted-foreground">None listed</p>
                )}
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      {/* 8. Unique Feature Recommendations */}
      <Card className="border-border/70">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Lightbulb className="size-4 text-primary" aria-hidden="true" />
            Unique Feature Recommendations
          </CardTitle>
          <CardDescription>
            Proposed improvements clearly distinguished as recommendations.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {(report.recommendations ?? []).length === 0 ? (
            <p className="text-sm text-muted-foreground">
              No feature recommendations were generated for this run.
            </p>
          ) : (
            <div className="space-y-4">
              {report.recommendations.map((rec, idx) => {
                const badge = EVIDENCE_BADGE[rec.evidenceStatus];
                return (
                  <div
                    key={`${rec.title}-${idx}`}
                    className="rounded-xl border border-border/60 bg-background/70 p-4 space-y-2"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <p className="font-medium text-sm">{rec.title}</p>
                      <div className="flex items-center gap-1.5">
                        <Badge
                          variant="secondary"
                          className={cn(
                            "text-[10px] uppercase",
                            PRIORITY_BADGE[rec.priority] ?? ""
                          )}
                        >
                          {rec.priority} priority
                        </Badge>
                        <Badge
                          variant="secondary"
                          className={cn("text-[10px] uppercase", badge.className)}
                        >
                          {badge.label}
                        </Badge>
                      </div>
                    </div>
                    <p className="text-sm text-muted-foreground">
                      {rec.description}
                    </p>
                    <p className="text-xs">
                      <span className="font-medium">Why useful: </span>
                      <span className="text-muted-foreground">
                        {rec.whyUseful}
                      </span>
                    </p>
                    {rec.supportingSourceIds.length > 0 ? (
                      <div className="flex flex-wrap gap-x-3 gap-y-1 text-xs">
                        {rec.supportingSourceIds.map((srcId) => {
                          const src = sourceById.get(srcId);
                          const href = safeHref(src?.url);
                          return href ? (
                            <a
                              key={srcId}
                              href={href}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 text-primary hover:underline"
                            >
                              {srcId}
                              <ExternalLink className="size-3" aria-hidden="true" />
                            </a>
                          ) : (
                            <span key={srcId} className="text-muted-foreground">
                              {srcId}
                            </span>
                          );
                        })}
                      </div>
                    ) : null}
                  </div>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>

      {/* 9. Project Usefulness (Analysis) */}
      <Card className="border-border/70">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Sparkles className="size-4 text-primary" aria-hidden="true" />
            Project Usefulness &amp; Analysis
          </CardTitle>
          <CardDescription>
            Analytical assessment based on retrieved evidence and upstream agent
            outputs.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <ClaimList
            claims={report.analysis ?? []}
            emptyText="No analytical usefulness statements were generated for this run."
          />
        </CardContent>
      </Card>

      {/* 10. Research Sources and Citations */}
      <Card className="border-border/70">
        <CardHeader>
          <CardTitle className="text-base">
            Research Sources &amp; Citations
          </CardTitle>
          <CardDescription>
            Verified external URLs retrieved by Phase 9 connectors.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {(report.sources ?? []).length === 0 ? (
            <p className="text-sm text-muted-foreground">
              No external sources were recorded for this run.
            </p>
          ) : (
            <ul className="space-y-2.5">
              {report.sources.map((src, idx) => {
                const href = safeHref(src.url);
                return (
                  <li
                    key={`${src.sourceId ?? idx}-${src.url}`}
                    className="flex flex-col gap-1 rounded-lg border border-border/60 bg-background/70 px-3.5 py-2.5 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        {src.sourceId ? (
                          <Badge variant="outline" className="font-mono text-[10px]">
                            {src.sourceId}
                          </Badge>
                        ) : null}
                        <span className="text-sm font-medium">{src.title}</span>
                      </div>
                      <p className="text-xs text-muted-foreground capitalize">
                        {src.sourceType.replace(/_/g, " ")}
                      </p>
                    </div>
                    {href ? (
                      <a
                        href={href}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex shrink-0 items-center gap-1 text-xs font-medium text-primary hover:underline"
                      >
                        Open link
                        <ExternalLink className="size-3" aria-hidden="true" />
                      </a>
                    ) : null}
                  </li>
                );
              })}
            </ul>
          )}
        </CardContent>
      </Card>

      {/* 11. Limitations and Unavailable Sources */}
      <Card className="border-amber-500/30 bg-amber-500/5">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <ShieldAlert className="size-4 text-amber-600 dark:text-amber-400" aria-hidden="true" />
            Limitations &amp; Unavailable Sources
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          {(report.unavailableSources ?? []).length > 0 ? (
            <div className="space-y-2">
              <p className="text-xs font-medium uppercase text-muted-foreground">
                Unavailable / Empty Sources
              </p>
              <ul className="space-y-1.5 text-sm">
                {report.unavailableSources.map((item, idx) => (
                  <li
                    key={`${item.source}-${idx}`}
                    className="flex items-start gap-2"
                  >
                    <AlertTriangle
                      className="mt-0.5 size-3.5 shrink-0 text-amber-600 dark:text-amber-400"
                      aria-hidden="true"
                    />
                    <span>
                      <strong className="capitalize">
                        {item.source.replace(/_/g, " ")}
                      </strong>{" "}
                      ({item.status}): {item.reason}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}

          {(report.limitations ?? []).length > 0 ? (
            <div className="space-y-2">
              <p className="text-xs font-medium uppercase text-muted-foreground">
                Research Limitations
              </p>
              <ul className="list-disc pl-4 space-y-1 text-sm text-muted-foreground">
                {report.limitations.map((lim, idx) => (
                  <li key={`${lim}-${idx}`}>{lim}</li>
                ))}
              </ul>
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">
              No additional limitations were reported.
            </p>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
