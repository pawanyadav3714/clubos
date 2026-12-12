import React, { useState, useEffect, useCallback } from 'react';
import {
  supabase,
  mapFacultyProfileRow,
  mapStudentProfileRow,
  isSchemaMissingError,
} from '../lib/supabase';
import {
  ClubMembershipRequest,
  MEMBERSHIP_SYNC_EVENT,
  fetchAllAdminMembershipRequests,
  readLocalFacultyProfile,
  reviewMembershipRequest,
  saveLocalFacultyProfile,
} from '../lib/membershipRequests';
import { User, FacultyProfile, StudentProfile, BRANCHES } from '../types';
import { OFFICIAL_CLUBS } from '../constants';
import {
  Camera,
  Check,
  X,
  ShieldCheck,
  ClipboardCheck,
  LayoutDashboard,
  LogOut,
  Clock,
  Calendar,
  Megaphone,
  Building2,
  ArrowLeft,
  Search,
} from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import { compressImage } from '../lib/imageUtils';
import AttendanceManager from '../components/AttendanceManager';
import AssignmentManager from '../components/AssignmentManager';
import ExaminationAlertForm from '../components/ExaminationAlertForm';
import PublicAnnouncementForm from '../components/PublicAnnouncementForm';
import DoomBlueprintBackdrop from '../components/DoomBlueprintBackdrop';

const defaultProfileImg = 'https://api.dicebear.com/7.x/initials/svg?seed=Profile';

interface FacultyDashboardProps {
  user: User;
}

export default function FacultyDashboard({ user }: FacultyDashboardProps) {
  const navigate = useNavigate();
  const [profile, setProfile] = useState<FacultyProfile | null>(null);
  const [allRequests, setAllRequests] = useState<ClubMembershipRequest[]>([]);
  const [legacyAcceptedStudents, setLegacyAcceptedStudents] = useState<StudentProfile[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<
    'requests' | 'overview' | 'students' | 'declined' | 'attendance' | 'assignments'
  >('requests');

  const [searchTerm, setSearchTerm] = useState('');
  const [sessionFilter, setSessionFilter] = useState('All Sessions');
  const [requestClubFilter, setRequestClubFilter] = useState('All Clubs');

  const [branch, setBranch] = useState(BRANCHES[0]);
  const [selectedClub, setSelectedClub] = useState<string>(
    () =>
      localStorage.getItem(`selectedClub_${user.uid}`) ||
      localStorage.getItem('clubos_selected_club') ||
      OFFICIAL_CLUBS[0]
  );
  const [profilePic, setProfilePic] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [reviewingId, setReviewingId] = useState<string | null>(null);
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [isAlertFormOpen, setIsAlertFormOpen] = useState(false);
  const [isAnnouncementFormOpen, setIsAnnouncementFormOpen] = useState(false);

  const getInitials = (first: string, last: string) => {
    return `${first.charAt(0)}${last.charAt(0)}`.toUpperCase();
  };

  const handleClubChange = (club: string) => {
    setSelectedClub(club);
    localStorage.setItem(`selectedClub_${user.uid}`, club);
    localStorage.setItem('clubos_selected_club', club);
  };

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

  useEffect(() => {
    let active = true;

    const fetchProfile = async () => {
      const localProfile = readLocalFacultyProfile(user.uid);
      const { data, error } = await supabase
        .from('faculty_profiles')
        .select('*')
        .eq('uid', user.uid)
        .maybeSingle();

      if (!active) return;

      if (!error && data) {
        setProfile(mapFacultyProfileRow(data));
      } else if (localProfile) {
        setProfile({
          uid: localProfile.uid,
          firstName: localProfile.firstName,
          lastName: localProfile.lastName,
          branch: localProfile.branch,
          profilePicture: localProfile.profilePicture,
        });
        if (localProfile.clubName) setSelectedClub(localProfile.clubName);
      } else {
        setProfile(null);
      }
      setLoading(false);
    };

    void fetchProfile();

    return () => {
      active = false;
    };
  }, [user.uid]);

  const loadAdminRequests = useCallback(async () => {
    const merged = await fetchAllAdminMembershipRequests();
    setAllRequests(merged);

    if (profile) {
      const { data: studData, error: studErr } = await supabase
        .from('student_profiles')
        .select('*')
        .eq('branch', profile.branch)
        .eq('is_verified', true);

      if (!studErr && studData) {
        setLegacyAcceptedStudents(studData.map(mapStudentProfileRow));
      }
    }
  }, [profile]);

  useEffect(() => {
    if (!profile) return;
    void loadAdminRequests();

    const handleSync = () => {
      void loadAdminRequests();
    };
    window.addEventListener(MEMBERSHIP_SYNC_EVENT, handleSync);
    window.addEventListener('storage', handleSync);

    const channel = supabase
      .channel(`faculty-admin-${profile.uid}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'club_members' }, () => {
        void loadAdminRequests();
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'student_requests' }, () => {
        void loadAdminRequests();
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'student_profiles' }, () => {
        void loadAdminRequests();
      })
      .subscribe();

    return () => {
      window.removeEventListener(MEMBERSHIP_SYNC_EVENT, handleSync);
      window.removeEventListener('storage', handleSync);
      void supabase.removeChannel(channel);
    };
  }, [profile, loadAdminRequests]);

  const handleSubmitProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const picture = profilePic || defaultProfileImg;
      localStorage.setItem(`selectedClub_${user.uid}`, selectedClub);
      localStorage.setItem('clubos_selected_club', selectedClub);

      // Update auth metadata & public.profiles safely
      await supabase.auth.updateUser({ data: { selected_club: selectedClub, branch } }).catch(() => {});
      await supabase
        .from('profiles')
        .update({
          full_name: `${user.firstName} ${user.lastName}`.trim(),
          department: branch,
        })
        .eq('id', user.uid);

      // Try legacy faculty_profiles if it exists
      const facultyRow = {
        uid: user.uid,
        first_name: user.firstName,
        last_name: user.lastName,
        branch,
        profile_picture: picture,
      };
      const { data, error } = await supabase
        .from('faculty_profiles')
        .upsert(facultyRow, { onConflict: 'uid' })
        .select()
        .single();

      if (error && !isSchemaMissingError(error)) {
        console.warn('faculty_profiles save warning:', error.message);
      }

      saveLocalFacultyProfile({
        uid: user.uid,
        firstName: user.firstName,
        lastName: user.lastName,
        branch,
        clubName: selectedClub,
        profilePicture: picture,
      });

      if (!error && data) {
        setProfile(mapFacultyProfileRow(data));
      } else {
        setProfile({
          uid: user.uid,
          firstName: user.firstName,
          lastName: user.lastName,
          branch,
          profilePicture: picture,
        });
      }

      toast.success('Admin profile ready!');
    } catch (err) {
      console.error('Error saving faculty profile:', err);
      toast.error('Failed to save faculty profile.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleReviewDecision = async (
    req: ClubMembershipRequest,
    decision: 'accepted' | 'declined'
  ) => {
    setReviewingId(req.id);
    try {
      const reviewerName = `${user.firstName} ${user.lastName}`.trim() || 'Admin';
      const updated = await reviewMembershipRequest(req, decision, reviewerName);
      setAllRequests((prev) =>
        prev.map((item) => (item.studentUid === updated.studentUid ? updated : item))
      );

      if (decision === 'accepted') {
        toast.success(`Accepted ${req.firstName} ${req.lastName} as a member`);
      } else {
        toast.error(`Declined request from ${req.firstName} ${req.lastName}`);
      }
    } catch (err) {
      console.error('Failed to review request:', err);
      toast.error('Could not update request status.');
    } finally {
      setReviewingId(null);
    }
  };

  const handleLogout = async () => {
    await supabase.auth.signOut();
    navigate('/');
  };

  const pendingRequests = allRequests.filter(
    (r) =>
      r.status === 'pending' &&
      (requestClubFilter === 'All Clubs' || r.clubName === requestClubFilter)
  );
  const declinedRequests = allRequests.filter(
    (r) =>
      r.status === 'declined' &&
      (requestClubFilter === 'All Clubs' || r.clubName === requestClubFilter)
  );

  // Merge accepted requests + legacy verified student_profiles
  const acceptedMembers: Array<StudentProfile & { clubName?: string }> = (() => {
    const map = new Map<string, StudentProfile & { clubName?: string }>();
    for (const s of legacyAcceptedStudents) {
      map.set(s.uid, s);
    }
    for (const r of allRequests.filter((item) => item.status === 'accepted')) {
      map.set(r.studentUid, {
        uid: r.studentUid,
        firstName: r.firstName,
        lastName: r.lastName,
        registrationNumber: r.registrationNumber,
        branch: r.branch,
        session: r.session,
        profilePicture: r.profilePicture || defaultProfileImg,
        isVerified: true,
        verifiedBy: r.reviewedBy,
        clubName: r.clubName,
      });
    }
    return Array.from(map.values());
  })();

  const filteredStudents = acceptedMembers.filter((s) => {
    const matchesSearch =
      `${s.firstName} ${s.lastName}`.toLowerCase().includes(searchTerm.toLowerCase()) ||
      s.registrationNumber.toLowerCase().includes(searchTerm.toLowerCase()) ||
      (s.clubName || '').toLowerCase().includes(searchTerm.toLowerCase());
    const matchesSession = sessionFilter === 'All Sessions' || s.session === sessionFilter;
    return matchesSearch && matchesSession;
  });

  const handleExportCSV = () => {
    const headers = ['S.no.', 'Student Name', 'Registration No.', 'Branch', 'Session', 'Club'];
    const rows = filteredStudents.map((s, i) => [
      i + 1,
      `${s.firstName} ${s.lastName}`,
      s.registrationNumber,
      s.branch,
      s.session,
      s.clubName || '',
    ]);

    const csvContent = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.setAttribute('href', url);
    link.setAttribute('download', `members_${profile?.branch.replace(/\s+/g, '_')}.csv`);
    link.style.visibility = 'hidden';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const fieldClass =
    'w-full px-4 py-3.5 bg-[#040e15]/90 border border-emerald-400/20 text-sm font-medium text-slate-100 placeholder:text-slate-500 focus:border-emerald-400/70 focus:ring-2 focus:ring-emerald-400/20 outline-none transition-all';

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
              <div className="space-y-4">
                <div className="flex flex-col gap-1">
                  <span className="font-mono text-[10px] font-semibold text-emerald-300/80 uppercase tracking-[0.22em]">
                    Admin Account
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
            Initializing Admin Dashboard...
          </p>
        </div>
      </div>
    );
  }

  // 1. If profile not created
  if (!profile) {
    return (
      <div className="relative min-h-screen flex items-center justify-center py-12 px-4 text-slate-100 overflow-x-clip">
        <DoomBlueprintBackdrop />
        {renderUserMenu()}

        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          className="relative z-10 w-full max-w-2xl bg-[#06141d]/90 backdrop-blur-md p-6 sm:p-10 border border-emerald-400/25 shadow-[0_24px_70px_rgba(0,0,0,0.65)]"
        >
          <span aria-hidden="true" className="pointer-events-none absolute top-0 left-0 w-3.5 h-3.5 border-t-2 border-l-2 border-emerald-400/75" />
          <span aria-hidden="true" className="pointer-events-none absolute top-0 right-0 w-3.5 h-3.5 border-t-2 border-r-2 border-emerald-400/75" />
          <span aria-hidden="true" className="pointer-events-none absolute bottom-0 left-0 w-3.5 h-3.5 border-b-2 border-l-2 border-emerald-400/75" />
          <span aria-hidden="true" className="pointer-events-none absolute bottom-0 right-0 w-3.5 h-3.5 border-b-2 border-r-2 border-emerald-400/75" />

          <div className="mb-8 text-center space-y-2">
            <p className="font-mono text-[11px] uppercase tracking-[0.28em] text-emerald-300/80">
              Admin Onboarding
            </p>
            <h2 className="font-display text-3xl sm:text-4xl font-bold text-amber-50">
              Admin Dashboard
            </h2>
            <p className="text-sm text-slate-400 leading-relaxed">
              Setup your faculty/admin profile to review, accept, and decline student membership requests.
            </p>
          </div>

          <form onSubmit={handleSubmitProfile} className="space-y-6">
            <div className="flex flex-col items-center">
              <div className="relative mb-4">
                <div className="w-32 h-32 rounded-full bg-[#040e15] flex items-center justify-center border-2 border-emerald-400/35 overflow-hidden">
                  {profilePic ? (
                    <img
                      src={profilePic}
                      alt=""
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
                <label className="absolute -bottom-1 -right-1 p-2.5 bg-emerald-400 text-[#041016] rounded-full cursor-pointer hover:bg-emerald-300 shadow-lg">
                  <Camera className="w-4 h-4" />
                  <input type="file" accept="image/*" className="hidden" onChange={handleFileChange} />
                </label>
              </div>
              <p className="font-mono text-[10px] text-slate-400 uppercase tracking-[0.2em] text-center">
                Upload a profile picture for your admin identity
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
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
              <label className="block font-mono text-[10px] font-semibold text-emerald-300 uppercase tracking-[0.18em]">
                Assigned Department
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

            <button
              type="submit"
              disabled={submitting}
              className="w-full py-4 bg-emerald-400 hover:bg-emerald-300 text-[#041016] font-mono text-xs font-bold uppercase tracking-[0.22em] clip-chamfer shadow-[0_0_24px_rgba(52,211,153,0.25)] disabled:opacity-50 transition-all"
            >
              {submitting ? 'Setting Up Dashboard...' : 'Open Admin Dashboard'}
            </button>
          </form>
        </motion.div>
      </div>
    );
  }

  return (
    <div className="relative min-h-screen text-slate-100 overflow-x-clip">
      <DoomBlueprintBackdrop />
      {renderUserMenu()}

      <div className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8 pb-20">
        <div className="flex flex-col gap-6">
          <div className="bg-[#06141d]/90 backdrop-blur-md rounded-3xl p-6 md:p-9 border border-emerald-400/25 flex flex-col xl:flex-row items-center justify-between gap-8 relative overflow-hidden shadow-[0_20px_60px_rgba(0,0,0,0.5)]">
            <div className="flex flex-col sm:flex-row items-center gap-6 relative z-10 text-center sm:text-left">
              <img
                src={profile.profilePicture || defaultProfileImg}
                alt=""
                className="w-20 h-20 md:w-24 md:h-24 rounded-full object-cover border-2 border-emerald-400/40 shrink-0"
              />
              <div className="space-y-2">
                <h2 className="font-display text-2xl md:text-4xl font-bold text-amber-50">
                  {profile.firstName} {profile.lastName}
                </h2>
                <div className="flex flex-col sm:flex-row items-center gap-3 justify-center sm:justify-start">
                  <span className="px-3 py-1 bg-emerald-400/15 border border-emerald-400/35 text-emerald-300 font-mono text-[10px] font-bold uppercase tracking-[0.2em]">
                    Admin Dashboard
                  </span>
                  <span className="text-slate-300 text-sm font-medium">{profile.branch}</span>
                </div>
                <div className="flex items-center justify-center sm:justify-start gap-2 pt-1">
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

            <div className="flex flex-wrap justify-center gap-3 relative z-10 w-full xl:w-auto">
              <button
                onClick={() => setActiveTab('requests')}
                className={`flex-1 md:flex-none px-5 py-3 font-mono text-xs uppercase tracking-[0.16em] font-bold border transition-all flex items-center justify-center gap-2 relative cursor-pointer ${
                  activeTab === 'requests' || activeTab === 'students' || activeTab === 'declined'
                    ? 'bg-emerald-400 text-[#041016] border-emerald-400'
                    : 'bg-[#040e15] text-slate-300 border-emerald-400/25 hover:border-emerald-300'
                }`}
              >
                <ClipboardCheck className="w-4 h-4" /> Requests
                {pendingRequests.length > 0 && (
                  <span className="ml-1 px-1.5 py-0.5 bg-rose-500 text-white text-[10px] rounded-full">
                    {pendingRequests.length}
                  </span>
                )}
              </button>
              <button
                onClick={() => setActiveTab('overview')}
                className={`flex-1 md:flex-none px-5 py-3 font-mono text-xs uppercase tracking-[0.16em] font-bold border transition-all flex items-center justify-center gap-2 ${
                  activeTab === 'overview'
                    ? 'bg-emerald-400 text-[#041016] border-emerald-400'
                    : 'bg-[#040e15] text-slate-300 border-emerald-400/25 hover:border-emerald-300'
                }`}
              >
                <LayoutDashboard className="w-4 h-4" /> Overview
              </button>
              <button
                onClick={() => setActiveTab('attendance')}
                className={`flex-1 md:flex-none px-5 py-3 font-mono text-xs uppercase tracking-[0.16em] font-bold border transition-all flex items-center justify-center gap-2 ${
                  activeTab === 'attendance'
                    ? 'bg-emerald-400 text-[#041016] border-emerald-400'
                    : 'bg-[#040e15] text-slate-300 border-emerald-400/25 hover:border-emerald-300'
                }`}
              >
                <Calendar className="w-4 h-4" /> Attendance
              </button>
            </div>
          </div>

          <motion.div
            whileHover={{ y: -3 }}
            onClick={() => setIsAnnouncementFormOpen(true)}
            className="w-full bg-[#071620]/90 backdrop-blur-md p-6 md:p-7 rounded-3xl border border-emerald-400/20 hover:border-amber-300/40 cursor-pointer transition-all flex items-center gap-5"
          >
            <div className="w-14 h-14 bg-amber-400/15 border border-amber-300/35 rounded-2xl flex items-center justify-center text-amber-300 shrink-0">
              <Megaphone className="w-7 h-7" />
            </div>
            <div>
              <h3 className="font-display text-xl font-bold text-amber-50">Public Marquee</h3>
              <p className="text-sm text-slate-400 mt-0.5">
                Manage running hero marquee announcements
              </p>
            </div>
          </motion.div>
        </div>

        <AnimatePresence mode="wait">
          {activeTab === 'students' ? (
            <motion.div
              key="students"
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -16 }}
              className="space-y-6"
            >
              <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
                <div className="space-y-1">
                  <h3 className="font-display text-3xl font-bold text-amber-50">
                    Accepted Members
                  </h3>
                  <p className="text-slate-400 text-sm">
                    Students accepted as members across clubs
                  </p>
                </div>
                <div className="flex bg-[#040e15] p-1.5 border border-emerald-400/20 w-full sm:w-fit gap-2">
                  <button
                    onClick={() => setActiveTab('requests')}
                    className="flex-1 sm:flex-none px-5 py-2 font-mono text-xs uppercase tracking-[0.14em] font-bold text-slate-300 hover:text-amber-100"
                  >
                    Pending ({pendingRequests.length})
                  </button>
                  <button
                    onClick={() => setActiveTab('students')}
                    className="flex-1 sm:flex-none px-5 py-2 font-mono text-xs uppercase tracking-[0.14em] font-bold bg-emerald-400 text-[#041016]"
                  >
                    Accepted ({acceptedMembers.length})
                  </button>
                  <button
                    onClick={() => setActiveTab('declined')}
                    className="flex-1 sm:flex-none px-5 py-2 font-mono text-xs uppercase tracking-[0.14em] font-bold text-slate-300 hover:text-amber-100"
                  >
                    Declined ({declinedRequests.length})
                  </button>
                </div>
              </div>

              <div className="bg-[#071620]/90 backdrop-blur-md rounded-3xl border border-emerald-400/20 p-6">
                <div className="flex flex-col md:flex-row gap-4 mb-6 items-center justify-between">
                  <div className="relative flex-1 w-full max-w-md">
                    <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-emerald-400/70" />
                    <input
                      type="text"
                      placeholder="Search by name, registration no., or club..."
                      value={searchTerm}
                      onChange={(e) => setSearchTerm(e.target.value)}
                      className={`${fieldClass} pl-11`}
                    />
                  </div>

                  <div className="flex items-center gap-3 w-full md:w-auto">
                    <select
                      value={sessionFilter}
                      onChange={(e) => setSessionFilter(e.target.value)}
                      className={`${fieldClass} min-w-[160px]`}
                    >
                      <option className="bg-[#06141d]">All Sessions</option>
                      <option className="bg-[#06141d]">2022-26</option>
                      <option className="bg-[#06141d]">2023-27</option>
                      <option className="bg-[#06141d]">2024-28</option>
                      <option className="bg-[#06141d]">2025-29</option>
                    </select>

                    <button
                      onClick={handleExportCSV}
                      className="flex items-center gap-2 px-5 py-3.5 bg-emerald-400/15 border border-emerald-400/35 text-emerald-200 hover:bg-emerald-400/25 font-mono text-xs uppercase tracking-[0.16em] font-bold transition-all whitespace-nowrap"
                    >
                      <LogOut className="w-4 h-4 rotate-90" /> Export
                    </button>
                  </div>
                </div>

                <div className="overflow-x-auto border border-emerald-400/15 rounded-2xl">
                  <table className="w-full text-left border-collapse min-w-[820px]">
                    <thead>
                      <tr className="bg-[#040e15] border-b border-emerald-400/15">
                        <th className="w-16 px-4 py-4 font-mono text-xs text-emerald-300 uppercase tracking-widest text-center">
                          #
                        </th>
                        <th className="px-6 py-4 font-mono text-xs text-emerald-300 uppercase tracking-widest">
                          Member Name
                        </th>
                        <th className="px-6 py-4 font-mono text-xs text-emerald-300 uppercase tracking-widest">
                          Club
                        </th>
                        <th className="px-6 py-4 font-mono text-xs text-emerald-300 uppercase tracking-widest">
                          Registration No.
                        </th>
                        <th className="px-6 py-4 font-mono text-xs text-emerald-300 uppercase tracking-widest">
                          Branch
                        </th>
                        <th className="px-6 py-4 font-mono text-xs text-emerald-300 uppercase tracking-widest text-center">
                          Session
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-emerald-400/10">
                      {filteredStudents.length === 0 ? (
                        <tr>
                          <td colSpan={6} className="px-6 py-16 text-center text-slate-400">
                            No accepted members found.
                          </td>
                        </tr>
                      ) : (
                        filteredStudents.map((student, idx) => (
                          <tr
                            key={student.uid}
                            className="hover:bg-emerald-400/5 transition-colors"
                          >
                            <td className="px-4 py-4 font-mono text-slate-400 text-center">
                              {idx + 1}
                            </td>
                            <td className="px-6 py-4">
                              <div className="flex items-center gap-3">
                                <img
                                  src={student.profilePicture || defaultProfileImg}
                                  alt=""
                                  className="w-9 h-9 rounded-full object-cover border border-emerald-400/30"
                                />
                                <span className="font-semibold text-amber-50">
                                  {student.firstName} {student.lastName}
                                </span>
                              </div>
                            </td>
                            <td className="px-6 py-4 text-sm text-emerald-300 font-medium">
                              {student.clubName || '—'}
                            </td>
                            <td className="px-6 py-4 font-mono text-sm text-slate-200">
                              {student.registrationNumber}
                            </td>
                            <td className="px-6 py-4 text-sm text-slate-300">{student.branch}</td>
                            <td className="px-6 py-4 font-mono text-sm text-center text-slate-300">
                              {student.session}
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </motion.div>
          ) : activeTab === 'overview' ? (
            <motion.div
              key="overview"
              initial={{ opacity: 0, x: -16 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: 16 }}
              className="grid md:grid-cols-2 lg:grid-cols-3 gap-6"
            >
              <div
                onClick={() => setActiveTab('attendance')}
                className="bg-[#071620]/90 backdrop-blur-md p-8 rounded-3xl border border-emerald-400/20 hover:border-emerald-300/50 space-y-4 cursor-pointer transition-all hover:-translate-y-1"
              >
                <div className="w-12 h-12 bg-emerald-400/15 border border-emerald-400/35 rounded-xl flex items-center justify-center text-emerald-300">
                  <Calendar className="w-6 h-6" />
                </div>
                <h3 className="font-display text-2xl font-bold text-amber-50">Attendance</h3>
                <p className="font-display text-4xl font-bold text-emerald-300">Mark</p>
                <p className="text-sm text-slate-400">Mark daily student attendance</p>
              </div>

              <div
                onClick={() => setActiveTab('assignments')}
                className="bg-[#071620]/90 backdrop-blur-md p-8 rounded-3xl border border-emerald-400/20 hover:border-amber-300/45 space-y-4 cursor-pointer transition-all hover:-translate-y-1"
              >
                <div className="w-12 h-12 bg-amber-400/15 border border-amber-300/35 rounded-xl flex items-center justify-center text-amber-300">
                  <ClipboardCheck className="w-6 h-6" />
                </div>
                <h3 className="font-display text-2xl font-bold text-amber-50">Assignment</h3>
                <p className="font-display text-4xl font-bold text-amber-300">Assign</p>
                <p className="text-sm text-slate-400">Create and manage student tasks</p>
              </div>

              <div
                onClick={() => setIsAlertFormOpen(true)}
                className="bg-[#071620]/90 backdrop-blur-md p-8 rounded-3xl border border-emerald-400/20 hover:border-teal-300/50 space-y-4 cursor-pointer transition-all hover:-translate-y-1"
              >
                <div className="w-12 h-12 bg-teal-400/15 border border-teal-400/35 rounded-xl flex items-center justify-center text-teal-300">
                  <ShieldCheck className="w-6 h-6" />
                </div>
                <h3 className="font-display text-2xl font-bold text-amber-50">
                  Examination Updates
                </h3>
                <p className="font-display text-4xl font-bold text-teal-300">Alerts</p>
                <p className="text-sm text-slate-400">Click to send exam alerts</p>
              </div>
            </motion.div>
          ) : activeTab === 'attendance' ? (
            <motion.div
              key="attendance"
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -16 }}
            >
              {profile && (
                <AttendanceManager
                  faculty={profile}
                  students={acceptedMembers}
                  onBack={() => setActiveTab('overview')}
                />
              )}
            </motion.div>
          ) : activeTab === 'assignments' ? (
            <motion.div
              key="assignments"
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -16 }}
            >
              {profile && (
                <AssignmentManager faculty={profile} onBack={() => setActiveTab('overview')} />
              )}
            </motion.div>
          ) : activeTab === 'declined' ? (
            <motion.div
              key="declined"
              initial={{ opacity: 0, x: 16 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -16 }}
              className="space-y-6"
            >
              <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
                <div className="space-y-1">
                  <h3 className="font-display text-3xl font-bold text-amber-50">
                    Declined Requests
                  </h3>
                  <p className="text-slate-400 text-sm">
                    Requests previously declined by admins
                  </p>
                </div>
                <div className="flex bg-[#040e15] p-1.5 border border-emerald-400/20 w-full sm:w-fit gap-2">
                  <button
                    onClick={() => setActiveTab('requests')}
                    className="flex-1 sm:flex-none px-5 py-2 font-mono text-xs uppercase tracking-[0.14em] font-bold text-slate-300 hover:text-amber-100"
                  >
                    Pending ({pendingRequests.length})
                  </button>
                  <button
                    onClick={() => setActiveTab('students')}
                    className="flex-1 sm:flex-none px-5 py-2 font-mono text-xs uppercase tracking-[0.14em] font-bold text-slate-300 hover:text-amber-100"
                  >
                    Accepted ({acceptedMembers.length})
                  </button>
                  <button
                    onClick={() => setActiveTab('declined')}
                    className="flex-1 sm:flex-none px-5 py-2 font-mono text-xs uppercase tracking-[0.14em] font-bold bg-rose-500 text-white"
                  >
                    Declined ({declinedRequests.length})
                  </button>
                </div>
              </div>

              {declinedRequests.length === 0 ? (
                <div className="bg-[#071620]/90 rounded-3xl p-16 text-center border border-dashed border-emerald-400/20">
                  <p className="text-slate-400 font-medium">No declined requests.</p>
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-5">
                  {declinedRequests.map((req) => (
                    <div
                      key={req.id}
                      className="bg-[#071620]/90 p-6 rounded-2xl border border-rose-400/25 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                    >
                      <div>
                        <h4 className="font-display text-xl font-bold text-amber-50">
                          {req.firstName} {req.lastName}
                        </h4>
                        <p className="text-sm text-emerald-300 font-medium">{req.clubName}</p>
                        <p className="text-xs text-slate-400 mt-1">
                          Reg: {req.registrationNumber} · {req.branch} · {req.session}
                        </p>
                      </div>
                      <button
                        disabled={reviewingId === req.id}
                        onClick={() => handleReviewDecision(req, 'accepted')}
                        className="px-5 py-2.5 bg-emerald-400 hover:bg-emerald-300 text-[#041016] font-mono text-xs uppercase tracking-[0.16em] font-bold clip-chamfer transition disabled:opacity-50"
                      >
                        Accept Instead
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </motion.div>
          ) : (
            <motion.div
              key="requests"
              initial={{ opacity: 0, x: 16 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -16 }}
              className="space-y-6"
            >
              <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
                <div className="space-y-1">
                  <h3 className="font-display text-3xl font-bold text-amber-50">
                    Membership Requests
                  </h3>
                  <p className="text-slate-400 text-sm">
                    Accept or decline incoming student club membership requests
                  </p>
                </div>

                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
                  <select
                    aria-label="Filter requests by club"
                    value={requestClubFilter}
                    onChange={(e) => setRequestClubFilter(e.target.value)}
                    className="px-4 py-2.5 bg-[#040e15] border border-emerald-400/25 text-xs font-mono text-slate-100 outline-none focus:border-emerald-300 cursor-pointer"
                  >
                    <option value="All Clubs" className="bg-[#06141d]">
                      All Clubs
                    </option>
                    {OFFICIAL_CLUBS.map((club, index) => (
                      <option key={club} value={club} className="bg-[#06141d]">
                        {index + 1}. {club}
                      </option>
                    ))}
                  </select>

                  <div className="flex bg-[#040e15] p-1.5 border border-emerald-400/20 gap-2">
                    <button
                      onClick={() => setActiveTab('requests')}
                      className="flex-1 sm:flex-none px-4 py-2 font-mono text-xs uppercase tracking-[0.14em] font-bold bg-emerald-400 text-[#041016]"
                    >
                      Pending ({pendingRequests.length})
                    </button>
                    <button
                      onClick={() => setActiveTab('students')}
                      className="flex-1 sm:flex-none px-4 py-2 font-mono text-xs uppercase tracking-[0.14em] font-bold text-slate-300 hover:text-amber-100"
                    >
                      Accepted ({acceptedMembers.length})
                    </button>
                    <button
                      onClick={() => setActiveTab('declined')}
                      className="flex-1 sm:flex-none px-4 py-2 font-mono text-xs uppercase tracking-[0.14em] font-bold text-slate-300 hover:text-amber-100"
                    >
                      Declined ({declinedRequests.length})
                    </button>
                  </div>
                </div>
              </div>

              {pendingRequests.length === 0 ? (
                <div className="bg-[#071620]/90 rounded-3xl p-16 text-center border border-dashed border-emerald-400/20">
                  <p className="text-slate-400 font-medium">
                    No pending membership requests right now.
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-6">
                  {pendingRequests.map((req) => (
                    <motion.div
                      layout
                      key={req.id}
                      className="bg-[#071620]/90 backdrop-blur-md p-6 md:p-8 rounded-3xl border border-emerald-400/25 relative overflow-hidden shadow-[0_18px_50px_rgba(0,0,0,0.45)]"
                    >
                      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-6 mb-6 border-b border-emerald-400/15">
                        <div>
                          <p className="font-mono text-[10px] uppercase tracking-[0.22em] text-amber-300">
                            Pending Club Request
                          </p>
                          <h3 className="font-display text-2xl font-bold text-amber-50 mt-0.5">
                            {req.firstName} {req.lastName}
                          </h3>
                        </div>

                        <div className="flex items-center gap-3">
                          <button
                            disabled={reviewingId === req.id}
                            onClick={() => handleReviewDecision(req, 'accepted')}
                            className="flex-1 sm:flex-none inline-flex items-center justify-center gap-2 px-6 py-3 bg-emerald-400 hover:bg-emerald-300 text-[#041016] font-mono text-xs uppercase tracking-[0.18em] font-bold clip-chamfer transition-all active:scale-95 disabled:opacity-50"
                          >
                            <Check className="w-4 h-4" />
                            <span>Accept</span>
                          </button>
                          <button
                            disabled={reviewingId === req.id}
                            onClick={() => handleReviewDecision(req, 'declined')}
                            className="flex-1 sm:flex-none inline-flex items-center justify-center gap-2 px-6 py-3 bg-rose-500/15 hover:bg-rose-500/30 border border-rose-400/45 text-rose-200 font-mono text-xs uppercase tracking-[0.18em] font-bold transition-all active:scale-95 disabled:opacity-50"
                          >
                            <X className="w-4 h-4" />
                            <span>Decline</span>
                          </button>
                        </div>
                      </div>

                      <div className="flex flex-col md:flex-row items-center md:items-start gap-8">
                        <div className="shrink-0">
                          <div className="w-28 h-28 md:w-32 md:h-32 rounded-full overflow-hidden border-2 border-emerald-400/35">
                            <img
                              src={req.profilePicture || defaultProfileImg}
                              alt="Profile"
                              className="w-full h-full object-cover"
                            />
                          </div>
                        </div>

                        <div className="flex-1 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-8 gap-y-5 w-full">
                          <div className="space-y-1">
                            <span className="font-mono text-[10px] uppercase tracking-[0.2em] text-emerald-300">
                              Selected Club
                            </span>
                            <p className="text-base font-bold text-emerald-200">{req.clubName}</p>
                          </div>

                          <div className="space-y-1">
                            <span className="font-mono text-[10px] uppercase tracking-[0.2em] text-slate-400">
                              Registration Number
                            </span>
                            <p className="text-base font-bold text-slate-100">
                              {req.registrationNumber}
                            </p>
                          </div>

                          <div className="space-y-1">
                            <span className="font-mono text-[10px] uppercase tracking-[0.2em] text-slate-400">
                              Branch
                            </span>
                            <p className="text-base font-bold text-slate-100">{req.branch}</p>
                          </div>

                          <div className="space-y-1">
                            <span className="font-mono text-[10px] uppercase tracking-[0.2em] text-slate-400">
                              Session
                            </span>
                            <p className="text-base font-bold text-slate-100">{req.session}</p>
                          </div>

                          {req.email && (
                            <div className="space-y-1">
                              <span className="font-mono text-[10px] uppercase tracking-[0.2em] text-slate-400">
                                Email
                              </span>
                              <p className="text-sm font-semibold text-slate-200 break-all">
                                {req.email}
                              </p>
                            </div>
                          )}

                          <div className="space-y-1">
                            <div className="flex items-center gap-1.5 text-slate-400">
                              <Clock className="w-3.5 h-3.5 text-emerald-400" />
                              <span className="font-mono text-[10px] font-bold uppercase tracking-[0.2em]">
                                Submitted At
                              </span>
                            </div>
                            <p className="font-mono text-xs font-semibold text-emerald-300">
                              {new Date(req.createdAt).toLocaleDateString('en-GB', {
                                day: '2-digit',
                                month: 'short',
                                year: 'numeric',
                                hour: '2-digit',
                                minute: '2-digit',
                              })}
                            </p>
                          </div>
                        </div>
                      </div>
                    </motion.div>
                  ))}
                </div>
              )}
            </motion.div>
          )}
        </AnimatePresence>

        {isAlertFormOpen && profile && (
          <ExaminationAlertForm
            onClose={() => setIsAlertFormOpen(false)}
            facultyBranch={profile.branch}
          />
        )}
        {isAnnouncementFormOpen && (
          <PublicAnnouncementForm onClose={() => setIsAnnouncementFormOpen(false)} />
        )}
      </div>
    </div>
  );
}
