-- ============================================================================
-- CampusConnect — Module 01: Identity & Governance (01_users_profiles.sql)
-- Target: Supabase PostgreSQL 15+
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. Extensions
-- ----------------------------------------------------------------------------
CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- ----------------------------------------------------------------------------
-- 2. Platform-Wide PostgreSQL ENUMs (idempotent)
-- ----------------------------------------------------------------------------
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_type t
    JOIN pg_namespace n ON n.oid = t.typnamespace
    WHERE t.typname = 'user_role' AND n.nspname = 'public'
  ) THEN
    CREATE TYPE public.user_role AS ENUM (
      'student',
      'club_admin',
      'college_admin'
    );
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_type t
    JOIN pg_namespace n ON n.oid = t.typnamespace
    WHERE t.typname = 'club_domain' AND n.nspname = 'public'
  ) THEN
    CREATE TYPE public.club_domain AS ENUM (
      'technical',
      'cultural',
      'sports',
      'literary',
      'social',
      'entrepreneurship',
      'other'
    );
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_type t
    JOIN pg_namespace n ON n.oid = t.typnamespace
    WHERE t.typname = 'member_role' AND n.nspname = 'public'
  ) THEN
    CREATE TYPE public.member_role AS ENUM (
      'member',
      'core_team',
      'lead',
      'president'
    );
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_type t
    JOIN pg_namespace n ON n.oid = t.typnamespace
    WHERE t.typname = 'membership_status' AND n.nspname = 'public'
  ) THEN
    CREATE TYPE public.membership_status AS ENUM (
      'pending',
      'approved',
      'rejected',
      'removed'
    );
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_type t
    JOIN pg_namespace n ON n.oid = t.typnamespace
    WHERE t.typname = 'recruitment_status' AND n.nspname = 'public'
  ) THEN
    CREATE TYPE public.recruitment_status AS ENUM (
      'draft',
      'open',
      'closed'
    );
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_type t
    JOIN pg_namespace n ON n.oid = t.typnamespace
    WHERE t.typname = 'application_status' AND n.nspname = 'public'
  ) THEN
    CREATE TYPE public.application_status AS ENUM (
      'applied',
      'shortlisted',
      'interview',
      'selected',
      'rejected'
    );
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_type t
    JOIN pg_namespace n ON n.oid = t.typnamespace
    WHERE t.typname = 'event_category' AND n.nspname = 'public'
  ) THEN
    CREATE TYPE public.event_category AS ENUM (
      'workshop',
      'hackathon',
      'competition',
      'seminar',
      'cultural_fest',
      'meeting'
    );
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_type t
    JOIN pg_namespace n ON n.oid = t.typnamespace
    WHERE t.typname = 'notice_scope' AND n.nspname = 'public'
  ) THEN
    CREATE TYPE public.notice_scope AS ENUM (
      'club',
      'college_wide'
    );
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_type t
    JOIN pg_namespace n ON n.oid = t.typnamespace
    WHERE t.typname = 'calendar_entry_type' AND n.nspname = 'public'
  ) THEN
    CREATE TYPE public.calendar_entry_type AS ENUM (
      'club_event',
      'academic',
      'examination',
      'holiday',
      'festival'
    );
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_type t
    JOIN pg_namespace n ON n.oid = t.typnamespace
    WHERE t.typname = 'notification_type' AND n.nspname = 'public'
  ) THEN
    CREATE TYPE public.notification_type AS ENUM (
      'announcement',
      'event_reminder',
      'recruitment',
      'membership'
    );
  END IF;
END
$$;

-- ----------------------------------------------------------------------------
-- 3. Profiles Table (1:1 with auth.users)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.profiles (
  id           UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  full_name    TEXT NOT NULL DEFAULT '',
  email        TEXT NOT NULL UNIQUE,
  roll_number  TEXT UNIQUE,
  department   TEXT,
  semester     SMALLINT CHECK (semester IS NULL OR (semester BETWEEN 1 AND 8)),
  avatar_url   TEXT,
  interests    TEXT[] NOT NULL DEFAULT '{}'::TEXT[],
  system_role  public.user_role NOT NULL DEFAULT 'student',
  created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Indexes for common directory & governance queries
CREATE INDEX IF NOT EXISTS idx_profiles_system_role ON public.profiles (system_role);
CREATE INDEX IF NOT EXISTS idx_profiles_department  ON public.profiles (department);
CREATE INDEX IF NOT EXISTS idx_profiles_interests   ON public.profiles USING GIN (interests);

-- ----------------------------------------------------------------------------
-- 4. Reusable updated_at Trigger Function
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.handle_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_profiles_updated_at ON public.profiles;
CREATE TRIGGER trg_profiles_updated_at
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_updated_at();

-- ----------------------------------------------------------------------------
-- 5. Automatic Profile Provisioning on Auth Signup
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_full_name  TEXT;
  v_avatar_url TEXT;
  v_semester   SMALLINT;
BEGIN
  v_full_name := COALESCE(
    NULLIF(TRIM(NEW.raw_user_meta_data ->> 'full_name'), ''),
    NULLIF(TRIM(NEW.raw_user_meta_data ->> 'name'), ''),
    NULLIF(TRIM(CONCAT_WS(' ', NEW.raw_user_meta_data ->> 'first_name', NEW.raw_user_meta_data ->> 'last_name')), ''),
    ''
  );

  v_avatar_url := COALESCE(
    NULLIF(TRIM(NEW.raw_user_meta_data ->> 'avatar_url'), ''),
    NULLIF(TRIM(NEW.raw_user_meta_data ->> 'picture'), '')
  );

  -- Parse semester safely if provided as a valid integer 1..8
  IF (NEW.raw_user_meta_data ->> 'semester') ~ '^[1-8]$' THEN
    v_semester := (NEW.raw_user_meta_data ->> 'semester')::SMALLINT;
  ELSE
    v_semester := NULL;
  END IF;

  INSERT INTO public.profiles (
    id,
    full_name,
    email,
    roll_number,
    department,
    semester,
    avatar_url,
    system_role
  )
  VALUES (
    NEW.id,
    v_full_name,
    LOWER(TRIM(NEW.email)),
    NULLIF(TRIM(NEW.raw_user_meta_data ->> 'roll_number'), ''),
    NULLIF(TRIM(NEW.raw_user_meta_data ->> 'department'), ''),
    v_semester,
    v_avatar_url,
    'student' -- Always enforce least-privilege default regardless of client metadata
  )
  ON CONFLICT (id) DO NOTHING;

  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.handle_new_user() FROM PUBLIC;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_new_user();

-- ----------------------------------------------------------------------------
-- 6. Governance Helper Functions
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.is_college_admin()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.profiles
    WHERE id = auth.uid()
      AND system_role = 'college_admin'
  );
$$;

-- Internal helper used by RLS WITH CHECK to prevent privilege escalation
-- without causing recursive RLS evaluation on public.profiles.
CREATE OR REPLACE FUNCTION public.current_user_system_role()
RETURNS public.user_role
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT system_role
  FROM public.profiles
  WHERE id = auth.uid();
$$;

REVOKE ALL ON FUNCTION public.is_college_admin() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.is_college_admin() TO authenticated;

REVOKE ALL ON FUNCTION public.current_user_system_role() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.current_user_system_role() TO authenticated;

-- ----------------------------------------------------------------------------
-- 7. Row Level Security (RLS) on public.profiles
-- ----------------------------------------------------------------------------
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;

-- Authenticated users can read all profiles (campus directory & club rosters)
DROP POLICY IF EXISTS "profiles_select_authenticated" ON public.profiles;
CREATE POLICY "profiles_select_authenticated"
  ON public.profiles
  FOR SELECT
  TO authenticated
  USING (TRUE);

-- Users can only update their own profile and cannot modify/escalate system_role
DROP POLICY IF EXISTS "profiles_update_own_no_role_escalation" ON public.profiles;
CREATE POLICY "profiles_update_own_no_role_escalation"
  ON public.profiles
  FOR UPDATE
  TO authenticated
  USING (auth.uid() = id)
  WITH CHECK (
    auth.uid() = id
    AND system_role = public.current_user_system_role()
  );
