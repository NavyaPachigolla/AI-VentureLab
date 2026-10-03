-- AI VentureLab: project ownership (Phase 6)
-- Replaces Phase 5 public/interim access with authenticated, user-scoped RLS.
-- Existing rows are preserved. Legacy rows with NULL user_id remain in the table
-- but are no longer visible through application policies.

ALTER TABLE public.projects
  DROP CONSTRAINT IF EXISTS projects_user_id_fkey;

ALTER TABLE public.projects
  ADD CONSTRAINT projects_user_id_fkey
  FOREIGN KEY (user_id)
  REFERENCES auth.users (id)
  ON DELETE CASCADE;

COMMENT ON COLUMN public.projects.user_id IS 'Owning authenticated user (auth.users.id).';

DROP POLICY IF EXISTS "projects_insert_interim_phase5" ON public.projects;
DROP POLICY IF EXISTS "projects_select_interim_phase5" ON public.projects;
DROP POLICY IF EXISTS "projects_select_own" ON public.projects;
DROP POLICY IF EXISTS "projects_insert_own" ON public.projects;
DROP POLICY IF EXISTS "projects_update_own" ON public.projects;
DROP POLICY IF EXISTS "projects_delete_own" ON public.projects;

CREATE POLICY "projects_select_own"
  ON public.projects
  FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id);

CREATE POLICY "projects_insert_own"
  ON public.projects
  FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "projects_update_own"
  ON public.projects
  FOR UPDATE
  TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "projects_delete_own"
  ON public.projects
  FOR DELETE
  TO authenticated
  USING (auth.uid() = user_id);

REVOKE ALL ON TABLE public.projects FROM anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.projects TO authenticated;

-- Rollback (run manually if needed):
-- DROP POLICY IF EXISTS "projects_select_own" ON public.projects;
-- DROP POLICY IF EXISTS "projects_insert_own" ON public.projects;
-- DROP POLICY IF EXISTS "projects_update_own" ON public.projects;
-- DROP POLICY IF EXISTS "projects_delete_own" ON public.projects;
-- ALTER TABLE public.projects DROP CONSTRAINT IF EXISTS projects_user_id_fkey;
-- GRANT SELECT, INSERT ON TABLE public.projects TO anon, authenticated;
-- CREATE POLICY "projects_insert_interim_phase5"
--   ON public.projects FOR INSERT TO anon, authenticated
--   WITH CHECK (user_id IS NULL);
-- CREATE POLICY "projects_select_interim_phase5"
--   ON public.projects FOR SELECT TO anon, authenticated
--   USING (true);
