import { createClient } from '@supabase/supabase-js';
import supabaseConfig from '../../supabase-config.json';
import type {
  Assignment,
  FacultyProfile,
  StudentProfile,
  StudentRequest,
  Submission,
  User,
} from '../types';

const supabaseUrl =
  (import.meta.env.VITE_SUPABASE_URL as string | undefined) || supabaseConfig.url;
const supabasePublishableKey =
  (import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined) ||
  supabaseConfig.publishableKey;

export const supabase = createClient(supabaseUrl, supabasePublishableKey, {
  auth: {
    flowType: 'pkce',
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: true,
  },
});

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

const warnedMissingTables = new Set<string>();

export function isSchemaMissingError(error: unknown): boolean {
  const errObj = error as { message?: string; code?: string } | null;
  if (!errObj) return false;
  return (
    errObj.code === 'PGRST205' ||
    errObj.code === '42P01' ||
    Boolean(errObj.message?.includes('schema cache'))
  );
}

export function handleSupabaseError(
  error: unknown,
  operationType: OperationType,
  path: string | null
) {
  const errObj = error as { message?: string; code?: string; details?: string } | null;
  const message = errObj?.message || String(error);

  if (isSchemaMissingError(error)) {
    const key = path || 'schema';
    if (!warnedMissingTables.has(key)) {
      warnedMissingTables.add(key);
      console.warn(
        `Supabase table "${key}" is not initialized yet. Run supabase/schema.sql in your Supabase SQL Editor to create the required tables.`
      );
    }
    return;
  }

  console.error(
    `Supabase Error [${errObj?.code || operationType}] on ${path || 'unknown'}: ${message}`,
    errObj?.details || ''
  );
}

/**
 * Validates that an external link uses http: or https: protocol before rendering in href.
 */
export function safeExternalUrl(url?: string | null): string | null {
  if (!url) return null;
  const trimmed = url.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

/**
 * Validates that a file URL is either an http(s) URL or a safe data URI for PDFs/images.
 */
export function safeFileUrl(url?: string | null): string | null {
  if (!url) return null;
  const trimmed = url.trim();
  if (!trimmed) return null;
  if (
    trimmed.startsWith('data:application/pdf;base64,') ||
    trimmed.startsWith('data:image/png;base64,') ||
    trimmed.startsWith('data:image/jpeg;base64,') ||
    trimmed.startsWith('data:image/webp;base64,') ||
    trimmed.startsWith('data:image/gif;base64,')
  ) {
    return trimmed;
  }
  return safeExternalUrl(trimmed);
}

// --- Row mappers (PostgreSQL snake_case <-> TypeScript camelCase) ---

export function mapUserRow(row: any): User {
  return {
    uid: row.uid,
    role: row.role,
    firstName: row.first_name ?? '',
    lastName: row.last_name ?? '',
    email: row.email ?? '',
  };
}

export function mapProfileRowToUser(
  row: any,
  authUser?: { id?: string; email?: string | null; user_metadata?: Record<string, any> } | null,
  fallbackRole?: 'student' | 'faculty'
): User {
  const meta = authUser?.user_metadata || {};
  const fullName = String(row?.full_name || meta.full_name || meta.name || '').trim();
  const parts = fullName ? fullName.split(/\s+/) : [];
  const firstName = String(meta.firstName || meta.first_name || parts[0] || 'User');
  const lastName = String(meta.lastName || meta.last_name || parts.slice(1).join(' ') || '');

  const sysRole = String(row?.system_role || '');
  const resolvedRole: 'student' | 'faculty' =
    sysRole === 'college_admin' || sysRole === 'club_admin'
      ? 'faculty'
      : meta.role === 'faculty' || fallbackRole === 'faculty'
      ? 'faculty'
      : 'student';

  return {
    uid: String(row?.id || authUser?.id || ''),
    role: resolvedRole,
    firstName,
    lastName,
    email: String(row?.email || authUser?.email || ''),
  };
}

/**
 * Loads the signed-in user's profile from public.profiles (CampusConnect schema),
 * falling back gracefully to legacy public.users or Auth session metadata
 * without logging PGRST205 schema-cache errors.
 */
export async function fetchOrSyncAppUser(
  authUser: { id: string; email?: string | null; user_metadata?: Record<string, any> },
  preferredRole?: 'student' | 'faculty'
): Promise<User> {
  const meta = authUser.user_metadata || {};
  const pendingRole =
    typeof window !== 'undefined' ? sessionStorage.getItem('pendingAuthRole') : null;
  const fallbackRole: 'student' | 'faculty' =
    preferredRole ||
    (meta.role === 'faculty' || pendingRole === 'faculty' ? 'faculty' : 'student');

  if (typeof window !== 'undefined' && pendingRole) {
    sessionStorage.removeItem('pendingAuthRole');
  }

  // 1. Primary table: public.profiles (01_users_profiles.sql)
  const { data: profileRow, error: profileErr } = await supabase
    .from('profiles')
    .select('id, full_name, email, system_role')
    .eq('id', authUser.id)
    .maybeSingle();

  if (!profileErr) {
    if (profileRow) {
      return mapProfileRowToUser(profileRow, authUser, fallbackRole);
    }
    // Profile row not yet provisioned by trigger; derive cleanly from auth metadata
    return mapProfileRowToUser(null, authUser, fallbackRole);
  }

  if (!isSchemaMissingError(profileErr)) {
    handleSupabaseError(profileErr, OperationType.GET, `profiles/${authUser.id}`);
  }

  // 2. Fallback for legacy public.users schema
  const { data: legacyUser, error: legacyErr } = await supabase
    .from('users')
    .select('*')
    .eq('uid', authUser.id)
    .maybeSingle();

  if (!legacyErr && legacyUser) {
    return mapUserRow(legacyUser);
  }

  if (legacyErr && !isSchemaMissingError(legacyErr)) {
    handleSupabaseError(legacyErr, OperationType.GET, `users/${authUser.id}`);
  }

  // 3. Always succeed with authenticated Supabase user metadata
  return mapProfileRowToUser(null, authUser, fallbackRole);
}

export function mapStudentProfileRow(row: any): StudentProfile {
  return {
    uid: row.uid,
    firstName: row.first_name ?? '',
    lastName: row.last_name ?? '',
    registrationNumber: row.registration_number ?? '',
    branch: row.branch ?? '',
    session: row.session ?? '',
    profilePicture: row.profile_picture ?? '',
    isVerified: Boolean(row.is_verified),
    verifiedBy: row.verified_by ?? undefined,
  };
}

export function mapFacultyProfileRow(row: any): FacultyProfile {
  return {
    uid: row.uid,
    firstName: row.first_name ?? '',
    lastName: row.last_name ?? '',
    branch: row.branch ?? '',
    profilePicture: row.profile_picture ?? '',
  };
}

export function mapStudentRequestRow(row: any): StudentRequest {
  return {
    id: row.id,
    studentUid: row.student_uid,
    firstName: row.first_name ?? '',
    lastName: row.last_name ?? '',
    registrationNumber: row.registration_number ?? '',
    branch: row.branch ?? '',
    session: row.session ?? '',
    profilePicture: row.profile_picture ?? '',
    status: row.status,
    createdAt: row.created_at,
  };
}

export function mapAssignmentRow(row: any): Assignment {
  return {
    id: row.id,
    facultyId: row.faculty_id,
    facultyName: row.faculty_name ?? undefined,
    branch: row.branch ?? '',
    branches: Array.isArray(row.branches) ? row.branches : undefined,
    session: row.session ?? '',
    title: row.title ?? '',
    description: row.description ?? '',
    fileUrl: row.file_url ?? undefined,
    date: row.date ?? '',
    createdAt: row.created_at,
  };
}

export function mapSubmissionRow(row: any): Submission {
  return {
    id: row.id,
    assignmentId: row.assignment_id,
    studentId: row.student_id,
    studentName: row.student_name ?? '',
    textResponse: row.text_response ?? undefined,
    fileUrl: row.file_url ?? undefined,
    status: row.status,
    submittedAt: row.submitted_at,
    updatedAt: row.updated_at,
  };
}

export interface PublicAnnouncementRow {
  id: string;
  title: string;
  content: string;
  link?: string;
  linkText?: string;
  adminName?: string;
  createdAt: string;
}

export function mapAnnouncementRow(row: any): PublicAnnouncementRow {
  return {
    id: row.id,
    title: row.title ?? '',
    content: row.content ?? '',
    link: row.link ?? undefined,
    linkText: row.link_text ?? undefined,
    adminName: row.admin_name ?? undefined,
    createdAt: row.created_at,
  };
}

export interface ExamAlertRow {
  id: string;
  title: string;
  content: string;
  facultyName?: string;
  targetBranches: string[];
  targetSessions: string[];
  fileData?: string;
  createdAt: string;
}

export function mapExamAlertRow(row: any): ExamAlertRow {
  return {
    id: row.id,
    title: row.title ?? '',
    content: row.content ?? '',
    facultyName: row.faculty_name ?? undefined,
    targetBranches: Array.isArray(row.target_branches) ? row.target_branches : [],
    targetSessions: Array.isArray(row.target_sessions) ? row.target_sessions : [],
    fileData: row.file_data ?? undefined,
    createdAt: row.created_at,
  };
}

export function mapClubRequestRow(row: any) {
  return {
    id: row.id,
    clubId: row.club_id,
    firstName: row.first_name ?? '',
    lastName: row.last_name ?? '',
    branch: row.branch ?? '',
    session: row.session ?? '',
    registrationNo: row.registration_no ?? '',
    mobileNo: row.mobile_no ?? '',
    post: row.post ?? 'Member',
    status: row.status,
    createdAt: row.created_at,
  };
}

export function mapClubStudentRow(row: any) {
  return {
    id: row.id,
    clubId: row.club_id,
    firstName: row.first_name ?? '',
    lastName: row.last_name ?? '',
    branch: row.branch ?? '',
    session: row.session ?? '',
    registrationNo: row.registration_no ?? '',
    mobileNo: row.mobile_no ?? '',
    post: row.post ?? 'Member',
    approvedAt: row.approved_at,
  };
}

export function mapClubAdminRow(row: any) {
  return {
    id: row.id,
    clubId: row.club_id,
    firstName: row.first_name ?? '',
    lastName: row.last_name ?? '',
    mobileNo: row.mobile_no ?? '',
    registrationNo: row.registration_no ?? '',
    branch: row.branch ?? '',
    session: row.session ?? '',
    createdAt: row.created_at,
  };
}

export function mapClubEventRow(row: any) {
  return {
    id: row.id,
    clubId: row.club_id,
    title: row.title ?? '',
    description: row.description ?? '',
    createdAt: row.created_at,
  };
}

export function formatTimestamp(value: unknown, mode: 'date' | 'datetime' = 'date'): string {
  if (!value) return 'Just now';
  const date = value instanceof Date ? value : new Date(String(value));
  if (Number.isNaN(date.getTime())) return 'Just now';
  return mode === 'datetime' ? date.toLocaleString() : date.toLocaleDateString();
}
