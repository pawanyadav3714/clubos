-- ============================================================================
-- CampusConnect — Module 04: Events, QR Attendance, Certificates & Feedback
-- File: 04_events_attendance.sql
-- Prerequisites: 01_users_profiles.sql, 02_clubs_members.sql
-- Target: Supabase PostgreSQL 15+
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. Events Table
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.events (
  id                    UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  club_id               UUID REFERENCES public.clubs(id) ON DELETE CASCADE, -- NULL = college-wide event
  title                 TEXT NOT NULL,
  description           TEXT,
  event_type            public.event_category NOT NULL DEFAULT 'workshop',
  venue                 TEXT,
  start_time            TIMESTAMPTZ NOT NULL,
  end_time              TIMESTAMPTZ NOT NULL,
  registration_deadline TIMESTAMPTZ,
  max_capacity          INT CHECK (max_capacity IS NULL OR max_capacity > 0),
  banner_url            TEXT,
  is_archived           BOOLEAN NOT NULL DEFAULT FALSE,
  achievements_summary  TEXT,
  created_by            UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at            TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at            TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_events_end_after_start CHECK (end_time > start_time)
);

DROP TRIGGER IF EXISTS trg_events_updated_at ON public.events;
CREATE TRIGGER trg_events_updated_at
  BEFORE UPDATE ON public.events
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_updated_at();

-- ----------------------------------------------------------------------------
-- 2. Event Registrations Table
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.event_registrations (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id        UUID NOT NULL REFERENCES public.events(id) ON DELETE CASCADE,
  user_id         UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  qr_token        UUID NOT NULL UNIQUE DEFAULT gen_random_uuid(),
  attended        BOOLEAN NOT NULL DEFAULT FALSE,
  checked_in_at   TIMESTAMPTZ,
  certificate_url TEXT,
  registered_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_event_registrations_event_user UNIQUE (event_id, user_id)
);

-- ----------------------------------------------------------------------------
-- 3. Event Feedback Table
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.event_feedback (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id    UUID NOT NULL REFERENCES public.events(id) ON DELETE CASCADE,
  user_id     UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  rating      INT NOT NULL CHECK (rating BETWEEN 1 AND 5),
  comment     TEXT,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_event_feedback_event_user UNIQUE (event_id, user_id)
);

-- ----------------------------------------------------------------------------
-- 4. Indexes
-- ----------------------------------------------------------------------------
CREATE INDEX IF NOT EXISTS idx_events_start_time_type
  ON public.events USING btree (start_time, event_type);

CREATE INDEX IF NOT EXISTS idx_event_registrations_event_qr
  ON public.event_registrations USING btree (event_id, qr_token);

CREATE INDEX IF NOT EXISTS idx_event_feedback_event_id
  ON public.event_feedback USING btree (event_id);

-- ----------------------------------------------------------------------------
-- 5. Authorization & Validation Helper Functions
-- ----------------------------------------------------------------------------

-- Returns TRUE if caller is a college_admin OR a club admin for the event's club
CREATE OR REPLACE FUNCTION public.can_manage_event(target_event_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.events e
    WHERE e.id = target_event_id
      AND (
        public.is_college_admin()
        OR (e.club_id IS NOT NULL AND public.is_club_admin(e.club_id))
      )
  );
$$;

-- Returns TRUE if caller can still register for the event (not archived, before deadline, under capacity)
CREATE OR REPLACE FUNCTION public.can_register_for_event(target_event_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.events e
    WHERE e.id = target_event_id
      AND e.is_archived = FALSE
      AND (e.registration_deadline IS NULL OR e.registration_deadline > NOW())
      AND (
        e.max_capacity IS NULL
        OR (
          SELECT COUNT(*)
          FROM public.event_registrations er
          WHERE er.event_id = e.id
        ) < e.max_capacity
      )
  );
$$;

-- Returns TRUE if caller has an attended=true registration for the given event
CREATE OR REPLACE FUNCTION public.has_attended_event(target_event_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.event_registrations er
    WHERE er.event_id = target_event_id
      AND er.user_id = auth.uid()
      AND er.attended = TRUE
  );
$$;

REVOKE ALL ON FUNCTION public.can_manage_event(UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.can_manage_event(UUID) TO authenticated;

REVOKE ALL ON FUNCTION public.can_register_for_event(UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.can_register_for_event(UUID) TO authenticated;

REVOKE ALL ON FUNCTION public.has_attended_event(UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.has_attended_event(UUID) TO authenticated;

-- ----------------------------------------------------------------------------
-- 6. RPC Function: verify_qr_checkin(p_qr_token UUID)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.verify_qr_checkin(p_qr_token UUID)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_reg            RECORD;
  v_attendee_name  TEXT;
  v_checked_in_at  TIMESTAMPTZ;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Authentication required' USING ERRCODE = '42501';
  END IF;

  -- Lock registration row to prevent race conditions on concurrent scans
  SELECT
    er.id,
    er.event_id,
    er.user_id,
    er.attended,
    er.checked_in_at,
    e.title AS event_title,
    e.club_id
  INTO v_reg
  FROM public.event_registrations er
  JOIN public.events e ON e.id = er.event_id
  WHERE er.qr_token = p_qr_token
  FOR UPDATE OF er;

  IF NOT FOUND THEN
    RETURN jsonb_build_object(
      'success', FALSE,
      'status', 'invalid_token',
      'attendee_name', NULL,
      'checked_in_at', NULL
    );
  END IF;

  -- Verify caller is a club admin for that event (or college admin for any/college-wide event)
  IF NOT (
    public.is_college_admin()
    OR (v_reg.club_id IS NOT NULL AND public.is_club_admin(v_reg.club_id))
  ) THEN
    RAISE EXCEPTION 'Only club admins for this event can verify QR check-ins'
      USING ERRCODE = '42501';
  END IF;

  SELECT COALESCE(NULLIF(TRIM(p.full_name), ''), p.email)
  INTO v_attendee_name
  FROM public.profiles p
  WHERE p.id = v_reg.user_id;

  IF v_reg.attended THEN
    RETURN jsonb_build_object(
      'success', TRUE,
      'status', 'already_checked_in',
      'registration_id', v_reg.id,
      'event_id', v_reg.event_id,
      'event_title', v_reg.event_title,
      'attendee_name', v_attendee_name,
      'checked_in_at', v_reg.checked_in_at
    );
  END IF;

  v_checked_in_at := NOW();

  UPDATE public.event_registrations
  SET
    attended = TRUE,
    checked_in_at = v_checked_in_at
  WHERE id = v_reg.id;

  RETURN jsonb_build_object(
    'success', TRUE,
    'status', 'checked_in',
    'registration_id', v_reg.id,
    'event_id', v_reg.event_id,
    'event_title', v_reg.event_title,
    'attendee_name', v_attendee_name,
    'checked_in_at', v_checked_in_at
  );
END;
$$;

REVOKE ALL ON FUNCTION public.verify_qr_checkin(UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.verify_qr_checkin(UUID) TO authenticated;

-- ----------------------------------------------------------------------------
-- 7. Row Level Security (RLS)
-- ----------------------------------------------------------------------------

-- 7a. RLS on public.events
ALTER TABLE public.events ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "events_select_authenticated" ON public.events;
CREATE POLICY "events_select_authenticated"
  ON public.events
  FOR SELECT
  TO authenticated
  USING (TRUE);

DROP POLICY IF EXISTS "events_insert_admin" ON public.events;
CREATE POLICY "events_insert_admin"
  ON public.events
  FOR INSERT
  TO authenticated
  WITH CHECK (
    public.is_college_admin()
    OR (club_id IS NOT NULL AND public.is_club_admin(club_id))
  );

DROP POLICY IF EXISTS "events_update_admin" ON public.events;
CREATE POLICY "events_update_admin"
  ON public.events
  FOR UPDATE
  TO authenticated
  USING (
    public.is_college_admin()
    OR (club_id IS NOT NULL AND public.is_club_admin(club_id))
  )
  WITH CHECK (
    public.is_college_admin()
    OR (club_id IS NOT NULL AND public.is_club_admin(club_id))
  );

DROP POLICY IF EXISTS "events_delete_admin" ON public.events;
CREATE POLICY "events_delete_admin"
  ON public.events
  FOR DELETE
  TO authenticated
  USING (
    public.is_college_admin()
    OR (club_id IS NOT NULL AND public.is_club_admin(club_id))
  );

-- 7b. RLS on public.event_registrations
ALTER TABLE public.event_registrations ENABLE ROW LEVEL SECURITY;

-- Users can view their own registrations; club/college admins can view registrations for their events
DROP POLICY IF EXISTS "event_registrations_select_policy" ON public.event_registrations;
CREATE POLICY "event_registrations_select_policy"
  ON public.event_registrations
  FOR SELECT
  TO authenticated
  USING (
    user_id = auth.uid()
    OR public.can_manage_event(event_id)
  );

-- Users can register themselves (cannot pre-mark attendance or forge certificate_url)
DROP POLICY IF EXISTS "event_registrations_insert_own" ON public.event_registrations;
CREATE POLICY "event_registrations_insert_own"
  ON public.event_registrations
  FOR INSERT
  TO authenticated
  WITH CHECK (
    user_id = auth.uid()
    AND attended = FALSE
    AND checked_in_at IS NULL
    AND certificate_url IS NULL
    AND public.can_register_for_event(event_id)
  );

-- Users can cancel/delete their own registrations
DROP POLICY IF EXISTS "event_registrations_delete_own" ON public.event_registrations;
CREATE POLICY "event_registrations_delete_own"
  ON public.event_registrations
  FOR DELETE
  TO authenticated
  USING (user_id = auth.uid());

-- Club admins (or college admins) can update registrations (attendance, certificate_url) for their events
DROP POLICY IF EXISTS "event_registrations_update_admin" ON public.event_registrations;
CREATE POLICY "event_registrations_update_admin"
  ON public.event_registrations
  FOR UPDATE
  TO authenticated
  USING (public.can_manage_event(event_id))
  WITH CHECK (public.can_manage_event(event_id));

-- 7c. RLS on public.event_feedback
ALTER TABLE public.event_feedback ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "event_feedback_select_authenticated" ON public.event_feedback;
CREATE POLICY "event_feedback_select_authenticated"
  ON public.event_feedback
  FOR SELECT
  TO authenticated
  USING (TRUE);

-- Users can submit feedback only if they attended the event (attended = true)
DROP POLICY IF EXISTS "event_feedback_insert_attendee" ON public.event_feedback;
CREATE POLICY "event_feedback_insert_attendee"
  ON public.event_feedback
  FOR INSERT
  TO authenticated
  WITH CHECK (
    user_id = auth.uid()
    AND public.has_attended_event(event_id)
  );
