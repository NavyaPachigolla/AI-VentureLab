import Link from "next/link";

import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { cn } from "@/lib/utils";
import type { AgentOutputRecord } from "@/types/database";
import {
  RESEARCH_AGENT_LABELS,
  RESEARCH_AGENT_NAMES,
} from "@/types/research";

type AiResearchStatusProps = {
  latestRun?: {
    projectId: string;
    projectName: string;
    agentOutputs: AgentOutputRecord[];
  } | null;
};

const STATUS_STYLES: Record<string, { label: string; className: string }> = {
  not_started: {
    label: "Not Started",
    className: "bg-muted text-muted-foreground",
  },
  queued: { label: "Queued", className: "bg-muted text-foreground" },
  running: {
    label: "Running",
    className: "bg-sky-500/15 text-sky-700 dark:text-sky-400",
  },
  completed: {
    label: "Completed",
    className: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400",
  },
  failed: { label: "Failed", className: "bg-destructive/15 text-destructive" },
};

export function AiResearchStatus({ latestRun = null }: AiResearchStatusProps) {
  const byName = new Map(
    (latestRun?.agentOutputs ?? []).map((output) => [output.agent_name, output])
  );

  return (
    <Card className="border-border/70">
      <CardHeader>
        <CardTitle className="text-base">AI Research Team</CardTitle>
        <CardDescription>
          {latestRun ? (
            <>
              Latest run for{" "}
              <Link
                href={`/dashboard/projects/${latestRun.projectId}`}
                className="font-medium text-foreground hover:underline"
              >
                {latestRun.projectName}
              </Link>
            </>
          ) : (
            "No research runs persisted yet. Status updates once a run executes."
          )}
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-2.5">
        {RESEARCH_AGENT_NAMES.map((name) => {
          const output = byName.get(name);
          const status = output?.status ?? "not_started";
          const meta = STATUS_STYLES[status] ?? STATUS_STYLES.not_started;

          return (
            <div
              key={name}
              className="flex items-center justify-between gap-3 rounded-lg border border-border/60 bg-background/70 px-3 py-2"
            >
              <span className="text-sm font-medium">
                {RESEARCH_AGENT_LABELS[name]}
              </span>
              <Badge
                variant="secondary"
                className={cn("text-[10px] uppercase", meta.className)}
              >
                {meta.label}
              </Badge>
            </div>
          );
        })}
      </CardContent>
    </Card>
  );
}
