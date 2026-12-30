-- AI VentureLab: research database schema (Phase 8)
-- Creates research_runs, agent_outputs, sources, and reports tables with
-- strict foreign keys, constraints, indexes, updated_at triggers, and
-- user-scoped Row Level Security (RLS) enforced through public.projects.user_id.
--
-- Does NOT modify existing public.projects rows or Phase 7 policies.

CREATE OR REPLACE FUNCTION public.set_research_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

-- ---------------------------------------------------------------------------
-- 1. research_runs
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.research_runs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id UUID NOT NULL,
  status TEXT NOT NULL DEFAULT 'queued',
  started_at TIMESTAMPTZ NULL,
  completed_at TIMESTAMPTZ NULL,
  error_message TEXT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT research_runs_project_id_fkey
    FOREIGN KEY (project_id)
    REFERENCES public.projects (id)
    ON DELETE CASCADE,
  CONSTRAINT research_runs_id_project_id_key
    UNIQUE (id, project_id),
  CONSTRAINT research_runs_status_check
    CHECK (status IN ('queued', 'running', 'completed', 'failed')),
  CONSTRAINT research_runs_timestamps_check
    CHECK (completed_at IS NULL OR started_at IS NULL OR completed_at >= started_at)
);

COMMENT ON TABLE public.research_runs IS 'Tracks each automated research execution for a project.';
COMMENT ON COLUMN public.research_runs.project_id IS 'Owning project (public.projects.id).';
COMMENT ON COLUMN public.research_runs.status IS 'Run lifecycle status: queued, running, completed, or failed.';

CREATE INDEX IF NOT EXISTS research_runs_project_id_idx
  ON public.research_runs (project_id);

CREATE INDEX IF NOT EXISTS research_runs_project_created_at_idx
  ON public.research_runs (project_id, created_at DESC);

CREATE INDEX IF NOT EXISTS research_runs_status_idx
  ON public.research_runs (status);

DROP TRIGGER IF EXISTS research_runs_set_updated_at ON public.research_runs;

CREATE TRIGGER research_runs_set_updated_at
  BEFORE UPDATE ON public.research_runs
  FOR EACH ROW
  EXECUTE FUNCTION public.set_research_updated_at();

-- ---------------------------------------------------------------------------
-- 2. agent_outputs
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.agent_outputs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  research_run_id UUID NOT NULL,
  agent_name TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'queued',
  output JSONB NOT NULL DEFAULT '{}'::jsonb,
  error_message TEXT NULL,
  started_at TIMESTAMPTZ NULL,
  completed_at TIMESTAMPTZ NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT agent_outputs_research_run_id_fkey
    FOREIGN KEY (research_run_id)
    REFERENCES public.research_runs (id)
    ON DELETE CASCADE,
  CONSTRAINT agent_outputs_run_agent_key
    UNIQUE (research_run_id, agent_name),
  CONSTRAINT agent_outputs_agent_name_check
    CHECK (
      agent_name IN (
        'research_coordinator',
        'project_existence',
        'competitor_analysis',
        'user_feedback',
        'innovation',
        'report_generation'
      )
    ),
  CONSTRAINT agent_outputs_status_check
    CHECK (status IN ('queued', 'running', 'completed', 'failed')),
  CONSTRAINT agent_outputs_output_object_check
    CHECK (jsonb_typeof(output) = 'object'),
  CONSTRAINT agent_outputs_timestamps_check
    CHECK (completed_at IS NULL OR started_at IS NULL OR completed_at >= started_at)
);

COMMENT ON TABLE public.agent_outputs IS 'Structured JSON output and execution status per agent for a research run.';
COMMENT ON COLUMN public.agent_outputs.agent_name IS 'Canonical AI VentureLab agent identifier.';
COMMENT ON COLUMN public.agent_outputs.output IS 'Structured JSON object returned by the agent.';

CREATE INDEX IF NOT EXISTS agent_outputs_research_run_id_idx
  ON public.agent_outputs (research_run_id);

CREATE INDEX IF NOT EXISTS agent_outputs_status_idx
  ON public.agent_outputs (status);

CREATE INDEX IF NOT EXISTS agent_outputs_agent_name_idx
  ON public.agent_outputs (agent_name);

-- ---------------------------------------------------------------------------
-- 3. sources
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.sources (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  research_run_id UUID NOT NULL,
  source_type TEXT NOT NULL,
  title TEXT NOT NULL,
  url TEXT NOT NULL,
  description TEXT NULL,
  published_at TIMESTAMPTZ NULL,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT sources_research_run_id_fkey
    FOREIGN KEY (research_run_id)
    REFERENCES public.research_runs (id)
    ON DELETE CASCADE,
  CONSTRAINT sources_run_url_key
    UNIQUE (research_run_id, url),
  CONSTRAINT sources_source_type_check
    CHECK (
      source_type IN (
        'google_search',
        'github',
        'product_hunt',
        'reddit',
        'research_paper',
        'web',
        'other'
      )
    ),
  CONSTRAINT sources_title_nonempty_check
    CHECK (char_length(btrim(title)) > 0),
  CONSTRAINT sources_url_check
    CHECK (char_length(url) <= 2048 AND url ~* '^https?://'),
  CONSTRAINT sources_metadata_object_check
    CHECK (jsonb_typeof(metadata) = 'object')
);

COMMENT ON TABLE public.sources IS 'External evidence sources and citations collected during a research run.';
COMMENT ON COLUMN public.sources.source_type IS 'Source provider category (google_search, github, product_hunt, reddit, research_paper, web, other).';
COMMENT ON COLUMN public.sources.metadata IS 'Provider-specific structured metadata (e.g., stars, upvotes, authors).';

CREATE INDEX IF NOT EXISTS sources_research_run_id_idx
  ON public.sources (research_run_id);

CREATE INDEX IF NOT EXISTS sources_source_type_idx
  ON public.sources (source_type);

CREATE INDEX IF NOT EXISTS sources_run_source_type_idx
  ON public.sources (research_run_id, source_type);

-- ---------------------------------------------------------------------------
-- 4. reports
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.reports (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  research_run_id UUID NOT NULL,
  project_id UUID NOT NULL,
  title TEXT NOT NULL,
  content JSONB NOT NULL DEFAULT '{}'::jsonb,
  summary TEXT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT reports_research_run_id_key
    UNIQUE (research_run_id),
  CONSTRAINT reports_project_id_fkey
    FOREIGN KEY (project_id)
    REFERENCES public.projects (id)
    ON DELETE CASCADE,
  CONSTRAINT reports_research_run_project_fkey
    FOREIGN KEY (research_run_id, project_id)
    REFERENCES public.research_runs (id, project_id)
    ON DELETE CASCADE,
  CONSTRAINT reports_title_nonempty_check
    CHECK (char_length(btrim(title)) > 0),
  CONSTRAINT reports_content_object_check
    CHECK (jsonb_typeof(content) = 'object')
);

COMMENT ON TABLE public.reports IS 'Final synthesized research report produced for a completed research run.';
COMMENT ON COLUMN public.reports.content IS 'Structured JSON report sections, scores, recommendations, and citation references.';

CREATE INDEX IF NOT EXISTS reports_project_id_idx
  ON public.reports (project_id);

CREATE INDEX IF NOT EXISTS reports_project_created_at_idx
  ON public.reports (project_id, created_at DESC);

DROP TRIGGER IF EXISTS reports_set_updated_at ON public.reports;

CREATE TRIGGER reports_set_updated_at
  BEFORE UPDATE ON public.reports
  FOR EACH ROW
  EXECUTE FUNCTION public.set_research_updated_at();

-- ---------------------------------------------------------------------------
-- Row Level Security (RLS) & Grants
-- Ownership is strictly derived through public.projects.user_id = auth.uid().
-- No anon or public policies are created.
-- ---------------------------------------------------------------------------

ALTER TABLE public.research_runs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.agent_outputs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sources ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.reports ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.research_runs FROM anon;
REVOKE ALL ON TABLE public.agent_outputs FROM anon;
REVOKE ALL ON TABLE public.sources FROM anon;
REVOKE ALL ON TABLE public.reports FROM anon;

GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.research_runs TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.agent_outputs TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.sources TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.reports TO authenticated;

-- research_runs policies
DROP POLICY IF EXISTS "research_runs_select_own" ON public.research_runs;
DROP POLICY IF EXISTS "research_runs_insert_own" ON public.research_runs;
DROP POLICY IF EXISTS "research_runs_update_own" ON public.research_runs;
DROP POLICY IF EXISTS "research_runs_delete_own" ON public.research_runs;

CREATE POLICY "research_runs_select_own"
  ON public.research_runs
  FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.projects p
      WHERE p.id = research_runs.project_id
        AND p.user_id = auth.uid()
    )
  );

CREATE POLICY "research_runs_insert_own"
  ON public.research_runs
  FOR INSERT
  TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1
      FROM public.projects p
      WHERE p.id = research_runs.project_id
        AND p.user_id = auth.uid()
    )
  );

CREATE POLICY "research_runs_update_own"
  ON public.research_runs
  FOR UPDATE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.projects p
      WHERE p.id = research_runs.project_id
        AND p.user_id = auth.uid()
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1
      FROM public.projects p
      WHERE p.id = research_runs.project_id
        AND p.user_id = auth.uid()
    )
  );

CREATE POLICY "research_runs_delete_own"
  ON public.research_runs
  FOR DELETE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.projects p
      WHERE p.id = research_runs.project_id
        AND p.user_id = auth.uid()
    )
  );

-- agent_outputs policies
DROP POLICY IF EXISTS "agent_outputs_select_own" ON public.agent_outputs;
DROP POLICY IF EXISTS "agent_outputs_insert_own" ON public.agent_outputs;
DROP POLICY IF EXISTS "agent_outputs_update_own" ON public.agent_outputs;
DROP POLICY IF EXISTS "agent_outputs_delete_own" ON public.agent_outputs;

CREATE POLICY "agent_outputs_select_own"
  ON public.agent_outputs
  FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.research_runs rr
      JOIN public.projects p ON p.id = rr.project_id
      WHERE rr.id = agent_outputs.research_run_id
        AND p.user_id = auth.uid()
    )
  );

CREATE POLICY "agent_outputs_insert_own"
  ON public.agent_outputs
  FOR INSERT
  TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1
      FROM public.research_runs rr
      JOIN public.projects p ON p.id = rr.project_id
      WHERE rr.id = agent_outputs.research_run_id
        AND p.user_id = auth.uid()
    )
  );

CREATE POLICY "agent_outputs_update_own"
  ON public.agent_outputs
  FOR UPDATE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.research_runs rr
      JOIN public.projects p ON p.id = rr.project_id
      WHERE rr.id = agent_outputs.research_run_id
        AND p.user_id = auth.uid()
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1
      FROM public.research_runs rr
      JOIN public.projects p ON p.id = rr.project_id
      WHERE rr.id = agent_outputs.research_run_id
        AND p.user_id = auth.uid()
    )
  );

CREATE POLICY "agent_outputs_delete_own"
  ON public.agent_outputs
  FOR DELETE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.research_runs rr
      JOIN public.projects p ON p.id = rr.project_id
      WHERE rr.id = agent_outputs.research_run_id
        AND p.user_id = auth.uid()
    )
  );

-- sources policies
DROP POLICY IF EXISTS "sources_select_own" ON public.sources;
DROP POLICY IF EXISTS "sources_insert_own" ON public.sources;
DROP POLICY IF EXISTS "sources_update_own" ON public.sources;
DROP POLICY IF EXISTS "sources_delete_own" ON public.sources;

CREATE POLICY "sources_select_own"
  ON public.sources
  FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.research_runs rr
      JOIN public.projects p ON p.id = rr.project_id
      WHERE rr.id = sources.research_run_id
        AND p.user_id = auth.uid()
    )
  );

CREATE POLICY "sources_insert_own"
  ON public.sources
  FOR INSERT
  TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1
      FROM public.research_runs rr
      JOIN public.projects p ON p.id = rr.project_id
      WHERE rr.id = sources.research_run_id
        AND p.user_id = auth.uid()
    )
  );

CREATE POLICY "sources_update_own"
  ON public.sources
  FOR UPDATE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.research_runs rr
      JOIN public.projects p ON p.id = rr.project_id
      WHERE rr.id = sources.research_run_id
        AND p.user_id = auth.uid()
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1
      FROM public.research_runs rr
      JOIN public.projects p ON p.id = rr.project_id
      WHERE rr.id = sources.research_run_id
        AND p.user_id = auth.uid()
    )
  );

CREATE POLICY "sources_delete_own"
  ON public.sources
  FOR DELETE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.research_runs rr
      JOIN public.projects p ON p.id = rr.project_id
      WHERE rr.id = sources.research_run_id
        AND p.user_id = auth.uid()
    )
  );

-- reports policies
DROP POLICY IF EXISTS "reports_select_own" ON public.reports;
DROP POLICY IF EXISTS "reports_insert_own" ON public.reports;
DROP POLICY IF EXISTS "reports_update_own" ON public.reports;
DROP POLICY IF EXISTS "reports_delete_own" ON public.reports;

CREATE POLICY "reports_select_own"
  ON public.reports
  FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.research_runs rr
      JOIN public.projects p ON p.id = rr.project_id
      WHERE rr.id = reports.research_run_id
        AND rr.project_id = reports.project_id
        AND p.user_id = auth.uid()
    )
  );

CREATE POLICY "reports_insert_own"
  ON public.reports
  FOR INSERT
  TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1
      FROM public.research_runs rr
      JOIN public.projects p ON p.id = rr.project_id
      WHERE rr.id = reports.research_run_id
        AND rr.project_id = reports.project_id
        AND p.user_id = auth.uid()
    )
  );

CREATE POLICY "reports_update_own"
  ON public.reports
  FOR UPDATE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.research_runs rr
      JOIN public.projects p ON p.id = rr.project_id
      WHERE rr.id = reports.research_run_id
        AND rr.project_id = reports.project_id
        AND p.user_id = auth.uid()
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1
      FROM public.research_runs rr
      JOIN public.projects p ON p.id = rr.project_id
      WHERE rr.id = reports.research_run_id
        AND rr.project_id = reports.project_id
        AND p.user_id = auth.uid()
    )
  );

CREATE POLICY "reports_delete_own"
  ON public.reports
  FOR DELETE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.research_runs rr
      JOIN public.projects p ON p.id = rr.project_id
      WHERE rr.id = reports.research_run_id
        AND rr.project_id = reports.project_id
        AND p.user_id = auth.uid()
    )
  );

-- Rollback (run manually only if needed — drops Phase 8 research tables):
-- DROP TABLE IF EXISTS public.reports;
-- DROP TABLE IF EXISTS public.sources;
-- DROP TABLE IF EXISTS public.agent_outputs;
-- DROP TABLE IF EXISTS public.research_runs;
-- DROP FUNCTION IF EXISTS public.set_research_updated_at();
