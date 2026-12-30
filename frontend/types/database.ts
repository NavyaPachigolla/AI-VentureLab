export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

export type JsonObject = { [key: string]: Json | undefined };

export type ResearchRunStatus = "queued" | "running" | "completed" | "failed";

export type ResearchAgentName =
  | "research_coordinator"
  | "project_existence"
  | "competitor_analysis"
  | "user_feedback"
  | "innovation"
  | "report_generation";

export type AgentOutputStatus = "queued" | "running" | "completed" | "failed";

export type ResearchSourceType =
  | "google_search"
  | "github"
  | "product_hunt"
  | "reddit"
  | "research_paper"
  | "web"
  | "other";

export type Database = {
  public: {
    Tables: {
      projects: {
        Row: {
          id: string;
          user_id: string | null;
          project_name: string;
          project_type: string;
          industry: string | null;
          short_description: string;
          problem_statement: string;
          solution_idea: string;
          current_alternative: string | null;
          primary_target_users: string;
          user_types: string[];
          target_geography: string | null;
          research_goals: string[];
          project_stage: string;
          known_competitors: string | null;
          technologies_considered: string | null;
          additional_notes: string | null;
          status: "Draft" | "Analyzing" | "Completed";
          validation_score: number | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          project_name: string;
          project_type: string;
          industry?: string | null;
          short_description: string;
          problem_statement: string;
          solution_idea: string;
          current_alternative?: string | null;
          primary_target_users: string;
          user_types?: string[];
          target_geography?: string | null;
          research_goals?: string[];
          project_stage: string;
          known_competitors?: string | null;
          technologies_considered?: string | null;
          additional_notes?: string | null;
          status?: "Draft" | "Analyzing" | "Completed";
          validation_score?: number | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          user_id?: string | null;
          project_name?: string;
          project_type?: string;
          industry?: string | null;
          short_description?: string;
          problem_statement?: string;
          solution_idea?: string;
          current_alternative?: string | null;
          primary_target_users?: string;
          user_types?: string[];
          target_geography?: string | null;
          research_goals?: string[];
          project_stage?: string;
          known_competitors?: string | null;
          technologies_considered?: string | null;
          additional_notes?: string | null;
          status?: "Draft" | "Analyzing" | "Completed";
          validation_score?: number | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "projects_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
        ];
      };
      research_runs: {
        Row: {
          id: string;
          project_id: string;
          status: ResearchRunStatus;
          started_at: string | null;
          completed_at: string | null;
          error_message: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          project_id: string;
          status?: ResearchRunStatus;
          started_at?: string | null;
          completed_at?: string | null;
          error_message?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          project_id?: string;
          status?: ResearchRunStatus;
          started_at?: string | null;
          completed_at?: string | null;
          error_message?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "research_runs_project_id_fkey";
            columns: ["project_id"];
            isOneToOne: false;
            referencedRelation: "projects";
            referencedColumns: ["id"];
          },
        ];
      };
      agent_outputs: {
        Row: {
          id: string;
          research_run_id: string;
          agent_name: ResearchAgentName;
          status: AgentOutputStatus;
          output: JsonObject;
          error_message: string | null;
          started_at: string | null;
          completed_at: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          research_run_id: string;
          agent_name: ResearchAgentName;
          status?: AgentOutputStatus;
          output?: JsonObject;
          error_message?: string | null;
          started_at?: string | null;
          completed_at?: string | null;
          created_at?: string;
        };
        Update: {
          id?: string;
          research_run_id?: string;
          agent_name?: ResearchAgentName;
          status?: AgentOutputStatus;
          output?: JsonObject;
          error_message?: string | null;
          started_at?: string | null;
          completed_at?: string | null;
          created_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "agent_outputs_research_run_id_fkey";
            columns: ["research_run_id"];
            isOneToOne: false;
            referencedRelation: "research_runs";
            referencedColumns: ["id"];
          },
        ];
      };
      sources: {
        Row: {
          id: string;
          research_run_id: string;
          source_type: ResearchSourceType;
          title: string;
          url: string;
          description: string | null;
          published_at: string | null;
          metadata: JsonObject;
          created_at: string;
        };
        Insert: {
          id?: string;
          research_run_id: string;
          source_type: ResearchSourceType;
          title: string;
          url: string;
          description?: string | null;
          published_at?: string | null;
          metadata?: JsonObject;
          created_at?: string;
        };
        Update: {
          id?: string;
          research_run_id?: string;
          source_type?: ResearchSourceType;
          title?: string;
          url?: string;
          description?: string | null;
          published_at?: string | null;
          metadata?: JsonObject;
          created_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "sources_research_run_id_fkey";
            columns: ["research_run_id"];
            isOneToOne: false;
            referencedRelation: "research_runs";
            referencedColumns: ["id"];
          },
        ];
      };
      reports: {
        Row: {
          id: string;
          research_run_id: string;
          project_id: string;
          title: string;
          content: JsonObject;
          summary: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          research_run_id: string;
          project_id: string;
          title: string;
          content?: JsonObject;
          summary?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          research_run_id?: string;
          project_id?: string;
          title?: string;
          content?: JsonObject;
          summary?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "reports_project_id_fkey";
            columns: ["project_id"];
            isOneToOne: false;
            referencedRelation: "projects";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "reports_research_run_project_fkey";
            columns: ["research_run_id", "project_id"];
            isOneToOne: true;
            referencedRelation: "research_runs";
            referencedColumns: ["id", "project_id"];
          },
        ];
      };
    };
    Views: Record<string, never>;
    Functions: Record<string, never>;
    Enums: Record<string, never>;
    CompositeTypes: Record<string, never>;
  };
};

export type ProjectRecord = Database["public"]["Tables"]["projects"]["Row"];
export type ProjectInsert = Database["public"]["Tables"]["projects"]["Insert"];
export type ProjectUpdate = Database["public"]["Tables"]["projects"]["Update"];

export type ResearchRunRecord =
  Database["public"]["Tables"]["research_runs"]["Row"];
export type ResearchRunInsert =
  Database["public"]["Tables"]["research_runs"]["Insert"];
export type ResearchRunUpdate =
  Database["public"]["Tables"]["research_runs"]["Update"];

export type AgentOutputRecord =
  Database["public"]["Tables"]["agent_outputs"]["Row"];
export type AgentOutputInsert =
  Database["public"]["Tables"]["agent_outputs"]["Insert"];
export type AgentOutputUpdate =
  Database["public"]["Tables"]["agent_outputs"]["Update"];

export type SourceRecord = Database["public"]["Tables"]["sources"]["Row"];
export type SourceInsert = Database["public"]["Tables"]["sources"]["Insert"];
export type SourceUpdate = Database["public"]["Tables"]["sources"]["Update"];

export type ReportRecord = Database["public"]["Tables"]["reports"]["Row"];
export type ReportInsert = Database["public"]["Tables"]["reports"]["Insert"];
export type ReportUpdate = Database["public"]["Tables"]["reports"]["Update"];
