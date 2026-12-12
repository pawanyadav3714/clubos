-- GECP Management - Supabase PostgreSQL Schema & Row Level Security
-- Run this script in your Supabase Dashboard -> SQL Editor.

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- 1. Users (linked to auth.users)
CREATE TABLE IF NOT EXISTS public.users (
  uid text PRIMARY KEY,
  role text NOT NULL CHECK (role IN ('student', 'faculty')),
  first_name text NOT NULL DEFAULT '',
  last_name text NOT NULL DEFAULT '',
  email text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now()
);

-- Helper function to check faculty role without RLS recursion
CREATE OR REPLACE FUNCTION public.is_faculty()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.users
    WHERE uid = auth.uid()::text AND role = 'faculty'
  );
$$;

-- 2. Student Profiles
CREATE TABLE IF NOT EXISTS public.student_profiles (
  uid text PRIMARY KEY,
  first_name text NOT NULL DEFAULT '',
  last_name text NOT NULL DEFAULT '',
  registration_number text NOT NULL DEFAULT '',
  branch text NOT NULL DEFAULT '',
  session text NOT NULL DEFAULT '',
  profile_picture text NOT NULL DEFAULT '',
  is_verified boolean NOT NULL DEFAULT false,
  verified_by text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_student_profiles_branch_verified
  ON public.student_profiles (branch, is_verified);

-- 3. Faculty Profiles
CREATE TABLE IF NOT EXISTS public.faculty_profiles (
  uid text PRIMARY KEY,
  first_name text NOT NULL DEFAULT '',
  last_name text NOT NULL DEFAULT '',
  branch text NOT NULL DEFAULT '',
  profile_picture text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now()
);

-- 4. Student Verification Requests
CREATE TABLE IF NOT EXISTS public.student_requests (
  id text PRIMARY KEY,
  student_uid text NOT NULL,
  first_name text NOT NULL DEFAULT '',
  last_name text NOT NULL DEFAULT '',
  registration_number text NOT NULL DEFAULT '',
  branch text NOT NULL DEFAULT '',
  session text NOT NULL DEFAULT '',
  profile_picture text NOT NULL DEFAULT '',
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'accepted', 'rejected')),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_student_requests_branch_status
  ON public.student_requests (branch, status);

-- 5. Attendance Records
CREATE TABLE IF NOT EXISTS public.attendance (
  id text PRIMARY KEY,
  student_id text NOT NULL,
  student_name text NOT NULL DEFAULT '',
  faculty_id text NOT NULL,
  date text NOT NULL,
  status text NOT NULL CHECK (status IN ('present', 'absent')),
  timestamp timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_attendance_student_id ON public.attendance (student_id);
CREATE INDEX IF NOT EXISTS idx_attendance_date ON public.attendance (date);

-- 6. Assignments
CREATE TABLE IF NOT EXISTS public.assignments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  faculty_id text NOT NULL,
  faculty_name text,
  branch text NOT NULL DEFAULT '',
  branches text[] NOT NULL DEFAULT '{}',
  session text NOT NULL DEFAULT '',
  title text NOT NULL,
  description text NOT NULL DEFAULT '',
  file_url text,
  date text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_assignments_faculty_id ON public.assignments (faculty_id);
CREATE INDEX IF NOT EXISTS idx_assignments_created_at ON public.assignments (created_at DESC);

-- 7. Assignment Submissions
CREATE TABLE IF NOT EXISTS public.submissions (
  id text PRIMARY KEY,
  assignment_id text NOT NULL,
  student_id text NOT NULL,
  student_name text NOT NULL DEFAULT '',
  text_response text,
  file_url text,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'accepted', 'rejected')),
  submitted_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_submissions_assignment_id ON public.submissions (assignment_id);
CREATE INDEX IF NOT EXISTS idx_submissions_student_id ON public.submissions (student_id);

-- 8. Examination Alerts
CREATE TABLE IF NOT EXISTS public.examination_alerts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL,
  content text NOT NULL,
  faculty_name text,
  target_branches text[] NOT NULL DEFAULT '{}',
  target_sessions text[] NOT NULL DEFAULT '{}',
  file_data text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_exam_alerts_created_at ON public.examination_alerts (created_at DESC);

-- 9. Public Announcements
CREATE TABLE IF NOT EXISTS public.public_announcements (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL,
  content text NOT NULL,
  link text,
  link_text text,
  admin_name text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_public_announcements_created_at ON public.public_announcements (created_at DESC);

-- 10. Clubs (for authenticated club creation/join modal)
CREATE TABLE IF NOT EXISTS public.clubs (
  name text PRIMARY KEY,
  admin_id text NOT NULL,
  admin_name text NOT NULL DEFAULT '',
  admin_reg text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now()
);

-- 11. Club Join Requests
CREATE TABLE IF NOT EXISTS public.club_join_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  club_name text NOT NULL,
  student_uid text NOT NULL,
  student_name text NOT NULL DEFAULT '',
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
  created_at timestamptz NOT NULL DEFAULT now()
);

-- 12. Club Portal Admins
CREATE TABLE IF NOT EXISTS public.club_admins (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  club_id text NOT NULL,
  first_name text NOT NULL,
  last_name text NOT NULL,
  mobile_no text NOT NULL,
  registration_no text NOT NULL,
  branch text NOT NULL,
  session text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_club_admins_club_id ON public.club_admins (club_id);

-- 13. Club Portal Approved Students
CREATE TABLE IF NOT EXISTS public.club_students (
  id text PRIMARY KEY,
  club_id text NOT NULL,
  first_name text NOT NULL,
  last_name text NOT NULL,
  branch text NOT NULL,
  session text NOT NULL,
  registration_no text NOT NULL,
  mobile_no text NOT NULL,
  post text NOT NULL DEFAULT 'Member',
  approved_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_club_students_club_id ON public.club_students (club_id);

-- 14. Club Portal Membership Requests
CREATE TABLE IF NOT EXISTS public.club_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  club_id text NOT NULL,
  first_name text NOT NULL,
  last_name text NOT NULL,
  branch text NOT NULL,
  session text NOT NULL,
  registration_no text NOT NULL,
  mobile_no text NOT NULL,
  post text NOT NULL DEFAULT 'Member',
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_club_requests_club_id ON public.club_requests (club_id);

-- 15. Club Events / Announcements
CREATE TABLE IF NOT EXISTS public.club_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  club_id text NOT NULL,
  title text NOT NULL,
  description text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_club_events_club_id ON public.club_events (club_id);

-- ============================================================
-- ROW LEVEL SECURITY (RLS)
-- ============================================================

ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.student_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.faculty_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.student_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.attendance ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.assignments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.submissions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.examination_alerts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.public_announcements ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.clubs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.club_join_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.club_admins ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.club_students ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.club_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.club_events ENABLE ROW LEVEL SECURITY;

-- users policies
DROP POLICY IF EXISTS "users_select_own_or_faculty" ON public.users;
CREATE POLICY "users_select_own_or_faculty" ON public.users
  FOR SELECT TO authenticated
  USING (auth.uid()::text = uid OR public.is_faculty());

DROP POLICY IF EXISTS "users_insert_own" ON public.users;
CREATE POLICY "users_insert_own" ON public.users
  FOR INSERT TO authenticated
  WITH CHECK (auth.uid()::text = uid);

DROP POLICY IF EXISTS "users_update_own" ON public.users;
CREATE POLICY "users_update_own" ON public.users
  FOR UPDATE TO authenticated
  USING (auth.uid()::text = uid)
  WITH CHECK (auth.uid()::text = uid);

-- student_profiles policies
DROP POLICY IF EXISTS "student_profiles_select" ON public.student_profiles;
CREATE POLICY "student_profiles_select" ON public.student_profiles
  FOR SELECT TO authenticated
  USING (auth.uid()::text = uid OR public.is_faculty());

DROP POLICY IF EXISTS "student_profiles_insert_own" ON public.student_profiles;
CREATE POLICY "student_profiles_insert_own" ON public.student_profiles
  FOR INSERT TO authenticated
  WITH CHECK (auth.uid()::text = uid AND is_verified = false);

DROP POLICY IF EXISTS "student_profiles_update_own_or_faculty" ON public.student_profiles;
CREATE POLICY "student_profiles_update_own_or_faculty" ON public.student_profiles
  FOR UPDATE TO authenticated
  USING (auth.uid()::text = uid OR public.is_faculty())
  WITH CHECK (
    public.is_faculty()
    OR (auth.uid()::text = uid AND is_verified = false)
  );

-- faculty_profiles policies
DROP POLICY IF EXISTS "faculty_profiles_select_authenticated" ON public.faculty_profiles;
CREATE POLICY "faculty_profiles_select_authenticated" ON public.faculty_profiles
  FOR SELECT TO authenticated
  USING (true);

DROP POLICY IF EXISTS "faculty_profiles_insert_own" ON public.faculty_profiles;
CREATE POLICY "faculty_profiles_insert_own" ON public.faculty_profiles
  FOR INSERT TO authenticated
  WITH CHECK (auth.uid()::text = uid AND public.is_faculty());

DROP POLICY IF EXISTS "faculty_profiles_update_own" ON public.faculty_profiles;
CREATE POLICY "faculty_profiles_update_own" ON public.faculty_profiles
  FOR UPDATE TO authenticated
  USING (auth.uid()::text = uid AND public.is_faculty())
  WITH CHECK (auth.uid()::text = uid AND public.is_faculty());

-- student_requests policies
DROP POLICY IF EXISTS "student_requests_select" ON public.student_requests;
CREATE POLICY "student_requests_select" ON public.student_requests
  FOR SELECT TO authenticated
  USING (auth.uid()::text = student_uid OR public.is_faculty());

DROP POLICY IF EXISTS "student_requests_insert_own" ON public.student_requests;
CREATE POLICY "student_requests_insert_own" ON public.student_requests
  FOR INSERT TO authenticated
  WITH CHECK (auth.uid()::text = student_uid AND status = 'pending');

DROP POLICY IF EXISTS "student_requests_update" ON public.student_requests;
CREATE POLICY "student_requests_update" ON public.student_requests
  FOR UPDATE TO authenticated
  USING (auth.uid()::text = student_uid OR public.is_faculty())
  WITH CHECK (
    public.is_faculty()
    OR (auth.uid()::text = student_uid AND status = 'pending')
  );

-- attendance policies
DROP POLICY IF EXISTS "attendance_select" ON public.attendance;
CREATE POLICY "attendance_select" ON public.attendance
  FOR SELECT TO authenticated
  USING (auth.uid()::text = student_id OR public.is_faculty());

DROP POLICY IF EXISTS "attendance_insert_faculty" ON public.attendance;
CREATE POLICY "attendance_insert_faculty" ON public.attendance
  FOR INSERT TO authenticated
  WITH CHECK (public.is_faculty());

DROP POLICY IF EXISTS "attendance_update_faculty" ON public.attendance;
CREATE POLICY "attendance_update_faculty" ON public.attendance
  FOR UPDATE TO authenticated
  USING (public.is_faculty())
  WITH CHECK (public.is_faculty());

-- assignments policies
DROP POLICY IF EXISTS "assignments_select_authenticated" ON public.assignments;
CREATE POLICY "assignments_select_authenticated" ON public.assignments
  FOR SELECT TO authenticated
  USING (true);

DROP POLICY IF EXISTS "assignments_insert_faculty" ON public.assignments;
CREATE POLICY "assignments_insert_faculty" ON public.assignments
  FOR INSERT TO authenticated
  WITH CHECK (public.is_faculty() AND auth.uid()::text = faculty_id);

DROP POLICY IF EXISTS "assignments_update_faculty" ON public.assignments;
CREATE POLICY "assignments_update_faculty" ON public.assignments
  FOR UPDATE TO authenticated
  USING (public.is_faculty() AND auth.uid()::text = faculty_id)
  WITH CHECK (public.is_faculty() AND auth.uid()::text = faculty_id);

DROP POLICY IF EXISTS "assignments_delete_faculty" ON public.assignments;
CREATE POLICY "assignments_delete_faculty" ON public.assignments
  FOR DELETE TO authenticated
  USING (public.is_faculty() AND auth.uid()::text = faculty_id);

-- submissions policies
DROP POLICY IF EXISTS "submissions_select" ON public.submissions;
CREATE POLICY "submissions_select" ON public.submissions
  FOR SELECT TO authenticated
  USING (auth.uid()::text = student_id OR public.is_faculty());

DROP POLICY IF EXISTS "submissions_insert_student" ON public.submissions;
CREATE POLICY "submissions_insert_student" ON public.submissions
  FOR INSERT TO authenticated
  WITH CHECK (auth.uid()::text = student_id AND status = 'pending');

DROP POLICY IF EXISTS "submissions_update" ON public.submissions;
CREATE POLICY "submissions_update" ON public.submissions
  FOR UPDATE TO authenticated
  USING (auth.uid()::text = student_id OR public.is_faculty())
  WITH CHECK (
    public.is_faculty()
    OR (auth.uid()::text = student_id AND status = 'pending')
  );

-- examination_alerts policies
DROP POLICY IF EXISTS "examination_alerts_select_authenticated" ON public.examination_alerts;
CREATE POLICY "examination_alerts_select_authenticated" ON public.examination_alerts
  FOR SELECT TO authenticated
  USING (true);

DROP POLICY IF EXISTS "examination_alerts_insert_faculty" ON public.examination_alerts;
CREATE POLICY "examination_alerts_insert_faculty" ON public.examination_alerts
  FOR INSERT TO authenticated
  WITH CHECK (public.is_faculty());

DROP POLICY IF EXISTS "examination_alerts_delete_faculty" ON public.examination_alerts;
CREATE POLICY "examination_alerts_delete_faculty" ON public.examination_alerts
  FOR DELETE TO authenticated
  USING (public.is_faculty());

-- public_announcements policies (publicly readable on home page, managed by faculty)
DROP POLICY IF EXISTS "public_announcements_select_all" ON public.public_announcements;
CREATE POLICY "public_announcements_select_all" ON public.public_announcements
  FOR SELECT TO anon, authenticated
  USING (true);

DROP POLICY IF EXISTS "public_announcements_insert_faculty" ON public.public_announcements;
CREATE POLICY "public_announcements_insert_faculty" ON public.public_announcements
  FOR INSERT TO authenticated
  WITH CHECK (public.is_faculty());

DROP POLICY IF EXISTS "public_announcements_delete_faculty" ON public.public_announcements;
CREATE POLICY "public_announcements_delete_faculty" ON public.public_announcements
  FOR DELETE TO authenticated
  USING (public.is_faculty());

-- clubs & club_join_requests policies
DROP POLICY IF EXISTS "clubs_select_authenticated" ON public.clubs;
CREATE POLICY "clubs_select_authenticated" ON public.clubs
  FOR SELECT TO authenticated
  USING (true);

DROP POLICY IF EXISTS "clubs_insert_authenticated" ON public.clubs;
CREATE POLICY "clubs_insert_authenticated" ON public.clubs
  FOR INSERT TO authenticated
  WITH CHECK (auth.uid()::text = admin_id);

DROP POLICY IF EXISTS "club_join_requests_select" ON public.club_join_requests;
CREATE POLICY "club_join_requests_select" ON public.club_join_requests
  FOR SELECT TO authenticated
  USING (true);

DROP POLICY IF EXISTS "club_join_requests_insert_own" ON public.club_join_requests;
CREATE POLICY "club_join_requests_insert_own" ON public.club_join_requests
  FOR INSERT TO authenticated
  WITH CHECK (auth.uid()::text = student_uid);

-- Club portals (registration-number based portals accessible without Supabase Auth)
-- NOTE: If you later migrate Club Admin / Club Student portals to Supabase Auth,
-- tighten these policies to `TO authenticated` with per-user checks.
DROP POLICY IF EXISTS "club_admins_portal_access" ON public.club_admins;
CREATE POLICY "club_admins_portal_access" ON public.club_admins
  FOR ALL TO anon, authenticated
  USING (true)
  WITH CHECK (true);

DROP POLICY IF EXISTS "club_students_portal_access" ON public.club_students;
CREATE POLICY "club_students_portal_access" ON public.club_students
  FOR ALL TO anon, authenticated
  USING (true)
  WITH CHECK (true);

DROP POLICY IF EXISTS "club_requests_portal_access" ON public.club_requests;
CREATE POLICY "club_requests_portal_access" ON public.club_requests
  FOR ALL TO anon, authenticated
  USING (true)
  WITH CHECK (true);

DROP POLICY IF EXISTS "club_events_portal_access" ON public.club_events;
CREATE POLICY "club_events_portal_access" ON public.club_events
  FOR ALL TO anon, authenticated
  USING (true)
  WITH CHECK (true);

-- ============================================================
-- REALTIME SUBSCRIPTIONS
-- ============================================================
DO $$
DECLARE
  tbl text;
BEGIN
  FOREACH tbl IN ARRAY ARRAY[
    'student_profiles',
    'faculty_profiles',
    'student_requests',
    'attendance',
    'assignments',
    'submissions',
    'examination_alerts',
    'public_announcements',
    'club_students',
    'club_requests',
    'club_events'
  ]
  LOOP
    BEGIN
      EXECUTE format('ALTER PUBLICATION supabase_realtime ADD TABLE public.%I', tbl);
    EXCEPTION WHEN duplicate_object THEN
      NULL;
    END;
  END LOOP;
END $$;
