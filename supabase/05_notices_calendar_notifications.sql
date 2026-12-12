-- ============================================================================
-- CampusConnect — Module 05: Announcements, College Calendar & Notifications
-- File: 05_notices_calendar_notifications.sql
-- Prerequisites: 01_users_profiles.sql, 02_clubs_members.sql,
--                03_recruitments.sql, 04_events_attendance.sql
-- Target: Supabase PostgreSQL 15+
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. Announcements Table
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.announcements (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  club_id         UUID REFERENCES public.clubs(id) ON DELETE CASCADE, -- NULL = college-wide notice
  title           TEXT NOT NULL,
  content         TEXT NOT NULL,
  scope           public.notice_scope NOT NULL DEFAULT 'club',
  is_pinned       BOOLEAN NOT NULL DEFAULT FALSE,
  attachment_url  TEXT,
  author_id       UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_announcements_scope_club CHECK (
    (scope = 'college_wide' AND club_id IS NULL)
    OR (scope = 'club' AND club_id IS NOT NULL)
  )
);

-- ----------------------------------------------------------------------------
-- 2. Centralized College Calendar Table
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.college_calendar (
  id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title            TEXT NOT NULL,
  description      TEXT,
  entry_type       public.calendar_entry_type NOT NULL DEFAULT 'academic',
  start_date       TIMESTAMPTZ NOT NULL,
  end_date         TIMESTAMPTZ NOT NULL,
  linked_event_id  UUID REFERENCES public.events(id) ON DELETE CASCADE,
  created_by       UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_college_calendar_end_gte_start CHECK (end_date >= start_date)
);

-- Ensure at most one synced calendar entry per linked event
CREATE UNIQUE INDEX IF NOT EXISTS uq_college_calendar_linked_event_id
  ON public.college_calendar (linked_event_id)
  WHERE linked_event_id IS NOT NULL;

-- ----------------------------------------------------------------------------
-- 3. Notifications Table
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.notifications (
  id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id        UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  title          TEXT NOT NULL,
  message        TEXT NOT NULL,
  type           public.notification_type NOT NULL DEFAULT 'announcement',
  reference_url  TEXT,
  is_read        BOOLEAN NOT NULL DEFAULT FALSE,
  created_at     TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ----------------------------------------------------------------------------
-- 4. Indexes
-- ----------------------------------------------------------------------------
CREATE INDEX IF NOT EXISTS idx_announcements_scope_pinned_created
  ON public.announcements USING btree (scope, is_pinned DESC, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_announcements_club_id
  ON public.announcements USING btree (club_id);

CREATE INDEX IF NOT EXISTS idx_college_calendar_dates_type
  ON public.college_calendar USING btree (start_date, end_date, entry_type);

CREATE INDEX IF NOT EXISTS idx_notifications_user_read_created
  ON public.notifications USING btree (user_id, is_read, created_at DESC);

-- ----------------------------------------------------------------------------
-- 5. Automated Workflow Triggers
-- ----------------------------------------------------------------------------

-- 5a. Auto-sync: Insert matching 'club_event' entry into college_calendar on new event
CREATE OR REPLACE FUNCTION public.sync_event_to_college_calendar()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.college_calendar (
    title,
    description,
    entry_type,
    start_date,
    end_date,
    linked_event_id,
    created_by
  )
  VALUES (
    NEW.title,
    NEW.description,
    'club_event',
    NEW.start_time,
    NEW.end_time,
    NEW.id,
    NEW.created_by
  )
  ON CONFLICT (linked_event_id) WHERE linked_event_id IS NOT NULL DO NOTHING;

  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.sync_event_to_college_calendar() FROM PUBLIC;

DROP TRIGGER IF EXISTS trg_events_auto_sync_calendar ON public.events;
CREATE TRIGGER trg_events_auto_sync_calendar
  AFTER INSERT ON public.events
  FOR EACH ROW
  EXECUTE FUNCTION public.sync_event_to_college_calendar();

-- 5b. Auto-notify: Insert notification when recruitment_applications.status changes
CREATE OR REPLACE FUNCTION public.notify_on_recruitment_status_change()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_recruitment_title TEXT;
  v_club_name         TEXT;
BEGIN
  SELECT r.title, c.name
  INTO v_recruitment_title, v_club_name
  FROM public.recruitments r
  JOIN public.clubs c ON c.id = r.club_id
  WHERE r.id = NEW.recruitment_id;

  INSERT INTO public.notifications (
    user_id,
    title,
    message,
    type,
    reference_url,
    is_read
  )
  VALUES (
    NEW.applicant_id,
    'Recruitment Application Update',
    format(
      'Your application for %s (%s) has been updated to %s.',
      COALESCE(v_recruitment_title, 'Recruitment Drive'),
      COALESCE(v_club_name, 'Campus Club'),
      INITCAP(REPLACE(NEW.status::TEXT, '_', ' '))
    ),
    'recruitment',
    '/recruitments/' || NEW.recruitment_id::TEXT,
    FALSE
  );

  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.notify_on_recruitment_status_change() FROM PUBLIC;

DROP TRIGGER IF EXISTS trg_recruitment_applications_status_notify ON public.recruitment_applications;
CREATE TRIGGER trg_recruitment_applications_status_notify
  AFTER UPDATE OF status ON public.recruitment_applications
  FOR EACH ROW
  WHEN (OLD.status IS DISTINCT FROM NEW.status)
  EXECUTE FUNCTION public.notify_on_recruitment_status_change();

-- 5c. Guard trigger: Restrict user updates on notifications strictly to is_read
CREATE OR REPLACE FUNCTION public.guard_notification_update()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF auth.uid() IS NOT NULL THEN
    IF NEW.user_id IS DISTINCT FROM OLD.user_id
       OR NEW.title IS DISTINCT FROM OLD.title
       OR NEW.message IS DISTINCT FROM OLD.message
       OR NEW.type IS DISTINCT FROM OLD.type
       OR NEW.reference_url IS DISTINCT FROM OLD.reference_url
       OR NEW.created_at IS DISTINCT FROM OLD.created_at THEN
      RAISE EXCEPTION 'Only is_read may be updated on notifications';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_notifications_guard_update ON public.notifications;
CREATE TRIGGER trg_notifications_guard_update
  BEFORE UPDATE ON public.notifications
  FOR EACH ROW
  EXECUTE FUNCTION public.guard_notification_update();

-- ----------------------------------------------------------------------------
-- 6. Supabase Realtime Publication (idempotent)
-- ----------------------------------------------------------------------------
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime'
      AND schemaname = 'public'
      AND tablename = 'notifications'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.notifications;
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime'
      AND schemaname = 'public'
      AND tablename = 'announcements'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.announcements;
  END IF;
END
$$;

-- ----------------------------------------------------------------------------
-- 7. Row Level Security (RLS)
-- ----------------------------------------------------------------------------

-- 7a. RLS on public.announcements
ALTER TABLE public.announcements ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "announcements_select_authenticated" ON public.announcements;
CREATE POLICY "announcements_select_authenticated"
  ON public.announcements
  FOR SELECT
  TO authenticated
  USING (TRUE);

DROP POLICY IF EXISTS "announcements_insert_admin" ON public.announcements;
CREATE POLICY "announcements_insert_admin"
  ON public.announcements
  FOR INSERT
  TO authenticated
  WITH CHECK (
    public.is_college_admin()
    OR (scope = 'club' AND club_id IS NOT NULL AND public.is_club_admin(club_id))
  );

DROP POLICY IF EXISTS "announcements_update_admin" ON public.announcements;
CREATE POLICY "announcements_update_admin"
  ON public.announcements
  FOR UPDATE
  TO authenticated
  USING (
    public.is_college_admin()
    OR (club_id IS NOT NULL AND public.is_club_admin(club_id))
  )
  WITH CHECK (
    public.is_college_admin()
    OR (scope = 'club' AND club_id IS NOT NULL AND public.is_club_admin(club_id))
  );

DROP POLICY IF EXISTS "announcements_delete_admin" ON public.announcements;
CREATE POLICY "announcements_delete_admin"
  ON public.announcements
  FOR DELETE
  TO authenticated
  USING (
    public.is_college_admin()
    OR (club_id IS NOT NULL AND public.is_club_admin(club_id))
  );

-- 7b. RLS on public.college_calendar
ALTER TABLE public.college_calendar ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "college_calendar_select_authenticated" ON public.college_calendar;
CREATE POLICY "college_calendar_select_authenticated"
  ON public.college_calendar
  FOR SELECT
  TO authenticated
  USING (TRUE);

DROP POLICY IF EXISTS "college_calendar_insert_admin" ON public.college_calendar;
CREATE POLICY "college_calendar_insert_admin"
  ON public.college_calendar
  FOR INSERT
  TO authenticated
  WITH CHECK (
    public.is_college_admin()
    OR (linked_event_id IS NOT NULL AND public.can_manage_event(linked_event_id))
  );

DROP POLICY IF EXISTS "college_calendar_update_admin" ON public.college_calendar;
CREATE POLICY "college_calendar_update_admin"
  ON public.college_calendar
  FOR UPDATE
  TO authenticated
  USING (
    public.is_college_admin()
    OR (linked_event_id IS NOT NULL AND public.can_manage_event(linked_event_id))
  )
  WITH CHECK (
    public.is_college_admin()
    OR (linked_event_id IS NOT NULL AND public.can_manage_event(linked_event_id))
  );

DROP POLICY IF EXISTS "college_calendar_delete_admin" ON public.college_calendar;
CREATE POLICY "college_calendar_delete_admin"
  ON public.college_calendar
  FOR DELETE
  TO authenticated
  USING (
    public.is_college_admin()
    OR (linked_event_id IS NOT NULL AND public.can_manage_event(linked_event_id))
  );

-- 7c. RLS on public.notifications
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;

-- Users can only read their own notifications
DROP POLICY IF EXISTS "notifications_select_own" ON public.notifications;
CREATE POLICY "notifications_select_own"
  ON public.notifications
  FOR SELECT
  TO authenticated
  USING (user_id = auth.uid());

-- Users can only update their own notifications (restricted to is_read by guard trigger)
DROP POLICY IF EXISTS "notifications_update_own" ON public.notifications;
CREATE POLICY "notifications_update_own"
  ON public.notifications
  FOR UPDATE
  TO authenticated
  USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid());
