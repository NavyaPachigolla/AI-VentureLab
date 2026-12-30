import {
  AlertCircle,
  CheckCircle2,
  Clock,
  Loader2,
  MinusCircle,
} from "lucide-react";

import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { formatProjectDateTime } from "@/lib/projects/map-project";
import { cn } from "@/lib/utils";
import {
  RESEARCH_AGENT_LABELS,
  RESEARCH_AGENT_NAMES,
  type ResearchAgentName,
} from "@/types/research";

export type AgentProgressItem = {
  agentName: ResearchAgentName;
  status: "queued" | "running" | "completed" | "failed" | "skipped" | "not_started";
  startedAt: string | null;
  completedAt: string | null;
  errorMessage: string | null;
};

type AgentProgressPanelProps = {
  runStatus?: "queued" | "running" | "completed" | "failed" | "partial" | null;
  items: AgentProgressItem[];
  title?: string;
  description?: string;
};

const STATUS_META: Record<
  AgentProgressItem["status"],
  { label: string; className: string }
> = {
  not_started: {
    label: "Not Started",
    className: "bg-muted text-muted-foreground",
  },
  queued: {
    label: "Queued",
    className: "bg-muted text-foreground",
  },
  running: {
    label: "Running",
    className: "bg-sky-500/15 text-sky-700 dark:text-sky-400",
  },
  completed: {
    label: "Completed",
    className: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400",
  },
  failed: {
    label: "Failed",
    className: "bg-destructive/15 text-destructive",
  },
  skipped: {
    label: "Skipped",
    className: "bg-amber-500/15 text-amber-700 dark:text-amber-400",
  },
};

function StatusIcon({ status }: { status: AgentProgressItem["status"] }) {
  if (status === "running") {
    return (
      <Loader2
        className="size-4 shrink-0 animate-spin text-sky-600 dark:text-sky-400"
        aria-hidden="true"
      />
    );
  }
  if (status === "completed") {
    return (
      <CheckCircle2
        className="size-4 shrink-0 text-emerald-600 dark:text-emerald-400"
        aria-hidden="true"
      />
    );
  }
  if (status === "failed") {
    return (
      <AlertCircle
        className="size-4 shrink-0 text-destructive"
        aria-hidden="true"
      />
    );
  }
  if (status === "skipped") {
    return (
      <MinusCircle
        className="size-4 shrink-0 text-amber-600 dark:text-amber-400"
        aria-hidden="true"
      />
    );
  }
  return <Clock className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />;
}

export function AgentProgressPanel({
  runStatus,
  items,
  title = "Agent Execution Status",
  description,
}: AgentProgressPanelProps) {
  const byName = new Map(items.map((item) => [item.agentName, item]));

  const runBadge =
    runStatus === "running"
      ? { label: "Running", className: "bg-sky-500/15 text-sky-700 dark:text-sky-400" }
      : runStatus === "queued"
        ? { label: "Queued", className: "bg-muted text-foreground" }
        : runStatus === "completed"
          ? { label: "Completed", className: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400" }
          : runStatus === "partial"
            ? { label: "Partial", className: "bg-amber-500/15 text-amber-700 dark:text-amber-400" }
            : runStatus === "failed"
              ? { label: "Failed", className: "bg-destructive/15 text-destructive" }
              : { label: "Idle", className: "bg-muted text-muted-foreground" };

  return (
    <Card className="border-border/70">
      <CardHeader className="flex flex-row items-start justify-between gap-3">
        <div>
          <CardTitle className="text-base">{title}</CardTitle>
          <CardDescription>
            {description ??
              "Live execution state reported for each of the six specialized agents."}
          </CardDescription>
        </div>
        <Badge variant="secondary" className={runBadge.className}>
          {runBadge.label}
        </Badge>
      </CardHeader>
      <CardContent className="space-y-3">
        {RESEARCH_AGENT_NAMES.map((agentName) => {
          const item = byName.get(agentName) ?? {
            agentName,
            status: "not_started" as const,
            startedAt: null,
            completedAt: null,
            errorMessage: null,
          };
          const meta = STATUS_META[item.status];

          return (
            <div
              key={agentName}
              className="rounded-xl border border-border/60 bg-background/70 px-3.5 py-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <StatusIcon status={item.status} />
                  <span className="text-sm font-medium">
                    {RESEARCH_AGENT_LABELS[agentName]}
                  </span>
                </div>
                <Badge
                  variant="secondary"
                  className={cn("text-[10px] uppercase", meta.className)}
                >
                  {meta.label}
                </Badge>
              </div>

              {item.startedAt || item.completedAt ? (
                <div className="mt-2 flex flex-wrap gap-x-5 gap-y-1 text-xs text-muted-foreground">
                  {item.startedAt ? (
                    <span>Started: {formatProjectDateTime(item.startedAt)}</span>
                  ) : null}
                  {item.completedAt ? (
                    <span>
                      Completed: {formatProjectDateTime(item.completedAt)}
                    </span>
                  ) : null}
                </div>
              ) : null}

              {item.errorMessage ? (
                <p
                  className="mt-2 rounded-lg border border-destructive/30 bg-destructive/10 px-2.5 py-1.5 text-xs text-destructive"
                  role="alert"
                >
                  {item.errorMessage}
                </p>
              ) : null}
            </div>
          );
        })}
      </CardContent>
    </Card>
  );
}
