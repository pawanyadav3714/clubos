import React, { useState, useEffect, useCallback } from 'react';
import {
  supabase,
  handleSupabaseError,
  OperationType,
  mapStudentProfileRow,
  mapExamAlertRow,
  mapAssignmentRow,
  mapSubmissionRow,
  safeFileUrl,
} from '../lib/supabase';
import {
  ClubMembershipRequest,
  MEMBERSHIP_SYNC_EVENT,
  clearLocalRequestForStudent,
  fetchStudentMembershipRequest,
  markMemberAlertSeen,
  submitMembershipRequest,
} from '../lib/membershipRequests';
import { User, StudentProfile, BRANCHES, SESSIONS } from '../types';
import { OFFICIAL_CLUBS } from '../constants';
import {
  Camera,
  Send,
  CheckCircle,
  Clock,
  AlertCircle,
  Calendar,
  BookOpen,
  ClipboardList,
  LogOut,
  ArrowLeft,
  Eye,
  Building2,
  XCircle,
  X,
  BellRing,
} from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import { compressImage } from '../lib/imageUtils';
import AttendanceTracker from '../components/AttendanceTracker';
import AssignmentTracker from '../components/AssignmentTracker';
import DoomBlueprintBackdrop from '../components/DoomBlueprintBackdrop';

const defaultProfileImg = 'https://api.dicebear.com/7.x/initials/svg?seed=Profile';

interface StudentDashboardProps {
  user: User;
}

const DASHBOARD_ITEMS = [
  {
    id: 'attendance',
    label: 'Attendance',
    icon: <Calendar className="w-6 h-6" />,
    accent: 'bg-emerald-400/15 border-emerald-400/35 text-emerald-300',
  },
  {
    id: 'assignments',
    label: 'Assignments',
    icon: <ClipboardList className="w-6 h-6" />,
    accent: 'bg-amber-400/15 border-amber-300/35 text-amber-300',
  },
  {
    id: 'exams',
    label: 'Upcoming Exams',
    icon: <BookOpen className="w-6 h-6" />,
    accent: 'bg-teal-400/15 border-teal-400/35 text-teal-300',
  },
];

export default function StudentDashboard({ user }: StudentDashboardProps) {
  const navigate = useNavigate();
  const [profile, setProfile] = useState<StudentProfile | null>(null);
  const [membershipRequest, setMembershipRequest] = useState<ClubMembershipRequest | null>(null);
  const [loading, setLoading] = useState(true);
  const [showAcceptedAlert, setShowAcceptedAlert] = useState(false);
  const [hasToastedAccepted, setHasToastedAccepted] = useState(false);
  const [activeView, setActiveView] = useState<'main' | 'attendance' | 'assignments' | 'exams'>('main');

  // Registration Form State
  const [regNumber, setRegNumber] = useState('');
  const [branch, setBranch] = useState(BRANCHES[0]);
  const [session, setSession] = useState(SESSIONS[0]);
  const [selectedClub, setSelectedClub] = useState<string>(
    () =>
      localStorage.getItem(`selectedClub_${user.uid}`) ||
      localStorage.getItem('clubos_selected_club') ||
      OFFICIAL_CLUBS[0]
  );
  const [profilePic, setProfilePic] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [hoveredAlertId, setHoveredAlertId] = useState<string | null>(null);
  const [selectedAlert, setSelectedAlert] = useState<any | null>(null);

  const getInitials = (first: string, last: string) => {
    return `${first.charAt(0)}${last.charAt(0)}`.toUpperCase();
  };

  const [items] = useState(DASHBOARD_ITEMS);
  const [pendingAssignmentsCount, setPendingAssignmentsCount] = useState(0);
  const [alerts, setAlerts] = useState<any[]>([]);

  const loadMembershipState = useCallback(async () => {
    const [latestReq, profileRes] = await Promise.all([
      fetchStudentMembershipRequest(user.uid),
      supabase.from('student_profiles').select('*').eq('uid', user.uid).maybeSingle(),
    ]);

    let resolvedProfile: StudentProfile | null = null;
    if (!profileRes.error && profileRes.data) {
      resolvedProfile = mapStudentProfileRow(profileRes.data);
    }

    if (latestReq) {
      setMembershipRequest(latestReq);
      if (latestReq.clubName) {
        setSelectedClub(latestReq.clubName);
      }

      if (!resolvedProfile) {
        resolvedProfile = {
          uid: user.uid,
          firstName: latestReq.firstName || user.firstName,
          lastName: latestReq.lastName || user.lastName,
          registrationNumber: latestReq.registrationNumber,
          branch: latestReq.branch,
          session: latestReq.session,
          profilePicture: latestReq.profilePicture || defaultProfileImg,
          isVerified: latestReq.status === 'accepted',
          verifiedBy: latestReq.reviewedBy,
        };
      } else if (latestReq.status === 'accepted' && !resolvedProfile.isVerified) {
        resolvedProfile = {
          ...resolvedProfile,
          isVerified: true,
          verifiedBy: latestReq.reviewedBy || resolvedProfile.verifiedBy || 'Admin',
        };
      }

      if (latestReq.status === 'accepted' && !latestReq.alertSeen) {
        setShowAcceptedAlert(true);
        if (!hasToastedAccepted) {
          toast.success('Accepted as a member!', { duration: 6000 });
          setHasToastedAccepted(true);
        }
      }
    } else {
      setMembershipRequest(null);
    }

    setProfile(resolvedProfile);
    setLoading(false);
  }, [user.uid, user.firstName, user.lastName, hasToastedAccepted]);

  useEffect(() => {
    void loadMembershipState();

    const handleSync = () => {
      void loadMembershipState();
    };
    window.addEventListener(MEMBERSHIP_SYNC_EVENT, handleSync);
    window.addEventListener('storage', handleSync);

    const channel = supabase
      .channel(`student-dashboard-${user.uid}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'club_members', filter: `user_id=eq.${user.uid}` },
        () => {
          void loadMembershipState();
        }
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'student_profiles', filter: `uid=eq.${user.uid}` },
        () => {
          void loadMembershipState();
        }
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'student_requests', filter: `student_uid=eq.${user.uid}` },
        () => {
          void loadMembershipState();
        }
      )
      .subscribe();

    return () => {
      window.removeEventListener(MEMBERSHIP_SYNC_EVENT, handleSync);
      window.removeEventListener('storage', handleSync);
      void supabase.removeChannel(channel);
    };
  }, [user.uid, loadMembershipState]);

  useEffect(() => {
    if (!profile || !profile.isVerified) return;
    let active = true;

    const fetchStudentData = async () => {
      const [alertsRes, assignmentsRes, submissionsRes] = await Promise.all([
        supabase
          .from('examination_alerts')
          .select('*')
          .order('created_at', { ascending: false }),
        supabase.from('assignments').select('*').eq('session', profile.session),
        supabase.from('submissions').select('*').eq('student_id', profile.uid),
      ]);

      if (alertsRes.error) {
        handleSupabaseError(alertsRes.error, OperationType.LIST, 'examination_alerts');
      } else if (active && alertsRes.data) {
        const allAlerts = alertsRes.data.map(mapExamAlertRow);
        setAlerts(
          allAlerts.filter(
            (a) =>
              a.targetBranches.includes(profile.branch) &&
              (a.targetSessions.length === 0 || a.targetSessions.includes(profile.session))
          )
        );
      }

      if (assignmentsRes.error) {
        handleSupabaseError(assignmentsRes.error, OperationType.LIST, 'assignments');
      }
      if (submissionsRes.error) {
        handleSupabaseError(submissionsRes.error, OperationType.LIST, 'submissions');
      }

      if (active && assignmentsRes.data && submissionsRes.data) {
        const currentAssignments = assignmentsRes.data.map(mapAssignmentRow);
        const currentSubmissions = submissionsRes.data.map(mapSubmissionRow);
        const assignedIds = currentAssignments
          .filter((a) => a.branches?.includes(profile.branch) || a.branch === profile.branch)
          .map((a) => a.id);
        const submittedIds = currentSubmissions.map((s) => s.assignmentId);
        const pendingIds = assignedIds.filter((id) => !submittedIds.includes(id));
        setPendingAssignmentsCount(pendingIds.length);
      }
    };

    void fetchStudentData();

    return () => {
      active = false;
    };
  }, [profile]);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      try {
        const compressed = await compressImage(file);
        setProfilePic(compressed);
      } catch (err) {
        console.error('Compression failed:', err);
        const reader = new FileReader();
        reader.onloadend = () => {
          setProfilePic(reader.result as string);
        };
        reader.readAsDataURL(file);
      }
    }
  };

  const handleClubChange = (club: string) => {
    setSelectedClub(club);
    localStorage.setItem(`selectedClub_${user.uid}`, club);
    localStorage.setItem('clubos_selected_club', club);
  };

  const handleSubmitProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!regNumber.trim()) {
      toast.error('Please enter your registration number.');
      return;
    }

    setSubmitting(true);
    try {
      const picture = profilePic || defaultProfileImg;
      localStorage.setItem(`selectedClub_${user.uid}`, selectedClub);
      localStorage.setItem('clubos_selected_club', selectedClub);

      const saved = await submitMembershipRequest({
        studentUid: user.uid,
        firstName: user.firstName,
        lastName: user.lastName,
        email: user.email,
        registrationNumber: regNumber.trim(),
        branch,
        session,
        clubName: selectedClub,
        profilePicture: picture,
      });

      setMembershipRequest(saved);
      setProfile({
        uid: user.uid,
        firstName: saved.firstName,
        lastName: saved.lastName,
        registrationNumber: saved.registrationNumber,
        branch: saved.branch,
        session: saved.session,
        profilePicture: saved.profilePicture,
        isVerified: false,
      });
      toast.success('Request submitted to Admin Dashboard for approval!');
    } catch (err) {
      console.error('Error submitting request:', err);
      toast.error('Could not submit request. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleReapply = () => {
    clearLocalRequestForStudent(user.uid);
    setMembershipRequest(null);
    setProfile(null);
    setShowAcceptedAlert(false);
    setHasToastedAccepted(false);
  };

  const handleDismissAcceptedAlert = () => {
    markMemberAlertSeen(user.uid);
    setShowAcceptedAlert(false);
  };

  const handleLogout = async () => {
    await supabase.auth.signOut();
    navigate('/');
  };

  const renderUserMenu = () => (
    <div className="fixed top-4 right-4 md:top-6 md:right-6 z-50">
      <button
        onClick={() => setIsMenuOpen(!isMenuOpen)}
        className="flex items-center justify-center w-12 h-12 md:w-14 md:h-14 bg-[#071822]/95 font-display font-bold text-base md:text-lg tracking-wider text-amber-100 border border-emerald-400/40 shadow-[0_8px_30px_rgba(0,0,0,0.6)] hover:border-emerald-300 hover:bg-emerald-400/15 active:scale-95 transition-all"
      >
        {getInitials(user.firstName, user.lastName)}
      </button>

      <AnimatePresence>
        {isMenuOpen && (
          <>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setIsMenuOpen(false)}
              className="fixed inset-0 z-[-1]"
            />
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 10 }}
              className="absolute right-0 mt-3 w-72 bg-[#06141d] border border-emerald-400/30 shadow-2xl p-5 overflow-hidden"
            >
              <div className="space-y-4 text-left">
                <div className="flex flex-col gap-1">
                  <span className="font-mono text-[10px] font-semibold text-emerald-300/80 uppercase tracking-[0.22em]">
                    Account
                  </span>
                  <p className="text-sm font-semibold text-slate-100 truncate">{user.email}</p>
                </div>

                <div className="h-px bg-emerald-400/15" />

                <button
                  onClick={() => navigate('/')}
                  className="w-full flex items-center justify-between px-3.5 py-2.5 bg-[#040e15] border border-emerald-400/20 hover:border-emerald-300/50 text-slate-200 hover:text-emerald-200 font-mono text-xs uppercase tracking-[0.16em] transition-all"
                >
                  <span>Home</span>
                  <ArrowLeft className="w-4 h-4" />
                </button>

                <button
                  onClick={handleLogout}
                  className="w-full flex items-center justify-between group px-3.5 py-2.5 bg-rose-500/15 border border-rose-400/35 hover:bg-rose-500/25 text-rose-300 font-mono text-xs uppercase tracking-[0.16em] font-bold transition-all"
                >
                  <span>Logout Session</span>
                  <LogOut className="w-4 h-4 group-hover:translate-x-0.5 transition-transform" />
                </button>
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>
    </div>
  );

  if (loading) {
    return (
      <div className="relative min-h-screen flex items-center justify-center text-slate-300">
        <DoomBlueprintBackdrop />
        <div className="relative z-10 flex flex-col items-center gap-4">
          <div className="w-10 h-10 border-2 border-emerald-400/30 border-t-emerald-400 rounded-full animate-spin" />
          <p className="font-mono text-xs uppercase tracking-[0.24em] text-emerald-300/80">
            Loading Dashboard...
          </p>
        </div>
      </div>
    );
  }

  const fieldClass =
    'w-full px-4 py-3.5 bg-[#040e15]/90 border border-emerald-400/20 text-sm font-medium text-slate-100 placeholder:text-slate-500 focus:border-emerald-400/70 focus:ring-2 focus:ring-emerald-400/20 outline-none transition-all';

  // 1. If profile not created or request not sent
  if (!profile && !membershipRequest) {
    return (
      <div className="relative min-h-screen flex items-center justify-center py-12 px-4 text-slate-100 overflow-x-clip">
        <DoomBlueprintBackdrop />
        {renderUserMenu()}

        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          className="relative z-10 w-full max-w-4xl bg-[#06141d]/90 backdrop-blur-md p-6 sm:p-10 border border-emerald-400/25 shadow-[0_24px_70px_rgba(0,0,0,0.65)]"
        >
          <span aria-hidden="true" className="pointer-events-none absolute top-0 left-0 w-3.5 h-3.5 border-t-2 border-l-2 border-emerald-400/75" />
          <span aria-hidden="true" className="pointer-events-none absolute top-0 right-0 w-3.5 h-3.5 border-t-2 border-r-2 border-emerald-400/75" />
          <span aria-hidden="true" className="pointer-events-none absolute bottom-0 left-0 w-3.5 h-3.5 border-b-2 border-l-2 border-emerald-400/75" />
          <span aria-hidden="true" className="pointer-events-none absolute bottom-0 right-0 w-3.5 h-3.5 border-b-2 border-r-2 border-emerald-400/75" />

          <div className="mb-8 md:mb-10 text-center space-y-2">
            <p className="font-mono text-[11px] uppercase tracking-[0.28em] text-emerald-300/80">
              Academic & Club Registration
            </p>
            <h2 className="font-display text-3xl md:text-4xl font-bold text-amber-50">
              Student Portal
            </h2>
            <p className="text-sm md:text-base text-slate-400">
              Complete your registration and select your club to send a membership request to the Admin Dashboard
            </p>
          </div>

          <form onSubmit={handleSubmitProfile} className="grid md:grid-cols-2 gap-8">
            <div className="space-y-5">
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label className="block font-mono text-[10px] font-semibold text-slate-400 uppercase tracking-[0.18em]">
                    First Name
                  </label>
                  <input
                    type="text"
                    readOnly
                    value={user.firstName}
                    className="w-full px-4 py-3 bg-[#040e15]/60 border border-emerald-400/15 text-sm font-semibold text-slate-300 cursor-not-allowed"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="block font-mono text-[10px] font-semibold text-slate-400 uppercase tracking-[0.18em]">
                    Last Name
                  </label>
                  <input
                    type="text"
                    readOnly
                    value={user.lastName}
                    className="w-full px-4 py-3 bg-[#040e15]/60 border border-emerald-400/15 text-sm font-semibold text-slate-300 cursor-not-allowed"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="regNumber"
                  className="block font-mono text-[10px] font-semibold text-emerald-300 uppercase tracking-[0.18em]"
                >
                  Registration Number
                </label>
                <input
                  type="text"
                  id="regNumber"
                  required
                  value={regNumber}
                  onChange={(e) => setRegNumber(e.target.value)}
                  placeholder="Enter your registration number"
                  className={fieldClass}
                />
              </div>

              <div className="space-y-1.5">
                <label className="block font-mono text-[10px] font-semibold text-emerald-300 uppercase tracking-[0.18em]">
                  Academic Branch
                </label>
                <select
                  value={branch}
                  onChange={(e) => setBranch(e.target.value)}
                  className={`${fieldClass} cursor-pointer`}
                >
                  {BRANCHES.map((b) => (
                    <option key={b} value={b} className="bg-[#06141d] text-slate-100">
                      {b}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1.5">
                <label className="block font-mono text-[10px] font-semibold text-emerald-300 uppercase tracking-[0.18em]">
                  Session
                </label>
                <select
                  value={session}
                  onChange={(e) => setSession(e.target.value)}
                  className={`${fieldClass} cursor-pointer`}
                >
                  {SESSIONS.map((s) => (
                    <option key={s} value={s} className="bg-[#06141d] text-slate-100">
                      {s}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1.5">
                <label className="block font-mono text-[10px] font-semibold text-emerald-300 uppercase tracking-[0.18em]">
                  Select Club
                </label>
                <div className="relative">
                  <Building2 className="absolute left-3.5 top-4 w-4 h-4 text-emerald-400/65 pointer-events-none" />
                  <select
                    required
                    value={selectedClub}
                    onChange={(e) => handleClubChange(e.target.value)}
                    className={`${fieldClass} pl-10 cursor-pointer`}
                  >
                    {OFFICIAL_CLUBS.map((club, index) => (
                      <option key={club} value={club} className="bg-[#06141d] text-slate-100">
                        {index + 1}. {club}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </div>

            <div className="space-y-7 flex flex-col items-center justify-center">
              <div className="relative group">
                <div className="w-44 h-44 bg-[#040e15] rounded-full overflow-hidden border-2 border-emerald-400/35 shadow-[0_0_35px_rgba(16,185,129,0.18)] flex items-center justify-center">
                  {profilePic ? (
                    <img
                      src={profilePic}
                      alt="Preview"
                      className="w-full h-full object-cover"
                      referrerPolicy="no-referrer"
                    />
                  ) : (
                    <img
                      src={defaultProfileImg}
                      alt="Default"
                      className="w-full h-full object-cover opacity-50"
                    />
                  )}
                </div>
                <label className="absolute bottom-3 right-3 p-3 bg-emerald-400 text-[#041016] rounded-full cursor-pointer hover:bg-emerald-300 transition-all shadow-lg">
                  <Camera className="w-5 h-5" />
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={handleFileChange}
                  />
                </label>
              </div>

              <p className="text-xs sm:text-sm text-slate-400 text-center px-6 leading-relaxed">
                Upload a clear profile picture for your student recognition card.
              </p>

              <button
                type="submit"
                disabled={submitting}
                className="w-full py-4 bg-emerald-400 hover:bg-emerald-300 text-[#041016] font-mono text-xs font-bold uppercase tracking-[0.22em] clip-chamfer shadow-[0_0_24px_rgba(52,211,153,0.25)] transition-all flex items-center justify-center gap-2.5 group disabled:opacity-50"
              >
                {submitting ? (
                  'Sending Request...'
                ) : (
                  <>
                    <span>Submit Request</span>
                    <Send className="w-4 h-4 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-transform" />
                  </>
                )}
              </button>
            </div>
          </form>
        </motion.div>
      </div>
    );
  }

  // 2a. If request was declined by admin
  if (membershipRequest && membershipRequest.status === 'declined') {
    return (
      <div className="relative min-h-screen flex items-center justify-center py-12 px-4 text-slate-100 overflow-x-clip">
        <DoomBlueprintBackdrop />
        {renderUserMenu()}

        <div className="relative z-10 max-w-xl w-full bg-[#06141d]/90 backdrop-blur-md p-8 sm:p-10 border border-rose-400/35 text-center space-y-6 shadow-2xl">
          <div className="w-20 h-20 bg-rose-500/15 border border-rose-400/40 rounded-full flex items-center justify-center mx-auto">
            <XCircle className="w-10 h-10 text-rose-400" />
          </div>
          <div className="space-y-2">
            <p className="font-mono text-xs uppercase tracking-[0.26em] text-rose-300">
              Membership Request Declined
            </p>
            <h2 className="font-display text-3xl font-bold text-amber-50">Request Not Approved</h2>
            <p className="text-slate-300 text-sm sm:text-base leading-relaxed">
              Your membership request for{' '}
              <span className="font-semibold text-amber-200">{membershipRequest.clubName}</span> was
              declined{membershipRequest.reviewedBy ? ` by ${membershipRequest.reviewedBy}` : ''}.
              You can update your details and submit a new request.
            </p>
          </div>
          <button
            onClick={handleReapply}
            className="px-7 py-3.5 bg-emerald-400 hover:bg-emerald-300 text-[#041016] font-mono text-xs font-bold uppercase tracking-[0.2em] clip-chamfer transition-all"
          >
            Submit New Request
          </button>
        </div>
      </div>
    );
  }

  // 2b. If profile is pending approval
  if (profile && !profile.isVerified) {
    return (
      <div className="relative min-h-screen py-12 px-4 text-slate-100 overflow-x-clip">
        <DoomBlueprintBackdrop />
        {renderUserMenu()}

        <div className="relative z-10 max-w-2xl mx-auto text-center space-y-8 pt-6">
          <div className="w-20 h-20 bg-amber-400/15 border border-amber-300/35 rounded-full flex items-center justify-center mx-auto animate-pulse">
            <Clock className="w-10 h-10 text-amber-300" />
          </div>
          <div className="space-y-2">
            <p className="font-mono text-xs uppercase tracking-[0.28em] text-amber-300/85">
              Sent to Admin Dashboard
            </p>
            <h2 className="font-display text-3xl sm:text-4xl font-bold text-amber-50">
              Verification Pending
            </h2>
            <p className="text-slate-300 text-base leading-relaxed">
              Your membership request for{' '}
              <span className="font-semibold text-emerald-300">
                {membershipRequest?.clubName || selectedClub}
              </span>{' '}
              has been sent to the Admin Dashboard. You will receive an alert once accepted as a
              member.
            </p>
          </div>

          <div className="bg-[#06141d]/90 backdrop-blur-md p-7 sm:p-10 border border-emerald-400/25 shadow-2xl text-left">
            <h3 className="font-display text-2xl font-bold text-amber-50 mb-8">
              Submitted Request Details
            </h3>

            <div className="flex flex-col md:flex-row items-center md:items-start gap-10">
              <div className="shrink-0">
                <div className="w-36 h-36 rounded-full overflow-hidden border-2 border-emerald-400/30 shadow-inner">
                  <img
                    src={profile.profilePicture || defaultProfileImg}
                    alt="Profile"
                    className="w-full h-full object-cover"
                  />
                </div>
              </div>

              <div className="flex-1 space-y-4 w-full">
                <div className="space-y-0.5">
                  <span className="font-mono text-[10px] uppercase tracking-[0.2em] text-slate-400">
                    Name
                  </span>
                  <p className="text-lg font-bold text-slate-100">
                    {profile.firstName} {profile.lastName}
                  </p>
                </div>

                <div className="space-y-0.5">
                  <span className="font-mono text-[10px] uppercase tracking-[0.2em] text-slate-400">
                    Registration Number
                  </span>
                  <p className="text-lg font-bold text-slate-100">{profile.registrationNumber}</p>
                </div>

                <div className="space-y-0.5">
                  <span className="font-mono text-[10px] uppercase tracking-[0.2em] text-slate-400">
                    Branch
                  </span>
                  <p className="text-lg font-bold text-slate-100">{profile.branch}</p>
                </div>

                <div className="space-y-0.5">
                  <span className="font-mono text-[10px] uppercase tracking-[0.2em] text-slate-400">
                    Session
                  </span>
                  <p className="text-lg font-bold text-slate-100">{profile.session}</p>
                </div>

                <div className="space-y-0.5">
                  <span className="font-mono text-[10px] uppercase tracking-[0.2em] text-emerald-300">
                    Selected Club
                  </span>
                  <p className="text-lg font-bold text-emerald-200">
                    {membershipRequest?.clubName || selectedClub}
                  </p>
                </div>

                <div className="space-y-1 pt-4 border-t border-emerald-400/15">
                  <div className="flex items-center gap-2 text-slate-400">
                    <Clock className="w-4 h-4 text-emerald-400" />
                    <span className="font-mono text-[10px] font-bold uppercase tracking-[0.2em]">
                      Submitted At
                    </span>
                  </div>
                  <p className="font-mono text-xs font-semibold text-emerald-300">
                    {membershipRequest?.createdAt
                      ? new Date(membershipRequest.createdAt).toLocaleDateString('en-GB', {
                          day: '2-digit',
                          month: 'short',
                          year: 'numeric',
                          hour: '2-digit',
                          minute: '2-digit',
                        })
                      : 'Recently'}
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // 3. Main Dashboard (Accepted as a member)
  return (
    <div className="relative min-h-screen text-slate-100 overflow-x-clip">
      <DoomBlueprintBackdrop />
      {renderUserMenu()}

      <div className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8 pb-20">
        {/* Prominent "Accepted as a member" Alert Banner */}
        <AnimatePresence>
          {showAcceptedAlert && (
            <motion.div
              initial={{ opacity: 0, y: -12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -12 }}
              role="alert"
              className="bg-emerald-500/15 border border-emerald-400/60 backdrop-blur-md p-5 sm:p-6 flex items-start sm:items-center justify-between gap-4 shadow-[0_0_35px_rgba(16,185,129,0.2)]"
            >
              <div className="flex items-start sm:items-center gap-4">
                <div className="w-11 h-11 bg-emerald-400 text-[#041016] rounded-xl flex items-center justify-center shrink-0">
                  <BellRing className="w-6 h-6" />
                </div>
                <div>
                  <p className="font-mono text-[10px] uppercase tracking-[0.24em] text-emerald-300 font-bold">
                    Membership Approved
                  </p>
                  <h3 className="font-display text-lg sm:text-xl font-bold text-amber-50">
                    Accepted as a member
                  </h3>
                  <p className="text-xs sm:text-sm text-slate-200 mt-0.5">
                    You have been accepted as a member of{' '}
                    <span className="font-semibold text-emerald-300">
                      {membershipRequest?.clubName || selectedClub}
                    </span>
                    {profile?.verifiedBy ? ` by ${profile.verifiedBy}` : ''}.
                  </p>
                </div>
              </div>
              <button
                onClick={handleDismissAcceptedAlert}
                aria-label="Dismiss membership alert"
                className="p-2 border border-emerald-400/35 text-emerald-200 hover:bg-emerald-400/20 transition-colors shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </motion.div>
          )}
        </AnimatePresence>

        {activeView === 'main' && (
          <header className="flex flex-col lg:flex-row lg:items-center justify-between gap-6 bg-[#06141d]/90 backdrop-blur-md p-6 md:p-8 rounded-3xl border border-emerald-400/25 shadow-[0_20px_60px_rgba(0,0,0,0.45)]">
            <div className="flex flex-col sm:flex-row items-center gap-6 text-center sm:text-left">
              <div className="w-20 h-20 rounded-full overflow-hidden border-2 border-emerald-400/40 shrink-0">
                <img
                  src={profile?.profilePicture || defaultProfileImg}
                  alt="Avatar"
                  className="w-full h-full object-cover"
                />
              </div>
              <div>
                <div className="flex flex-col sm:flex-row items-center gap-2">
                  <h2 className="font-display text-2xl md:text-3xl font-bold text-amber-50">
                    {profile?.firstName} {profile?.lastName}
                  </h2>
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 bg-emerald-400/15 border border-emerald-400/40 text-emerald-300 font-mono text-[10px] uppercase tracking-[0.18em] font-bold">
                    <CheckCircle className="w-3.5 h-3.5" /> Accepted as a Member
                  </span>
                </div>
                <p className="text-sm text-slate-300 mt-1">
                  {profile?.registrationNumber} · {profile?.branch}
                </p>
                <div className="mt-3 flex items-center justify-center sm:justify-start gap-2">
                  <Building2 className="w-4 h-4 text-emerald-400 shrink-0" />
                  <select
                    aria-label="Select Club"
                    value={selectedClub}
                    onChange={(e) => handleClubChange(e.target.value)}
                    className="bg-[#040e15] border border-emerald-400/25 text-xs font-mono text-emerald-200 px-3 py-1.5 outline-none focus:border-emerald-300 cursor-pointer"
                  >
                    {OFFICIAL_CLUBS.map((club, index) => (
                      <option key={club} value={club} className="bg-[#06141d] text-slate-100">
                        {index + 1}. {club}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row items-center gap-3">
              <div className="px-5 py-3 bg-[#040e15] border border-emerald-400/20 text-center sm:text-left w-full sm:w-auto">
                <span className="font-mono text-[10px] font-semibold text-slate-400 uppercase tracking-[0.2em] block">
                  Academic Session
                </span>
                <span className="font-mono font-bold text-amber-100">{profile?.session}</span>
              </div>
              <div className="px-5 py-3 bg-emerald-400/15 border border-emerald-400/35 text-center sm:text-left w-full sm:w-auto">
                <span className="font-mono text-[10px] font-semibold text-emerald-300 uppercase tracking-[0.2em] block">
                  Approved By
                </span>
                <span className="font-bold text-slate-100">{profile?.verifiedBy || 'Admin'}</span>
              </div>
            </div>
          </header>
        )}

        <AnimatePresence mode="wait">
          {activeView === 'main' ? (
            <motion.div
              key="main"
              initial={{ opacity: 0, x: -20 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: 20 }}
              className="space-y-10"
            >
              <section className="space-y-5">
                <h3 className="font-display text-2xl font-bold text-amber-50">Dashboard</h3>

                <div className="grid md:grid-cols-3 gap-6">
                  {items.map((item) => (
                    <div key={item.id} className="group">
                      <div className="h-full bg-[#071620]/90 backdrop-blur-md p-7 rounded-3xl border border-emerald-400/20 hover:border-amber-300/40 transition-all hover:-translate-y-1 relative flex flex-col">
                        {item.id === 'assignments' && pendingAssignmentsCount > 0 && (
                          <div className="absolute top-6 right-6 w-3 h-3 rounded-full bg-rose-500 animate-ping" />
                        )}
                        <div
                          className={`w-14 h-14 border rounded-2xl flex items-center justify-center mb-6 ${item.accent}`}
                        >
                          {item.icon}
                        </div>
                        <h4 className="font-display text-xl font-bold text-amber-50 mb-2">
                          {item.label}
                        </h4>
                        <p className="text-sm text-slate-400 mb-6 leading-relaxed flex-1">
                          View your upcoming scheduled {item.label.toLowerCase()} and tracks.
                        </p>
                        <button
                          onClick={() => {
                            if (item.id === 'attendance') setActiveView('attendance');
                            if (item.id === 'assignments') setActiveView('assignments');
                            if (item.id === 'exams') setActiveView('exams');
                          }}
                          className="w-full py-3 bg-emerald-400/10 hover:bg-emerald-400 text-emerald-200 hover:text-[#041016] border border-emerald-400/30 font-mono text-xs uppercase tracking-[0.18em] font-bold transition-all cursor-pointer clip-chamfer"
                        >
                          Open Records
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </section>

              <div className="grid md:grid-cols-2 gap-6">
                <div className="bg-rose-500/10 border border-rose-400/30 p-7 rounded-3xl space-y-4">
                  <div className="flex items-center justify-between">
                    <h4 className="font-display text-xl font-bold text-rose-200">
                      Attendance Alert
                    </h4>
                    <AlertCircle className="w-6 h-6 text-rose-400" />
                  </div>
                  <p className="text-slate-300 text-sm">
                    Your current attendance in{' '}
                    <span className="font-bold text-rose-200 underline">Microprocessors</span> is
                    68%. The minimum required is 75%.
                  </p>
                  <div className="w-full bg-rose-950/70 h-2 rounded-full overflow-hidden">
                    <div className="bg-rose-400 h-full w-[68%]" />
                  </div>
                </div>

                <div className="bg-emerald-500/10 border border-emerald-400/30 p-7 rounded-3xl space-y-4">
                  <div className="flex items-center justify-between">
                    <h4 className="font-display text-xl font-bold text-emerald-200">
                      Assignments Completed
                    </h4>
                    <CheckCircle className="w-6 h-6 text-emerald-400" />
                  </div>
                  <p className="text-slate-300 text-sm">
                    You have completed 12/14 assignments this session. Keep up the good work!
                  </p>
                  <div className="w-full bg-emerald-950/70 h-2 rounded-full overflow-hidden">
                    <div className="bg-emerald-400 h-full w-[85%]" />
                  </div>
                </div>
              </div>
            </motion.div>
          ) : activeView === 'attendance' ? (
            <motion.div
              key="attendance"
              initial={{ opacity: 0, x: 20 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -20 }}
              className="space-y-6"
            >
              <button
                onClick={() => setActiveView('main')}
                className="inline-flex items-center gap-2 px-5 py-2.5 bg-[#071822] text-slate-200 border border-emerald-400/30 font-mono text-xs uppercase tracking-[0.18em] font-bold hover:border-emerald-300 hover:text-emerald-200 transition-all cursor-pointer"
              >
                <ArrowLeft className="w-4 h-4" /> Back to Dashboard
              </button>
              {profile && <AttendanceTracker student={profile} />}
            </motion.div>
          ) : activeView === 'exams' ? (
            <motion.div
              key="exams"
              initial={{ opacity: 0, x: 20 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -20 }}
              className="space-y-6"
            >
              <button
                onClick={() => setActiveView('main')}
                className="inline-flex items-center gap-2 px-5 py-2.5 bg-[#071822] text-slate-200 border border-emerald-400/30 font-mono text-xs uppercase tracking-[0.18em] font-bold hover:border-emerald-300 hover:text-emerald-200 transition-all cursor-pointer"
              >
                <ArrowLeft className="w-4 h-4" /> Back to Dashboard
              </button>
              <div className="space-y-4">
                <h3 className="font-display text-2xl font-bold text-amber-50">
                  Examination Alerts
                </h3>
                {alerts.length === 0 ? (
                  <div className="bg-[#071620]/90 border border-emerald-400/20 rounded-2xl p-10 text-center text-slate-400">
                    No examination alerts right now.
                  </div>
                ) : (
                  alerts.map((alert) => {
                    const date = new Date(alert.createdAt);
                    return (
                      <div
                        key={alert.id}
                        className="bg-[#071620]/90 p-6 rounded-2xl border border-emerald-400/20 hover:border-emerald-300/45 space-y-2 transition-all relative overflow-hidden cursor-pointer"
                        onMouseEnter={() => setHoveredAlertId(alert.id)}
                        onMouseLeave={() => setHoveredAlertId(null)}
                        onClick={() => setSelectedAlert(alert)}
                      >
                        {hoveredAlertId === alert.id && (
                          <div className="absolute inset-0 bg-[#040e15]/95 flex flex-col items-center justify-center p-6 text-center z-10 border border-emerald-400/40 rounded-2xl">
                            <p className="font-mono text-xs font-bold text-emerald-300 uppercase tracking-widest">
                              Announced by: {alert.facultyName || 'Faculty'}
                              <br />
                              {date.toLocaleDateString()} at{' '}
                              {date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                            </p>
                          </div>
                        )}
                        <h4 className="font-display font-bold text-amber-50 text-lg">
                          {alert.title}
                        </h4>
                        <p className="text-slate-300 text-sm leading-relaxed line-clamp-2">
                          {alert.content}
                        </p>
                      </div>
                    );
                  })
                )}
              </div>
            </motion.div>
          ) : (
            <motion.div
              key="assignments"
              initial={{ opacity: 0, scale: 0.98 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.98 }}
              className="space-y-6"
            >
              <button
                onClick={() => setActiveView('main')}
                className="inline-flex items-center gap-2 px-5 py-2.5 bg-[#071822] text-slate-200 border border-emerald-400/30 font-mono text-xs uppercase tracking-[0.18em] font-bold hover:border-emerald-300 hover:text-emerald-200 transition-all cursor-pointer"
              >
                <ArrowLeft className="w-4 h-4" /> Back to Dashboard
              </button>
              {profile && <AssignmentTracker student={profile} />}
            </motion.div>
          )}
        </AnimatePresence>

        <AnimatePresence>
          {selectedAlert && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 bg-black/70 backdrop-blur-sm z-50 flex items-center justify-center p-4"
              onClick={() => setSelectedAlert(null)}
            >
              <motion.div
                initial={{ scale: 0.95, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                exit={{ scale: 0.95, opacity: 0 }}
                className="bg-[#06141d] border border-emerald-400/30 p-7 max-w-lg w-full space-y-5 shadow-2xl"
                onClick={(e) => e.stopPropagation()}
              >
                <h3 className="font-display text-2xl font-bold text-amber-50">
                  {selectedAlert.title}
                </h3>
                <p className="text-slate-300 text-sm leading-relaxed">{selectedAlert.content}</p>
                {selectedAlert.fileData &&
                  (Array.isArray(selectedAlert.fileData)
                    ? selectedAlert.fileData.map((link: any, index: number) => {
                        const validUrl = safeFileUrl(typeof link === 'string' ? link : link.url);
                        if (!validUrl) return null;
                        return (
                          <a
                            key={index}
                            href={validUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="w-full flex items-center justify-center gap-2 px-5 py-3 bg-emerald-400 text-[#041016] font-mono text-xs uppercase tracking-[0.18em] font-bold hover:bg-emerald-300 transition-all clip-chamfer"
                          >
                            <Eye className="w-4 h-4" />{' '}
                            {typeof link === 'string'
                              ? `Document ${index + 1}`
                              : link.label || 'View Document'}
                          </a>
                        );
                      })
                    : (() => {
                        const validUrl = safeFileUrl(selectedAlert.fileData);
                        if (!validUrl) return null;
                        return (
                          <a
                            href={validUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="w-full flex items-center justify-center gap-2 px-5 py-3 bg-emerald-400 text-[#041016] font-mono text-xs uppercase tracking-[0.18em] font-bold hover:bg-emerald-300 transition-all clip-chamfer"
                          >
                            <Eye className="w-4 h-4" /> View Attached Document
                          </a>
                        );
                      })())}
                <button
                  onClick={() => setSelectedAlert(null)}
                  className="w-full py-3 border border-emerald-400/30 bg-[#071822] text-slate-200 hover:border-emerald-300 font-mono text-xs uppercase tracking-[0.18em] font-bold transition-all"
                >
                  Close
                </button>
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}
