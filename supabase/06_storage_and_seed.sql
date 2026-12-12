-- ============================================================================
-- CampusConnect — Module 06: Storage Buckets, Analytics View & Seed Data
-- File: 06_storage_and_seed.sql
-- Prerequisites: 01_users_profiles.sql through 05_notices_calendar_notifications.sql
-- Target: Supabase PostgreSQL 15+
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. Supabase Storage Buckets (Public)
-- ----------------------------------------------------------------------------
INSERT INTO storage.buckets (id, name, public)
VALUES
  ('club-assets', 'club-assets', TRUE),
  ('notice-attachments', 'notice-attachments', TRUE),
  ('certificates', 'certificates', TRUE)
ON CONFLICT (id) DO UPDATE
SET public = EXCLUDED.public;

-- Helper: checks whether authenticated caller is a college_admin OR a club admin
-- (if the storage object path starts with "<club_uuid>/...", scopes permission to that club)
CREATE OR REPLACE FUNCTION public.can_manage_storage_object(object_name TEXT)
RETURNS BOOLEAN
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_first_folder TEXT;
BEGIN
  IF auth.uid() IS NULL THEN
    RETURN FALSE;
  END IF;

  IF public.is_college_admin() THEN
    RETURN TRUE;
  END IF;

  v_first_folder := split_part(COALESCE(object_name, ''), '/', 1);

  -- If uploaded under "<club_uuid>/...", enforce admin rights for that specific club
  IF v_first_folder ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' THEN
    RETURN public.is_club_admin(v_first_folder::UUID);
  END IF;

  -- Otherwise allow any approved club lead/president
  RETURN EXISTS (
    SELECT 1
    FROM public.club_members cm
    WHERE cm.user_id = auth.uid()
      AND cm.status = 'approved'
      AND cm.club_role IN ('lead', 'president')
  );
END;
$$;

REVOKE ALL ON FUNCTION public.can_manage_storage_object(TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.can_manage_storage_object(TEXT) TO authenticated;

-- Storage RLS Policies on storage.objects
-- Wrapped safely in case hosted Supabase restricts storage.objects policy DDL to Dashboard UI
DO $$
BEGIN
  DROP POLICY IF EXISTS "campusconnect_storage_public_read" ON storage.objects;
  CREATE POLICY "campusconnect_storage_public_read"
    ON storage.objects
    FOR SELECT
    TO public
    USING (bucket_id IN ('club-assets', 'notice-attachments', 'certificates'));

  DROP POLICY IF EXISTS "campusconnect_storage_admin_insert" ON storage.objects;
  CREATE POLICY "campusconnect_storage_admin_insert"
    ON storage.objects
    FOR INSERT
    TO authenticated
    WITH CHECK (
      bucket_id IN ('club-assets', 'notice-attachments', 'certificates')
      AND public.can_manage_storage_object(name)
    );

  DROP POLICY IF EXISTS "campusconnect_storage_admin_update" ON storage.objects;
  CREATE POLICY "campusconnect_storage_admin_update"
    ON storage.objects
    FOR UPDATE
    TO authenticated
    USING (
      bucket_id IN ('club-assets', 'notice-attachments', 'certificates')
      AND public.can_manage_storage_object(name)
    )
    WITH CHECK (
      bucket_id IN ('club-assets', 'notice-attachments', 'certificates')
      AND public.can_manage_storage_object(name)
    );

  DROP POLICY IF EXISTS "campusconnect_storage_admin_delete" ON storage.objects;
  CREATE POLICY "campusconnect_storage_admin_delete"
    ON storage.objects
    FOR DELETE
    TO authenticated
    USING (
      bucket_id IN ('club-assets', 'notice-attachments', 'certificates')
      AND public.can_manage_storage_object(name)
    );
EXCEPTION
  WHEN insufficient_privilege THEN
    RAISE NOTICE 'Skipped storage.objects policies due to table ownership restrictions; add them via Supabase Dashboard -> Storage -> Policies.';
END
$$;

-- ----------------------------------------------------------------------------
-- 2. Analytics View: public.club_analytics_summary
-- ----------------------------------------------------------------------------
CREATE OR REPLACE VIEW public.club_analytics_summary
WITH (security_invoker = true)
AS
WITH event_stats AS (
  SELECT
    e.club_id,
    COUNT(e.id)::INT AS total_events
  FROM public.events e
  WHERE e.club_id IS NOT NULL
  GROUP BY e.club_id
),
registration_stats AS (
  SELECT
    e.club_id,
    COUNT(er.id)::INT AS total_registrations
  FROM public.events e
  JOIN public.event_registrations er ON er.event_id = e.id
  WHERE e.club_id IS NOT NULL
  GROUP BY e.club_id
),
rating_stats AS (
  SELECT
    e.club_id,
    ROUND(AVG(ef.rating)::NUMERIC, 2) AS avg_event_rating
  FROM public.events e
  JOIN public.event_feedback ef ON ef.event_id = e.id
  WHERE e.club_id IS NOT NULL
  GROUP BY e.club_id
)
SELECT
  c.id                                  AS club_id,
  c.name                                AS name,
  c.member_count                        AS member_count,
  COALESCE(es.total_events, 0)          AS total_events,
  COALESCE(rs.total_registrations, 0)   AS total_registrations,
  COALESCE(rts.avg_event_rating, 0.00)  AS avg_event_rating
FROM public.clubs c
LEFT JOIN event_stats        es  ON es.club_id  = c.id
LEFT JOIN registration_stats rs  ON rs.club_id  = c.id
LEFT JOIN rating_stats       rts ON rts.club_id = c.id;

GRANT SELECT ON public.club_analytics_summary TO authenticated;

-- ----------------------------------------------------------------------------
-- 3. Seed Data (Idempotent via deterministic UUIDs & ON CONFLICT DO NOTHING)
-- ----------------------------------------------------------------------------

-- 3a. 4 Sample Clubs (Technical, Cultural, Sports, Entrepreneurship)
INSERT INTO public.clubs (
  id,
  name,
  slug,
  tagline,
  description,
  domain,
  faculty_coordinator_name,
  faculty_coordinator_email,
  social_links,
  is_active
)
VALUES
  (
    '11111111-1111-4111-8111-111111111101',
    'CODE-HACK Club',
    'code-hack-club',
    'Build, Ship, and Compete in Code',
    'The official coding, open-source, AI, and hackathon society hosting hands-on workshops, coding contests, and real-world engineering projects.',
    'technical',
    'Dr. Rajesh Kumar',
    'rajesh.kumar@campusconnect.edu',
    '{"github": "https://github.com/codehack-campus", "instagram": "https://instagram.com/codehack_campus"}'::JSONB,
    TRUE
  ),
  (
    '11111111-1111-4111-8111-111111111102',
    'Arts & Culture Society',
    'arts-and-culture',
    'Celebrating Music, Theatre, and Expression',
    'Bringing campus creativity alive through annual cultural fests, live music nights, fine arts exhibitions, and stage performances.',
    'cultural',
    'Prof. Ananya Verma',
    'ananya.verma@campusconnect.edu',
    '{"instagram": "https://instagram.com/arts_campusconnect", "youtube": "https://youtube.com/@artscampusconnect"}'::JSONB,
    TRUE
  ),
  (
    '11111111-1111-4111-8111-111111111103',
    'Campus Athletics & Sports Club',
    'campus-sports-club',
    'Strength, Discipline, and Team Spirit',
    'Coordinating inter-branch tournaments, athletics meets, cricket, football, badminton, and campus fitness drives year-round.',
    'sports',
    'Mr. Vikram Singh',
    'vikram.singh@campusconnect.edu',
    '{"instagram": "https://instagram.com/sports_campusconnect"}'::JSONB,
    TRUE
  ),
  (
    '11111111-1111-4111-8111-111111111104',
    'E-Cell Innovation Hub',
    'e-cell-hub',
    'From Dorm-Room Ideas to Scalable Ventures',
    'Empowering student founders through startup bootcamps, investor pitch days, mentorship clinics, and entrepreneurship challenges.',
    'entrepreneurship',
    'Dr. Meera Nair',
    'meera.nair@campusconnect.edu',
    '{"linkedin": "https://linkedin.com/company/ecell-campusconnect", "instagram": "https://instagram.com/ecell_campusconnect"}'::JSONB,
    TRUE
  )
ON CONFLICT DO NOTHING;

-- 3b. 3 Upcoming Events & 1 Archived Event
-- Note: Inserting into public.events triggers automatic sync into public.college_calendar
INSERT INTO public.events (
  id,
  club_id,
  title,
  description,
  event_type,
  venue,
  start_time,
  end_time,
  registration_deadline,
  max_capacity,
  is_archived,
  achievements_summary
)
VALUES
  (
    '22222222-2222-4222-8222-222222222201',
    '11111111-1111-4111-8111-111111111101',
    'Full-Stack & PostgreSQL Hands-On Workshop',
    'Build and deploy a production web application using React, TypeScript, and Supabase Row Level Security in a 3-hour guided lab.',
    'workshop',
    'CSE Seminar Hall — Block B',
    NOW() + INTERVAL '7 days',
    NOW() + INTERVAL '7 days' + INTERVAL '3 hours',
    NOW() + INTERVAL '6 days',
    120,
    FALSE,
    NULL
  ),
  (
    '22222222-2222-4222-8222-222222222202',
    '11111111-1111-4111-8111-111111111104',
    'Campus Startup Idea-thon 2026',
    '24-hour product ideation and pitch competition judged by alumni founders and industry mentors.',
    'hackathon',
    'Innovation Incubation Center',
    NOW() + INTERVAL '14 days',
    NOW() + INTERVAL '15 days',
    NOW() + INTERVAL '12 days',
    150,
    FALSE,
    NULL
  ),
  (
    '22222222-2222-4222-8222-222222222203',
    '11111111-1111-4111-8111-111111111102',
    'Tarang — Annual Cultural Showcase',
    'An evening of classical fusion, acoustic bands, street dance, and student theater at the main campus auditorium.',
    'cultural_fest',
    'Central Auditorium',
    NOW() + INTERVAL '21 days',
    NOW() + INTERVAL '21 days' + INTERVAL '4 hours',
    NOW() + INTERVAL '19 days',
    400,
    FALSE,
    NULL
  ),
  (
    '22222222-2222-4222-8222-222222222204',
    '11111111-1111-4111-8111-111111111101',
    'AlgoSprint Inter-College Coding Contest',
    'Flagship 4-hour competitive programming contest testing data structures, dynamic programming, and graph algorithms.',
    'competition',
    'Central Computing Lab 1 & 2',
    NOW() - INTERVAL '45 days',
    NOW() - INTERVAL '45 days' + INTERVAL '4 hours',
    NOW() - INTERVAL '47 days',
    180,
    TRUE,
    '168 participants across 4 branches competed; top 3 teams qualified for regional ICPC preliminaries with a 94% completion rate.'
  )
ON CONFLICT DO NOTHING;

-- 3c. 2 Open Recruitment Drives with custom_questions JSONB
INSERT INTO public.recruitments (
  id,
  club_id,
  title,
  description,
  open_positions,
  eligibility_criteria,
  custom_questions,
  deadline,
  status
)
VALUES
  (
    '33333333-3333-4333-8333-333333333301',
    '11111111-1111-4111-8111-111111111101',
    'CODE-HACK Core Technical Team Recruitment',
    'Join our core engineering and design squad to build campus software, organize hackathons, and mentor junior cohorts.',
    ARRAY['Frontend Developer', 'Backend & Database Engineer', 'UI/UX Designer', 'Event Organiser'],
    'Open to Semester 2–6 students from all branches with a passion for building software.',
    '[
      {"id": "q1", "label": "Link to your GitHub profile or best project", "type": "url", "required": true},
      {"id": "q2", "label": "Which programming languages or tools are you most comfortable with?", "type": "text", "required": true},
      {"id": "q3", "label": "Describe one technical problem you solved recently.", "type": "textarea", "required": true}
    ]'::JSONB,
    NOW() + INTERVAL '20 days',
    'open'
  ),
  (
    '33333333-3333-4333-8333-333333333302',
    '11111111-1111-4111-8111-111111111104',
    'E-Cell Operations, Design & Media Cohort',
    'Help lead startup pitch events, sponsor outreach, visual branding, and founder interviews across campus.',
    ARRAY['Graphic Designer', 'Video Editor', 'Community Lead', 'Sponsorship Coordinator'],
    'Open to Semester 1–6 students from any department.',
    '[
      {"id": "q1", "label": "Why do you want to join E-Cell Innovation Hub?", "type": "textarea", "required": true},
      {"id": "q2", "label": "Share a portfolio, reel, or past event you coordinated (optional)", "type": "url", "required": false},
      {"id": "q3", "label": "Weekly hours you can commit to club activities", "type": "select", "options": ["3-5 hrs", "5-8 hrs", "8+ hrs"], "required": true}
    ]'::JSONB,
    NOW() + INTERVAL '25 days',
    'open'
  )
ON CONFLICT DO NOTHING;

-- 3d. 3 Pinned College & Club Announcements
INSERT INTO public.announcements (
  id,
  club_id,
  title,
  content,
  scope,
  is_pinned,
  attachment_url
)
VALUES
  (
    '44444444-4444-4444-8444-444444444401',
    NULL,
    'CampusConnect Academic & Club Activity Guidelines',
    'All student clubs must publish upcoming events and recruitment drives on CampusConnect at least 7 days prior to the schedule for centralized calendar visibility and QR attendance tracking.',
    'college_wide',
    TRUE,
    NULL
  ),
  (
    '44444444-4444-4444-8444-444444444402',
    '11111111-1111-4111-8111-111111111101',
    'Lab Slot Confirmation for Full-Stack Workshop',
    'Registered attendees for the Full-Stack & PostgreSQL Workshop must bring their QR ticket on CampusConnect and a laptop with Node.js 20+ installed.',
    'club',
    TRUE,
    NULL
  ),
  (
    '44444444-4444-4444-8444-444444444403',
    '11111111-1111-4111-8111-111111111104',
    'Idea-thon Team Formation & Pitch Template Released',
    'Teams of 2 to 4 members can now submit their problem statements ahead of Campus Startup Idea-thon 2026. Finalists will receive direct incubation mentorship.',
    'club',
    TRUE,
    NULL
  )
ON CONFLICT DO NOTHING;

-- 3e. 5 College Calendar Entries (Exams, Holidays, Tech Fest)
INSERT INTO public.college_calendar (
  id,
  title,
  description,
  entry_type,
  start_date,
  end_date,
  linked_event_id
)
VALUES
  (
    '55555555-5555-4555-8555-555555555501',
    'Mid-Semester Examinations',
    'Centralized mid-semester assessment week for all B.Tech branches (Semesters 1–8).',
    'examination',
    NOW() + INTERVAL '30 days',
    NOW() + INTERVAL '35 days',
    NULL
  ),
  (
    '55555555-5555-4555-8555-555555555502',
    'End-Semester Theory & Practical Examinations',
    'University final examinations and external lab viva schedules across all departments.',
    'examination',
    NOW() + INTERVAL '75 days',
    NOW() + INTERVAL '88 days',
    NULL
  ),
  (
    '55555555-5555-4555-8555-555555555503',
    'Republic Day Holiday',
    'National holiday with morning flag hoisting ceremony and parade at the campus ground.',
    'holiday',
    '2027-01-26 00:00:00+05:30'::TIMESTAMPTZ,
    '2027-01-26 23:59:59+05:30'::TIMESTAMPTZ,
    NULL
  ),
  (
    '55555555-5555-4555-8555-555555555504',
    'Independence Day Holiday',
    'National holiday & campus cultural tribute.',
    'holiday',
    '2027-08-15 00:00:00+05:30'::TIMESTAMPTZ,
    '2027-08-15 23:59:59+05:30'::TIMESTAMPTZ,
    NULL
  ),
  (
    '55555555-5555-4555-8555-555555555505',
    'Technova — Annual Campus Tech Fest',
    'Three-day flagship festival featuring robotics arenas, hackathons, hardware expos, and keynote talks.',
    'festival',
    NOW() + INTERVAL '45 days',
    NOW() + INTERVAL '47 days',
    NULL
  )
ON CONFLICT DO NOTHING;
