import { requireSessionUser } from "@/lib/auth/session";
import type { Project } from "@/components/dashboard/dashboard-data";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import {
  mapFormDataToProjectInsert,
  mapFormDataToProjectUpdate,
  mapProjectRecordToDashboardProject,
} from "@/lib/projects/map-project";
import { isValidProjectId } from "@/lib/projects/validate-project-payload";
import type { ProjectFormData } from "@/types/project";
import type { ProjectRecord } from "@/types/database";

export async function listProjectRecords(limit = 100): Promise<ProjectRecord[]> {
  const supabase = await createServerSupabaseClient();
  const user = await requireSessionUser();

  const { data, error } = await supabase
    .from("projects")
    .select("*")
    .eq("user_id", user.id)
    .order("updated_at", { ascending: false })
    .limit(limit);

  if (error) {
    throw error;
  }

  return (data || []) as ProjectRecord[];
}

export async function listProjects(limit = 20): Promise<Project[]> {
  const records = await listProjectRecords(limit);
  return records.map(mapProjectRecordToDashboardProject);
}

export async function getProjectById(
  id: string
): Promise<ProjectRecord | null> {
  const supabase = await createServerSupabaseClient();
  const user = await requireSessionUser();

  if (!isValidProjectId(id)) {
    return null;
  }

  const { data, error } = await supabase
    .from("projects")
    .select("*")
    .eq("id", id.trim())
    .eq("user_id", user.id)
    .maybeSingle();

  if (error) {
    throw error;
  }

  return (data as ProjectRecord | null) ?? null;
}

export async function createProject(
  formData: ProjectFormData
): Promise<ProjectRecord> {
  const supabase = await createServerSupabaseClient();
  const user = await requireSessionUser();
  const insertPayload = mapFormDataToProjectInsert(formData, user.id);

  const { data, error } = await supabase
    .from("projects")
    .insert(insertPayload)
    .select("*")
    .single();

  if (error) {
    throw error;
  }

  return data as ProjectRecord;
}

export async function updateProject(
  id: string,
  formData: ProjectFormData
): Promise<ProjectRecord | null> {
  const supabase = await createServerSupabaseClient();
  const user = await requireSessionUser();

  if (!isValidProjectId(id)) {
    return null;
  }

  const updatePayload = mapFormDataToProjectUpdate(formData);

  const { data, error } = await supabase
    .from("projects")
    .update(updatePayload)
    .eq("id", id.trim())
    .eq("user_id", user.id)
    .select("*")
    .maybeSingle();

  if (error) {
    throw error;
  }

  return (data as ProjectRecord | null) ?? null;
}

export async function deleteProject(id: string): Promise<boolean> {
  const supabase = await createServerSupabaseClient();
  const user = await requireSessionUser();

  if (!isValidProjectId(id)) {
    return false;
  }

  const { data, error } = await supabase
    .from("projects")
    .delete()
    .eq("id", id.trim())
    .eq("user_id", user.id)
    .select("id")
    .maybeSingle();

  if (error) {
    throw error;
  }

  return Boolean(data);
}
