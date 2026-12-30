import { requireSessionUser } from "@/lib/auth/session";
import { isValidProjectId } from "@/lib/projects/validate-project-payload";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import type {
  AgentOutputRecord,
  ReportRecord,
  ResearchRunRecord,
  SourceRecord,
} from "@/types/database";

export type ResearchRunWithDetails = ResearchRunRecord & {
  agentOutputs: AgentOutputRecord[];
  reportId: string | null;
};

export type ReportListItem = {
  id: string;
  researchRunId: string;
  projectId: string;
  projectName: string;
  projectIndustry: string | null;
  title: string;
  summary: string | null;
  createdAt: string;
  updatedAt: string;
  runStatus: ResearchRunRecord["status"] | null;
};

export type FullReportView = {
  report: ReportRecord;
  project: {
    id: string;
    name: string;
    industry: string | null;
    projectType: string;
    projectStage: string;
    shortDescription: string;
  };
  run: ResearchRunRecord | null;
  agentOutputs: AgentOutputRecord[];
  sources: SourceRecord[];
};

export function isResearchSchemaMissingError(error: unknown): boolean {
  if (!error || typeof error !== "object") return false;
  const candidate = error as { code?: string; message?: string };
  const code = candidate.code ?? "";
  const message = (candidate.message ?? "").toLowerCase();
  return (
    code === "42P01" ||
    code === "PGRST205" ||
    message.includes("does not exist") ||
    message.includes("could not find the table")
  );
}

export async function hasActiveResearchRun(projectId: string): Promise<boolean> {
  if (!isValidProjectId(projectId)) return false;

  const supabase = await createServerSupabaseClient();
  const user = await requireSessionUser();

  const { data: project } = await supabase
    .from("projects")
    .select("id")
    .eq("id", projectId.trim())
    .eq("user_id", user.id)
    .maybeSingle();

  if (!project) return false;

  const { data, error } = await supabase
    .from("research_runs")
    .select("id")
    .eq("project_id", projectId.trim())
    .in("status", ["queued", "running"])
    .limit(1);

  if (error) {
    throw error;
  }

  return Array.isArray(data) && data.length > 0;
}

export async function listResearchRunsByProject(
  projectId: string,
  limit = 20
): Promise<ResearchRunWithDetails[]> {
  if (!isValidProjectId(projectId)) return [];

  const supabase = await createServerSupabaseClient();
  const user = await requireSessionUser();

  const { data: project, error: projError } = await supabase
    .from("projects")
    .select("id")
    .eq("id", projectId.trim())
    .eq("user_id", user.id)
    .maybeSingle();

  if (projError) throw projError;
  if (!project) return [];

  const { data: runs, error: runsError } = await supabase
    .from("research_runs")
    .select("*")
    .eq("project_id", projectId.trim())
    .order("created_at", { ascending: false })
    .limit(limit);

  if (runsError) throw runsError;
  const runRows = (runs ?? []) as ResearchRunRecord[];
  if (runRows.length === 0) return [];

  const runIds = runRows.map((run) => run.id);

  const [outputsResult, reportsResult] = await Promise.all([
    supabase
      .from("agent_outputs")
      .select("*")
      .in("research_run_id", runIds)
      .order("created_at", { ascending: true }),
    supabase
      .from("reports")
      .select("id, research_run_id")
      .in("research_run_id", runIds),
  ]);

  if (outputsResult.error) throw outputsResult.error;
  if (reportsResult.error) throw reportsResult.error;

  const outputsByRun = new Map<string, AgentOutputRecord[]>();
  for (const output of (outputsResult.data ?? []) as AgentOutputRecord[]) {
    const existing = outputsByRun.get(output.research_run_id) ?? [];
    existing.push(output);
    outputsByRun.set(output.research_run_id, existing);
  }

  const reportByRun = new Map<string, string>();
  for (const rep of (reportsResult.data ?? []) as Array<{
    id: string;
    research_run_id: string;
  }>) {
    reportByRun.set(rep.research_run_id, rep.id);
  }

  return runRows.map((run) => ({
    ...run,
    agentOutputs: outputsByRun.get(run.id) ?? [],
    reportId: reportByRun.get(run.id) ?? null,
  }));
}

export async function getResearchRunById(
  projectId: string,
  runId: string
): Promise<{
  run: ResearchRunRecord;
  agentOutputs: AgentOutputRecord[];
  sources: SourceRecord[];
  reportId: string | null;
} | null> {
  if (!isValidProjectId(projectId) || !isValidProjectId(runId)) return null;

  const supabase = await createServerSupabaseClient();
  const user = await requireSessionUser();

  const { data: project, error: projError } = await supabase
    .from("projects")
    .select("id")
    .eq("id", projectId.trim())
    .eq("user_id", user.id)
    .maybeSingle();

  if (projError) throw projError;
  if (!project) return null;

  const { data: run, error: runError } = await supabase
    .from("research_runs")
    .select("*")
    .eq("id", runId.trim())
    .eq("project_id", projectId.trim())
    .maybeSingle();

  if (runError) throw runError;
  if (!run) return null;

  const [outputsRes, sourcesRes, reportRes] = await Promise.all([
    supabase
      .from("agent_outputs")
      .select("*")
      .eq("research_run_id", runId.trim())
      .order("created_at", { ascending: true }),
    supabase
      .from("sources")
      .select("*")
      .eq("research_run_id", runId.trim())
      .order("created_at", { ascending: true }),
    supabase
      .from("reports")
      .select("id")
      .eq("research_run_id", runId.trim())
      .maybeSingle(),
  ]);

  if (outputsRes.error) throw outputsRes.error;
  if (sourcesRes.error) throw sourcesRes.error;
  if (reportRes.error) throw reportRes.error;

  return {
    run: run as ResearchRunRecord,
    agentOutputs: (outputsRes.data ?? []) as AgentOutputRecord[],
    sources: (sourcesRes.data ?? []) as SourceRecord[],
    reportId: (reportRes.data as { id: string } | null)?.id ?? null,
  };
}

export async function listAllUserReports(limit = 50): Promise<ReportListItem[]> {
  const supabase = await createServerSupabaseClient();
  const user = await requireSessionUser();

  const { data: projects, error: projError } = await supabase
    .from("projects")
    .select("id, project_name, industry")
    .eq("user_id", user.id);

  if (projError) throw projError;
  const projectRows = (projects ?? []) as Array<{
    id: string;
    project_name: string;
    industry: string | null;
  }>;
  if (projectRows.length === 0) return [];

  const projectMap = new Map(projectRows.map((p) => [p.id, p]));
  const projectIds = projectRows.map((p) => p.id);

  const { data: reports, error: repError } = await supabase
    .from("reports")
    .select("*")
    .in("project_id", projectIds)
    .order("created_at", { ascending: false })
    .limit(limit);

  if (repError) throw repError;
  const reportRows = (reports ?? []) as ReportRecord[];
  if (reportRows.length === 0) return [];

  const runIds = reportRows.map((r) => r.research_run_id);
  const { data: runs, error: runError } = await supabase
    .from("research_runs")
    .select("id, status")
    .in("id", runIds);

  if (runError) throw runError;
  const runStatusMap = new Map(
    ((runs ?? []) as Array<{ id: string; status: ResearchRunRecord["status"] }>).map(
      (r) => [r.id, r.status]
    )
  );

  return reportRows.map((report) => {
    const project = projectMap.get(report.project_id);
    return {
      id: report.id,
      researchRunId: report.research_run_id,
      projectId: report.project_id,
      projectName: project?.project_name ?? "Untitled Project",
      projectIndustry: project?.industry ?? null,
      title: report.title,
      summary: report.summary,
      createdAt: report.created_at,
      updatedAt: report.updated_at,
      runStatus: runStatusMap.get(report.research_run_id) ?? null,
    };
  });
}

export async function getReportViewById(
  reportId: string
): Promise<FullReportView | null> {
  if (!isValidProjectId(reportId)) return null;

  const supabase = await createServerSupabaseClient();
  const user = await requireSessionUser();

  const { data: report, error: repError } = await supabase
    .from("reports")
    .select("*")
    .eq("id", reportId.trim())
    .maybeSingle();

  if (repError) throw repError;
  if (!report) return null;

  const reportRow = report as ReportRecord;

  const { data: project, error: projError } = await supabase
    .from("projects")
    .select("id, project_name, industry, project_type, project_stage, short_description, user_id")
    .eq("id", reportRow.project_id)
    .eq("user_id", user.id)
    .maybeSingle();

  if (projError) throw projError;
  if (!project) return null;

  const [runRes, outputsRes, sourcesRes] = await Promise.all([
    supabase
      .from("research_runs")
      .select("*")
      .eq("id", reportRow.research_run_id)
      .maybeSingle(),
    supabase
      .from("agent_outputs")
      .select("*")
      .eq("research_run_id", reportRow.research_run_id)
      .order("created_at", { ascending: true }),
    supabase
      .from("sources")
      .select("*")
      .eq("research_run_id", reportRow.research_run_id)
      .order("created_at", { ascending: true }),
  ]);

  if (runRes.error) throw runRes.error;
  if (outputsRes.error) throw outputsRes.error;
  if (sourcesRes.error) throw sourcesRes.error;

  const proj = project as {
    id: string;
    project_name: string;
    industry: string | null;
    project_type: string;
    project_stage: string;
    short_description: string;
  };

  return {
    report: reportRow,
    project: {
      id: proj.id,
      name: proj.project_name,
      industry: proj.industry,
      projectType: proj.project_type,
      projectStage: proj.project_stage,
      shortDescription: proj.short_description,
    },
    run: (runRes.data as ResearchRunRecord | null) ?? null,
    agentOutputs: (outputsRes.data ?? []) as AgentOutputRecord[],
    sources: (sourcesRes.data ?? []) as SourceRecord[],
  };
}

export async function getLatestAgentOutputsForUser(): Promise<{
  projectId: string;
  projectName: string;
  run: ResearchRunRecord;
  agentOutputs: AgentOutputRecord[];
} | null> {
  const supabase = await createServerSupabaseClient();
  const user = await requireSessionUser();

  const { data: projects, error: projError } = await supabase
    .from("projects")
    .select("id, project_name")
    .eq("user_id", user.id);

  if (projError) throw projError;
  const projectRows = (projects ?? []) as Array<{ id: string; project_name: string }>;
  if (projectRows.length === 0) return null;

  const projectMap = new Map(projectRows.map((p) => [p.id, p.project_name]));

  const { data: run, error: runError } = await supabase
    .from("research_runs")
    .select("*")
    .in(
      "project_id",
      projectRows.map((p) => p.id)
    )
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (runError) throw runError;
  if (!run) return null;

  const runRow = run as ResearchRunRecord;
  const { data: outputs, error: outError } = await supabase
    .from("agent_outputs")
    .select("*")
    .eq("research_run_id", runRow.id)
    .order("created_at", { ascending: true });

  if (outError) throw outError;

  return {
    projectId: runRow.project_id,
    projectName: projectMap.get(runRow.project_id) ?? "Project",
    run: runRow,
    agentOutputs: (outputs ?? []) as AgentOutputRecord[],
  };
}
