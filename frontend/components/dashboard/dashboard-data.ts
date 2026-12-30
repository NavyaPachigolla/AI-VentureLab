import type { LucideIcon } from "lucide-react";
import {
  BarChart3,
  FileText,
  FolderKanban,
  Settings,
  Sparkles,
} from "lucide-react";

export type ProjectStatus = "Completed" | "Analyzing" | "Draft";

export type AgentStatus = "Not Started" | "Completed" | "Analyzing" | "Queued";

export type Project = {
  id: string;
  name: string;
  description: string;
  industry?: string | null;
  projectType?: string;
  projectStage?: string;
  status: ProjectStatus;
  validationScore: number | null;
  createdAt?: string;
  updatedAt?: string;
  lastUpdated: string;
};

export type NavItem = {
  label: string;
  href: string;
  icon: LucideIcon;
  match: string;
  exact?: boolean;
  excludePrefix?: string;
};

export const sidebarNavItems: NavItem[] = [
  {
    label: "Overview",
    href: "/dashboard",
    icon: BarChart3,
    match: "/dashboard",
    exact: true,
  },
  {
    label: "Projects",
    href: "/dashboard/projects",
    icon: FolderKanban,
    match: "/dashboard/projects",
    excludePrefix: "/dashboard/projects/new",
  },
  {
    label: "New Analysis",
    href: "/dashboard/projects/new",
    icon: Sparkles,
    match: "/dashboard/projects/new",
  },
  {
    label: "Reports",
    href: "/dashboard/reports",
    icon: FileText,
    match: "/dashboard/reports",
  },
];

export const sidebarSecondaryNav: NavItem[] = [
  {
    label: "Settings",
    href: "/dashboard/settings",
    icon: Settings,
    match: "/dashboard/settings",
  },
];
