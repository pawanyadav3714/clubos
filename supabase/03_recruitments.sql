-- ============================================================================
-- CampusConnect — Module 03: Recruitment Management (03_recruitments.sql)
-- Prerequisites: 01_users_profiles.sql, 02_clubs_members.sql
-- Target: Supabase PostgreSQL 15+
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. Recruitments Table
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.recruitments (
  id                    UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  club_id               UUID NOT NULL REFERENCES public.clubs(id) ON DELETE CASCADE,
  title                 TEXT NOT NULL,
  description           TEXT,
  open_positions        TEXT[] NOT NULL DEFAULT '{}'::TEXT[],
  eligibility_criteria  TEXT,
  custom_questions      JSONB NOT NULL DEFAULT '[]'::JSONB,
  deadline              TIMESTAMPTZ NOT NULL,
  status                public.recruitment_status NOT NULL DEFAULT 'open',
  created_by            UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at            TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at            TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

DROP TRIGGER IF EXISTS trg_recruitments_updated_at ON public.recruitments;
CREATE TRIGGER trg_recruitments_updated_at
  BEFORE UPDATE ON public.recruitments
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_updated_at();

-- ----------------------------------------------------------------------------
-- 2. Recruitment Applications Table
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.recruitment_applications (
  id                       UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  recruitment_id           UUID NOT NULL REFERENCES public.recruitments(id) ON DELETE CASCADE,
  applicant_id             UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  preferred_position       TEXT NOT NULL,
  answers                  JSONB NOT NULL DEFAULT '{}'::JSONB,
  resume_or_portfolio_url  TEXT,
  status                   public.application_status NOT NULL DEFAULT 'applied',
  reviewer_notes           TEXT,
  applied_at               TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at               TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_recruitment_applications_drive_applicant UNIQUE (recruitment_id, applicant_id)
);

DROP TRIGGER IF EXISTS trg_recruitment_applications_updated_at ON public.recruitment_applications;
CREATE TRIGGER trg_recruitment_applications_updated_at
  BEFORE UPDATE ON public.recruitment_applications
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_updated_at();

-- ----------------------------------------------------------------------------
-- 3. Indexes
-- ----------------------------------------------------------------------------
CREATE INDEX IF NOT EXISTS idx_recruitments_club_status_deadline
  ON public.recruitments USING btree (club_id, status, deadline);

CREATE INDEX IF NOT EXISTS idx_recruitment_applications_recruitment_status
  ON public.recruitment_applications USING btree (recruitment_id, status);

CREATE INDEX IF NOT EXISTS idx_recruitment_applications_applicant_id
  ON public.recruitment_applications USING btree (applicant_id);

-- ----------------------------------------------------------------------------
-- 4. Helper Functions & Review Column Guard Trigger
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.is_recruitment_club_admin(target_recruitment_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.recruitments r
    WHERE r.id = target_recruitment_id
      AND public.is_club_admin(r.club_id)
  );
$$;

CREATE OR REPLACE FUNCTION public.is_recruitment_open_for_application(target_recruitment_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.recruitments r
    WHERE r.id = target_recruitment_id
      AND r.status = 'open'
      AND r.deadline > NOW()
  );
$$;

REVOKE ALL ON FUNCTION public.is_recruitment_club_admin(UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.is_recruitment_club_admin(UUID) TO authenticated;

REVOKE ALL ON FUNCTION public.is_recruitment_open_for_application(UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.is_recruitment_open_for_application(UUID) TO authenticated;

-- Restrict club admin updates on applications to review fields (status, reviewer_notes)
CREATE OR REPLACE FUNCTION public.guard_recruitment_application_update()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF auth.uid() IS NOT NULL THEN
    IF NEW.recruitment_id IS DISTINCT FROM OLD.recruitment_id
       OR NEW.applicant_id IS DISTINCT FROM OLD.applicant_id
       OR NEW.preferred_position IS DISTINCT FROM OLD.preferred_position
       OR NEW.answers IS DISTINCT FROM OLD.answers
       OR NEW.resume_or_portfolio_url IS DISTINCT FROM OLD.resume_or_portfolio_url
       OR NEW.applied_at IS DISTINCT FROM OLD.applied_at THEN
      RAISE EXCEPTION 'Only status and reviewer_notes may be updated during application review';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_recruitment_applications_guard_update ON public.recruitment_applications;
CREATE TRIGGER trg_recruitment_applications_guard_update
  BEFORE UPDATE ON public.recruitment_applications
  FOR EACH ROW
  EXECUTE FUNCTION public.guard_recruitment_application_update();

-- ----------------------------------------------------------------------------
-- 5. Row Level Security (RLS)
-- ----------------------------------------------------------------------------

-- 5a. RLS on public.recruitments
ALTER TABLE public.recruitments ENABLE ROW LEVEL SECURITY;

-- Authenticated users can view open/closed recruitments; club admins can also view drafts for their club
DROP POLICY IF EXISTS "recruitments_select_policy" ON public.recruitments;
CREATE POLICY "recruitments_select_policy"
  ON public.recruitments
  FOR SELECT
  TO authenticated
  USING (
    status IN ('open', 'closed')
    OR public.is_club_admin(club_id)
  );

DROP POLICY IF EXISTS "recruitments_insert_club_admin" ON public.recruitments;
CREATE POLICY "recruitments_insert_club_admin"
  ON public.recruitments
  FOR INSERT
  TO authenticated
  WITH CHECK (public.is_club_admin(club_id));

DROP POLICY IF EXISTS "recruitments_update_club_admin" ON public.recruitments;
CREATE POLICY "recruitments_update_club_admin"
  ON public.recruitments
  FOR UPDATE
  TO authenticated
  USING (public.is_club_admin(club_id))
  WITH CHECK (public.is_club_admin(club_id));

DROP POLICY IF EXISTS "recruitments_delete_club_admin" ON public.recruitments;
CREATE POLICY "recruitments_delete_club_admin"
  ON public.recruitments
  FOR DELETE
  TO authenticated
  USING (public.is_club_admin(club_id));

-- 5b. RLS on public.recruitment_applications
ALTER TABLE public.recruitment_applications ENABLE ROW LEVEL SECURITY;

-- Applicants can view their own applications; club admins of the parent recruitment's club can view all
DROP POLICY IF EXISTS "recruitment_applications_select_policy" ON public.recruitment_applications;
CREATE POLICY "recruitment_applications_select_policy"
  ON public.recruitment_applications
  FOR SELECT
  TO authenticated
  USING (
    applicant_id = auth.uid()
    OR public.is_recruitment_club_admin(recruitment_id)
  );

-- Students can apply for themselves only while the recruitment is 'open' and before deadline
DROP POLICY IF EXISTS "recruitment_applications_insert_student" ON public.recruitment_applications;
CREATE POLICY "recruitment_applications_insert_student"
  ON public.recruitment_applications
  FOR INSERT
  TO authenticated
  WITH CHECK (
    applicant_id = auth.uid()
    AND status = 'applied'
    AND reviewer_notes IS NULL
    AND public.is_recruitment_open_for_application(recruitment_id)
  );

-- Club admins of the parent recruitment's club can review applications (status & reviewer_notes)
DROP POLICY IF EXISTS "recruitment_applications_update_club_admin" ON public.recruitment_applications;
CREATE POLICY "recruitment_applications_update_club_admin"
  ON public.recruitment_applications
  FOR UPDATE
  TO authenticated
  USING (public.is_recruitment_club_admin(recruitment_id))
  WITH CHECK (public.is_recruitment_club_admin(recruitment_id));
