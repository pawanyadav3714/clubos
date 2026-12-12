import { supabase, isSchemaMissingError } from './supabase';

export type MembershipRequestStatus = 'pending' | 'accepted' | 'declined';

export interface ClubMembershipRequest {
  id: string;
  studentUid: string;
  firstName: string;
  lastName: string;
  email: string;
  registrationNumber: string;
  branch: string;
  session: string;
  clubName: string;
  profilePicture: string;
  status: MembershipRequestStatus;
  reviewedBy?: string;
  clubMemberRowId?: string;
  createdAt: string;
  updatedAt: string;
  alertSeen?: boolean;
}

const REQUESTS_STORAGE_KEY = 'clubos_membership_requests_v1';
const FACULTY_PROFILES_STORAGE_KEY = 'clubos_faculty_profiles_v1';
export const MEMBERSHIP_SYNC_EVENT = 'clubos-membership-sync';

function dispatchSyncEvent() {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(MEMBERSHIP_SYNC_EVENT));
  }
}

export function readLocalRequests(): ClubMembershipRequest[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(REQUESTS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeLocalRequests(requests: ClubMembershipRequest[]) {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(REQUESTS_STORAGE_KEY, JSON.stringify(requests));
    dispatchSyncEvent();
  } catch (err) {
    console.warn('Could not persist local membership requests:', err);
  }
}

export function upsertLocalRequest(req: ClubMembershipRequest): ClubMembershipRequest {
  const list = readLocalRequests();
  const idx = list.findIndex((r) => r.studentUid === req.studentUid || r.id === req.id);
  if (idx >= 0) {
    list[idx] = { ...list[idx], ...req };
  } else {
    list.unshift(req);
  }
  writeLocalRequests(list);
  return idx >= 0 ? list[idx] : req;
}

export function markMemberAlertSeen(studentUid: string) {
  const list = readLocalRequests();
  let changed = false;
  const next = list.map((r) => {
    if (r.studentUid === studentUid && !r.alertSeen) {
      changed = true;
      return { ...r, alertSeen: true };
    }
    return r;
  });
  if (changed) writeLocalRequests(next);
}

export function clearLocalRequestForStudent(studentUid: string) {
  const list = readLocalRequests().filter((r) => r.studentUid !== studentUid);
  writeLocalRequests(list);
}

export interface LocalFacultyProfile {
  uid: string;
  firstName: string;
  lastName: string;
  branch: string;
  clubName: string;
  profilePicture: string;
}

export function readLocalFacultyProfile(uid: string): LocalFacultyProfile | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = localStorage.getItem(FACULTY_PROFILES_STORAGE_KEY);
    if (!raw) return null;
    const map = JSON.parse(raw) as Record<string, LocalFacultyProfile>;
    return map[uid] || null;
  } catch {
    return null;
  }
}

export function saveLocalFacultyProfile(profile: LocalFacultyProfile) {
  if (typeof window === 'undefined') return;
  try {
    const raw = localStorage.getItem(FACULTY_PROFILES_STORAGE_KEY);
    const map = raw ? (JSON.parse(raw) as Record<string, LocalFacultyProfile>) : {};
    map[profile.uid] = profile;
    localStorage.setItem(FACULTY_PROFILES_STORAGE_KEY, JSON.stringify(map));
  } catch (err) {
    console.warn('Could not persist local faculty profile:', err);
  }
}

function normalizeClubName(name: string): string {
  return name.toLowerCase().replace(/[^a-z0-9]/g, '');
}

async function findSupabaseClubIdByName(clubName: string): Promise<string | null> {
  const { data, error } = await supabase.from('clubs').select('id, name');
  if (error || !data) return null;

  const target = normalizeClubName(clubName);
  const exact = data.find((c: any) => normalizeClubName(String(c.name || '')) === target);
  if (exact) return exact.id;

  const partial = data.find((c: any) => {
    const candidate = normalizeClubName(String(c.name || ''));
    return candidate.length > 2 && (target.includes(candidate) || candidate.includes(target));
  });
  return partial ? partial.id : null;
}

/**
 * Submits a student's club & verification request.
 * Syncs with CampusConnect v2 tables (profiles, club_members) and legacy tables
 * when available, while persisting reliably so it always reaches the Admin Dashboard.
 */
export async function submitMembershipRequest(input: {
  studentUid: string;
  firstName: string;
  lastName: string;
  email: string;
  registrationNumber: string;
  branch: string;
  session: string;
  clubName: string;
  profilePicture: string;
}): Promise<ClubMembershipRequest> {
  const nowIso = new Date().toISOString();
  const fullName = `${input.firstName} ${input.lastName}`.trim();
  let clubMemberRowId: string | undefined;

  // 1. Update CampusConnect public.profiles (allowed for authenticated user on own row)
  try {
    const { error: profErr } = await supabase
      .from('profiles')
      .update({
        full_name: fullName,
        roll_number: input.registrationNumber.trim() || null,
        department: input.branch,
        avatar_url: input.profilePicture.startsWith('http') ? input.profilePicture : null,
      })
      .eq('id', input.studentUid);
    if (profErr && !isSchemaMissingError(profErr)) {
      console.warn('profiles update warning:', profErr.message);
    }
  } catch {
    // non-fatal
  }

  // 2. Store metadata on auth user for cross-device persistence
  try {
    await supabase.auth.updateUser({
      data: {
        selected_club: input.clubName,
        registration_number: input.registrationNumber.trim(),
        branch: input.branch,
        session: input.session,
        membership_status: 'pending',
      },
    });
  } catch {
    // non-fatal
  }

  // 3. Insert pending club_members row if matching club exists in public.clubs
  try {
    const clubId = await findSupabaseClubIdByName(input.clubName);
    if (clubId) {
      const { data: cmData, error: cmErr } = await supabase
        .from('club_members')
        .upsert(
          {
            club_id: clubId,
            user_id: input.studentUid,
            club_role: 'member',
            designation: `${input.branch} · ${input.session}`,
            status: 'pending',
          },
          { onConflict: 'club_id,user_id' }
        )
        .select('id')
        .maybeSingle();

      if (!cmErr && cmData?.id) {
        clubMemberRowId = cmData.id;
      }
    }
  } catch {
    // non-fatal
  }

  // 4. Legacy tables fallback (only if present in DB)
  try {
    const { error: legacyReqErr } = await supabase.from('student_requests').upsert(
      {
        id: input.studentUid,
        student_uid: input.studentUid,
        first_name: input.firstName,
        last_name: input.lastName,
        registration_number: input.registrationNumber.trim(),
        branch: input.branch,
        session: input.session,
        profile_picture: input.profilePicture,
        status: 'pending',
        created_at: nowIso,
      },
      { onConflict: 'id' }
    );
    if (!legacyReqErr) {
      await supabase.from('student_profiles').upsert(
        {
          uid: input.studentUid,
          first_name: input.firstName,
          last_name: input.lastName,
          registration_number: input.registrationNumber.trim(),
          branch: input.branch,
          session: input.session,
          profile_picture: input.profilePicture,
          is_verified: false,
        },
        { onConflict: 'uid' }
      );
    }
  } catch {
    // non-fatal
  }

  // 5. Persist canonically for instant Admin Dashboard availability
  const saved = upsertLocalRequest({
    id: input.studentUid,
    studentUid: input.studentUid,
    firstName: input.firstName,
    lastName: input.lastName,
    email: input.email,
    registrationNumber: input.registrationNumber.trim(),
    branch: input.branch,
    session: input.session,
    clubName: input.clubName,
    profilePicture: input.profilePicture,
    status: 'pending',
    clubMemberRowId,
    createdAt: nowIso,
    updatedAt: nowIso,
    alertSeen: false,
  });

  return saved;
}

/**
 * Fetches the current student's latest membership request across Supabase and local sync store.
 */
export async function fetchStudentMembershipRequest(
  studentUid: string
): Promise<ClubMembershipRequest | null> {
  const local = readLocalRequests().find((r) => r.studentUid === studentUid) || null;

  // Check Supabase club_members for latest status
  try {
    const { data: cmRows, error: cmErr } = await supabase
      .from('club_members')
      .select('id, status, joined_at, designation, clubs(name)')
      .eq('user_id', studentUid)
      .order('joined_at', { ascending: false })
      .limit(1);

    if (!cmErr && cmRows && cmRows.length > 0) {
      const row: any = cmRows[0];
      const mappedStatus: MembershipRequestStatus =
        row.status === 'approved'
          ? 'accepted'
          : row.status === 'rejected' || row.status === 'removed'
          ? 'declined'
          : 'pending';
      const clubName =
        (Array.isArray(row.clubs) ? row.clubs[0]?.name : row.clubs?.name) ||
        local?.clubName ||
        'Campus Club';

      if (local) {
        if (local.status !== mappedStatus && mappedStatus !== 'pending') {
          return upsertLocalRequest({
            ...local,
            status: mappedStatus,
            clubMemberRowId: row.id,
            clubName,
            alertSeen: mappedStatus === 'accepted' ? false : local.alertSeen,
            updatedAt: new Date().toISOString(),
          });
        }
        return local;
      }
    }
  } catch {
    // ignore
  }

  // Check legacy student_requests if table exists
  try {
    const { data: reqRow, error: reqErr } = await supabase
      .from('student_requests')
      .select('*')
      .eq('student_uid', studentUid)
      .maybeSingle();

    if (!reqErr && reqRow) {
      const mappedStatus: MembershipRequestStatus =
        reqRow.status === 'accepted'
          ? 'accepted'
          : reqRow.status === 'rejected'
          ? 'declined'
          : 'pending';
      return upsertLocalRequest({
        id: reqRow.id || studentUid,
        studentUid,
        firstName: reqRow.first_name ?? local?.firstName ?? '',
        lastName: reqRow.last_name ?? local?.lastName ?? '',
        email: local?.email ?? '',
        registrationNumber: reqRow.registration_number ?? local?.registrationNumber ?? '',
        branch: reqRow.branch ?? local?.branch ?? '',
        session: reqRow.session ?? local?.session ?? '',
        clubName: local?.clubName || localStorage.getItem(`selectedClub_${studentUid}`) || 'Sandhan Club',
        profilePicture: reqRow.profile_picture ?? local?.profilePicture ?? '',
        status: local?.status === 'accepted' || local?.status === 'declined' ? local.status : mappedStatus,
        reviewedBy: local?.reviewedBy,
        createdAt: reqRow.created_at ?? local?.createdAt ?? new Date().toISOString(),
        updatedAt: local?.updatedAt ?? new Date().toISOString(),
        alertSeen: local?.alertSeen ?? false,
      });
    }
  } catch {
    // ignore
  }

  return local;
}

/**
 * Fetches all membership requests for the Admin / Faculty Dashboard,
 * combining Supabase club_members, legacy student_requests, and local sync store.
 */
export async function fetchAllAdminMembershipRequests(): Promise<ClubMembershipRequest[]> {
  const byStudent = new Map<string, ClubMembershipRequest>();

  for (const local of readLocalRequests()) {
    byStudent.set(local.studentUid, local);
  }

  // Merge Supabase club_members rows visible to this admin
  try {
    const { data: cmRows, error: cmErr } = await supabase
      .from('club_members')
      .select(
        'id, user_id, status, joined_at, designation, clubs(name), profiles(full_name, email, roll_number, department, avatar_url)'
      )
      .order('joined_at', { ascending: false });

    if (!cmErr && cmRows) {
      for (const row of cmRows as any[]) {
        const uid = String(row.user_id);
        const existing = byStudent.get(uid);
        const prof = Array.isArray(row.profiles) ? row.profiles[0] : row.profiles;
        const clubObj = Array.isArray(row.clubs) ? row.clubs[0] : row.clubs;
        const fullName = String(prof?.full_name || '').trim();
        const parts = fullName ? fullName.split(/\s+/) : [];
        const status: MembershipRequestStatus =
          row.status === 'approved'
            ? 'accepted'
            : row.status === 'rejected' || row.status === 'removed'
            ? 'declined'
            : 'pending';

        byStudent.set(uid, {
          id: existing?.id || row.id,
          studentUid: uid,
          firstName: existing?.firstName || parts[0] || 'Student',
          lastName: existing?.lastName || parts.slice(1).join(' ') || '',
          email: existing?.email || prof?.email || '',
          registrationNumber: existing?.registrationNumber || prof?.roll_number || 'N/A',
          branch: existing?.branch || prof?.department || 'General',
          session: existing?.session || '2024-28',
          clubName: clubObj?.name || existing?.clubName || 'Campus Club',
          profilePicture: existing?.profilePicture || prof?.avatar_url || '',
          status: existing ? existing.status : status,
          reviewedBy: existing?.reviewedBy,
          clubMemberRowId: row.id,
          createdAt: existing?.createdAt || row.joined_at || new Date().toISOString(),
          updatedAt: existing?.updatedAt || row.joined_at || new Date().toISOString(),
          alertSeen: existing?.alertSeen ?? false,
        });
      }
    }
  } catch {
    // ignore
  }

  // Merge legacy student_requests if present
  try {
    const { data: legacyRows, error: legacyErr } = await supabase
      .from('student_requests')
      .select('*')
      .order('created_at', { ascending: false });

    if (!legacyErr && legacyRows) {
      for (const row of legacyRows as any[]) {
        const uid = String(row.student_uid || row.id);
        const existing = byStudent.get(uid);
        const status: MembershipRequestStatus =
          row.status === 'accepted'
            ? 'accepted'
            : row.status === 'rejected'
            ? 'declined'
            : 'pending';

        byStudent.set(uid, {
          id: row.id || uid,
          studentUid: uid,
          firstName: row.first_name ?? existing?.firstName ?? '',
          lastName: row.last_name ?? existing?.lastName ?? '',
          email: existing?.email ?? '',
          registrationNumber: row.registration_number ?? existing?.registrationNumber ?? '',
          branch: row.branch ?? existing?.branch ?? '',
          session: row.session ?? existing?.session ?? '',
          clubName: existing?.clubName || 'Campus Club',
          profilePicture: row.profile_picture ?? existing?.profilePicture ?? '',
          status: existing ? existing.status : status,
          reviewedBy: existing?.reviewedBy,
          clubMemberRowId: existing?.clubMemberRowId,
          createdAt: row.created_at ?? existing?.createdAt ?? new Date().toISOString(),
          updatedAt: existing?.updatedAt ?? new Date().toISOString(),
          alertSeen: existing?.alertSeen ?? false,
        });
      }
    }
  } catch {
    // ignore
  }

  return Array.from(byStudent.values()).sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
  );
}

/**
 * Admin Accept / Decline action.
 * Updates Supabase tables when available and triggers immediate student notification state.
 */
export async function reviewMembershipRequest(
  request: ClubMembershipRequest,
  decision: 'accepted' | 'declined',
  reviewerName: string
): Promise<ClubMembershipRequest> {
  const nowIso = new Date().toISOString();

  // 1. Update CampusConnect club_members row if present
  try {
    const cmStatus = decision === 'accepted' ? 'approved' : 'rejected';
    if (request.clubMemberRowId) {
      await supabase
        .from('club_members')
        .update({ status: cmStatus })
        .eq('id', request.clubMemberRowId);
    } else {
      const clubId = await findSupabaseClubIdByName(request.clubName);
      if (clubId) {
        await supabase
          .from('club_members')
          .update({ status: cmStatus })
          .eq('club_id', clubId)
          .eq('user_id', request.studentUid);
      }
    }
  } catch {
    // non-fatal
  }

  // 2. Update legacy student_requests + student_profiles if present
  try {
    const legacyStatus = decision === 'accepted' ? 'accepted' : 'rejected';
    const { error: reqErr } = await supabase
      .from('student_requests')
      .update({ status: legacyStatus })
      .eq('student_uid', request.studentUid);

    if (!reqErr && decision === 'accepted') {
      await supabase
        .from('student_profiles')
        .update({ is_verified: true, verified_by: reviewerName })
        .eq('uid', request.studentUid);
    }
  } catch {
    // non-fatal
  }

  // 3. Persist decision locally with alertSeen = false so student immediately gets "Accepted as a member" alert
  const updated = upsertLocalRequest({
    ...request,
    status: decision,
    reviewedBy: reviewerName,
    updatedAt: nowIso,
    alertSeen: false,
  });

  return updated;
}
