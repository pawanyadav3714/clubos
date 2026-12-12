-- ============================================================================
-- CampusConnect — Module 02: Club Directory & Member Management (02_clubs_members.sql)
-- Prerequisites: 01_users_profiles.sql (profiles, ENUMs, handle_updated_at, is_college_admin)
-- Target: Supabase PostgreSQL 15+
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. Clubs Table
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.clubs (
  id                         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name                       TEXT NOT NULL UNIQUE,
  slug                       TEXT NOT NULL UNIQUE,
  tagline                    TEXT,
  description                TEXT,
  domain                     public.club_domain NOT NULL DEFAULT 'other',
  logo_url                   TEXT,
  banner_url                 TEXT,
  faculty_coordinator_name   TEXT,
  faculty_coordinator_email  TEXT,
  social_links               JSONB NOT NULL DEFAULT '{}'::JSONB,
  is_active                  BOOLEAN NOT NULL DEFAULT TRUE,
  member_count               INT NOT NULL DEFAULT 0 CHECK (member_count >= 0),
  created_by                 UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at                 TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at                 TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

DROP TRIGGER IF EXISTS trg_clubs_updated_at ON public.clubs;
CREATE TRIGGER trg_clubs_updated_at
  BEFORE UPDATE ON public.clubs
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_updated_at();

-- ----------------------------------------------------------------------------
-- 2. Club Members Table
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.club_members (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  club_id     UUID NOT NULL REFERENCES public.clubs(id) ON DELETE CASCADE,
  user_id     UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  club_role   public.member_role NOT NULL DEFAULT 'member',
  designation TEXT,
  status      public.membership_status NOT NULL DEFAULT 'pending',
  joined_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_club_members_club_user UNIQUE (club_id, user_id)
);

-- ----------------------------------------------------------------------------
-- 3. B-Tree Indexes
-- ----------------------------------------------------------------------------
CREATE INDEX IF NOT EXISTS idx_clubs_domain
  ON public.clubs USING btree (domain);

CREATE INDEX IF NOT EXISTS idx_club_members_club_id
  ON public.club_members USING btree (club_id);

CREATE INDEX IF NOT EXISTS idx_club_members_user_status
  ON public.club_members USING btree (user_id, status);

-- ----------------------------------------------------------------------------
-- 4. Governance Helper Function: is_club_admin(target_club_id)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.is_club_admin(target_club_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    public.is_college_admin()
    OR EXISTS (
      SELECT 1
      FROM public.club_members cm
      WHERE cm.club_id = target_club_id
        AND cm.user_id = auth.uid()
        AND cm.status = 'approved'
        AND cm.club_role IN ('lead', 'president')
    );
$$;

REVOKE ALL ON FUNCTION public.is_club_admin(UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.is_club_admin(UUID) TO authenticated;

-- ----------------------------------------------------------------------------
-- 5. Automatic member_count Recalculation Trigger
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.sync_club_member_count()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF NEW.status = 'approved' THEN
      UPDATE public.clubs
      SET member_count = (
        SELECT COUNT(*)::INT
        FROM public.club_members
        WHERE club_id = NEW.club_id
          AND status = 'approved'
      )
      WHERE id = NEW.club_id;
    END IF;
    RETURN NEW;
  END IF;

  IF TG_OP = 'DELETE' THEN
    IF OLD.status = 'approved' THEN
      UPDATE public.clubs
      SET member_count = (
        SELECT COUNT(*)::INT
        FROM public.club_members
        WHERE club_id = OLD.club_id
          AND status = 'approved'
      )
      WHERE id = OLD.club_id;
    END IF;
    RETURN OLD;
  END IF;

  IF TG_OP = 'UPDATE' THEN
    -- Recalculate whenever status transitions to/from 'approved' or club_id changes
    IF (OLD.status = 'approved' OR NEW.status = 'approved')
       AND (OLD.status IS DISTINCT FROM NEW.status OR OLD.club_id IS DISTINCT FROM NEW.club_id) THEN

      UPDATE public.clubs
      SET member_count = (
        SELECT COUNT(*)::INT
        FROM public.club_members
        WHERE club_id = NEW.club_id
          AND status = 'approved'
      )
      WHERE id = NEW.club_id;

      IF OLD.club_id IS DISTINCT FROM NEW.club_id THEN
        UPDATE public.clubs
        SET member_count = (
          SELECT COUNT(*)::INT
          FROM public.club_members
          WHERE club_id = OLD.club_id
            AND status = 'approved'
        )
        WHERE id = OLD.club_id;
      END IF;
    END IF;
    RETURN NEW;
  END IF;

  RETURN NULL;
END;
$$;

REVOKE ALL ON FUNCTION public.sync_club_member_count() FROM PUBLIC;

DROP TRIGGER IF EXISTS trg_club_members_sync_count ON public.club_members;
CREATE TRIGGER trg_club_members_sync_count
  AFTER INSERT OR UPDATE OF status, club_id OR DELETE
  ON public.club_members
  FOR EACH ROW
  EXECUTE FUNCTION public.sync_club_member_count();

-- ----------------------------------------------------------------------------
-- 6. Row Level Security (RLS)
-- ----------------------------------------------------------------------------

-- 6a. RLS on public.clubs
ALTER TABLE public.clubs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "clubs_select_authenticated" ON public.clubs;
CREATE POLICY "clubs_select_authenticated"
  ON public.clubs
  FOR SELECT
  TO authenticated
  USING (TRUE);

DROP POLICY IF EXISTS "clubs_insert_college_admin" ON public.clubs;
CREATE POLICY "clubs_insert_college_admin"
  ON public.clubs
  FOR INSERT
  TO authenticated
  WITH CHECK (public.is_college_admin());

DROP POLICY IF EXISTS "clubs_update_club_admin" ON public.clubs;
CREATE POLICY "clubs_update_club_admin"
  ON public.clubs
  FOR UPDATE
  TO authenticated
  USING (public.is_club_admin(id))
  WITH CHECK (public.is_club_admin(id));

DROP POLICY IF EXISTS "clubs_delete_college_admin" ON public.clubs;
CREATE POLICY "clubs_delete_college_admin"
  ON public.clubs
  FOR DELETE
  TO authenticated
  USING (public.is_college_admin());

-- 6b. RLS on public.club_members
ALTER TABLE public.club_members ENABLE ROW LEVEL SECURITY;

-- Users can view approved members, their own requests, and club admins can view all rows for their club
DROP POLICY IF EXISTS "club_members_select_policy" ON public.club_members;
CREATE POLICY "club_members_select_policy"
  ON public.club_members
  FOR SELECT
  TO authenticated
  USING (
    status = 'approved'
    OR user_id = auth.uid()
    OR public.is_club_admin(club_id)
  );

-- Students can submit a 'pending' join request for themselves (cannot self-assign elevated role/status)
DROP POLICY IF EXISTS "club_members_insert_student_request" ON public.club_members;
CREATE POLICY "club_members_insert_student_request"
  ON public.club_members
  FOR INSERT
  TO authenticated
  WITH CHECK (
    (
      user_id = auth.uid()
      AND status = 'pending'
      AND club_role = 'member'
    )
    OR public.is_club_admin(club_id)
  );

-- Club admins (or college admins) can update any member row for their club
DROP POLICY IF EXISTS "club_members_update_club_admin" ON public.club_members;
CREATE POLICY "club_members_update_club_admin"
  ON public.club_members
  FOR UPDATE
  TO authenticated
  USING (public.is_club_admin(club_id))
  WITH CHECK (public.is_club_admin(club_id));

-- Club admins (or college admins) can delete any member row for their club
DROP POLICY IF EXISTS "club_members_delete_club_admin" ON public.club_members;
CREATE POLICY "club_members_delete_club_admin"
  ON public.club_members
  FOR DELETE
  TO authenticated
  USING (public.is_club_admin(club_id));
