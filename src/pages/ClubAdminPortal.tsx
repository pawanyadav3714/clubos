import React, { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import {
  supabase,
  handleSupabaseError,
  isSchemaMissingError,
  OperationType,
  mapClubRequestRow,
  mapClubEventRow,
  formatTimestamp,
} from '../lib/supabase';
import {
  ClubMembershipRequest,
  fetchAllAdminMembershipRequests,
  reviewMembershipRequest,
  MEMBERSHIP_SYNC_EVENT,
} from '../lib/membershipRequests';
import { ArrowLeft, Check, X, LogOut, Megaphone, Trash2, Plus } from 'lucide-react';
import { toast } from 'react-hot-toast';
import { POSTS } from '../constants';
import DoomBlueprintBackdrop from '../components/DoomBlueprintBackdrop';

interface Request {
  id: string;
  clubId: string;
  clubLabel?: string;
  firstName: string;
  lastName: string;
  branch: string;
  session?: string;
  mobileNo?: string;
  registrationNo: string;
  post: string;
  status: 'pending' | 'approved' | 'rejected';
  createdAt: any;
  source?: 'club_requests' | 'membership';
  membershipRequest?: ClubMembershipRequest;
}

interface ClubAnnouncement {
  id: string;
  clubId: string;
  title: string;
  description: string;
  createdAt: any;
}

interface LocalClubAdmin {
  firstName: string;
  lastName: string;
  mobileNo: string;
  registrationNo: string;
  branch: string;
  session: string;
}

function normalizeClubKey(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]/g, '');
}

function clubMatchesRoute(routeClub: string, candidateClub: string): boolean {
  const a = normalizeClubKey(decodeURIComponent(routeClub || ''));
  const b = normalizeClubKey(candidateClub || '');
  if (!a || !b) return true;
  if (a === b || a.includes(b) || b.includes(a)) return true;
  // Acronym helper (e.g. "sic" matches "Science & Innovation Club (SIC)")
  const tokens = candidateClub
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter(Boolean);
  return tokens.includes(a);
}

function mapMembershipToPortalRequest(req: ClubMembershipRequest, routeClub: string): Request {
  return {
    id: `member_${req.id}`,
    clubId: routeClub,
    clubLabel: req.clubName,
    firstName: req.firstName,
    lastName: req.lastName,
    branch: req.branch,
    session: req.session,
    registrationNo: req.registrationNumber,
    post: 'Club Member',
    status:
      req.status === 'accepted'
        ? 'approved'
        : req.status === 'declined'
        ? 'rejected'
        : 'pending',
    createdAt: req.createdAt,
    source: 'membership',
    membershipRequest: req,
  };
}

export default function ClubAdminPortal() {
  const { clubName } = useParams<{ clubName: string }>();
  const navigate = useNavigate();
  const [isAdminAuthenticated, setIsAdminAuthenticated] = useState(false);
  const [authMode, setAuthMode] = useState<'login' | 'register'>('login');
  const [formData, setFormData] = useState({
    firstName: '',
    lastName: '',
    mobileNo: '',
    registrationNo: '',
    branch: '',
    session: '',
  });
  const [isVerifying, setIsVerifying] = useState(false);
  const [requests, setRequests] = useState<Request[]>([]);
  const [announcements, setAnnouncements] = useState<ClubAnnouncement[]>([]);
  const [activeTab, setActiveTab] = useState<'pending' | 'approved' | 'rejected'>('pending');
  const [selectedPost, setSelectedPost] = useState('All');

  const [showEventModal, setShowEventModal] = useState(false);
  const [eventTitle, setEventTitle] = useState('');
  const [eventDesc, setEventDesc] = useState('');
  const [isCreatingEvent, setIsCreatingEvent] = useState(false);
  const [deleteEventId, setDeleteEventId] = useState<string | null>(null);

  useEffect(() => {
    const storedAuth = localStorage.getItem(`adminAuth_${clubName}`);
    if (storedAuth) {
      setIsAdminAuthenticated(true);
    }
  }, [clubName]);

  useEffect(() => {
    if (!isAdminAuthenticated || !clubName) return;
    let active = true;

    const fetchAdminData = async () => {
      const [reqRes, eventsRes, membershipReqs] = await Promise.all([
        supabase.from('club_requests').select('*').eq('club_id', clubName),
        supabase
          .from('club_events')
          .select('*')
          .eq('club_id', clubName)
          .order('created_at', { ascending: false }),
        fetchAllAdminMembershipRequests(),
      ]);

      const legacyRequests: Request[] =
        !reqRes.error && reqRes.data
          ? reqRes.data.map((row) => ({ ...mapClubRequestRow(row), source: 'club_requests' as const }))
          : [];

      if (reqRes.error && !isSchemaMissingError(reqRes.error)) {
        handleSupabaseError(reqRes.error, OperationType.LIST, 'club_requests');
      }

      const matchingMembershipRequests = membershipReqs
        .filter((r) => clubMatchesRoute(clubName, r.clubName))
        .map((r) => mapMembershipToPortalRequest(r, clubName));

      if (active) {
        setRequests([...matchingMembershipRequests, ...legacyRequests]);
      }

      if (eventsRes.error && !isSchemaMissingError(eventsRes.error)) {
        handleSupabaseError(eventsRes.error, OperationType.LIST, 'club_events');
      } else if (active && eventsRes.data) {
        setAnnouncements(eventsRes.data.map(mapClubEventRow));
      }
    };

    void fetchAdminData();

    const onSync = () => {
      void fetchAdminData();
    };
    window.addEventListener(MEMBERSHIP_SYNC_EVENT, onSync);
    window.addEventListener('storage', onSync);

    const channel = supabase
      .channel(`club-admin-${clubName}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'club_requests' },
        () => {
          void fetchAdminData();
        }
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'club_members' },
        () => {
          void fetchAdminData();
        }
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'club_events' },
        () => {
          void fetchAdminData();
        }
      )
      .subscribe();

    return () => {
      active = false;
      window.removeEventListener(MEMBERSHIP_SYNC_EVENT, onSync);
      window.removeEventListener('storage', onSync);
      void supabase.removeChannel(channel);
    };
  }, [isAdminAuthenticated, clubName]);

  const readLocalClubAdmins = (clubKey: string): LocalClubAdmin[] => {
    try {
      const raw = localStorage.getItem(`clubAdmins_${clubKey}`);
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  };

  const handleAdminRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!clubName) return;
    setIsVerifying(true);
    try {
      const { error } = await supabase.from('club_admins').insert({
        club_id: clubName,
        first_name: formData.firstName.trim(),
        last_name: formData.lastName.trim(),
        mobile_no: formData.mobileNo.trim(),
        registration_no: formData.registrationNo.trim(),
        branch: formData.branch,
        session: formData.session,
      });

      if (error && !isSchemaMissingError(error)) {
        handleSupabaseError(error, OperationType.CREATE, 'club_admins');
        toast.error('Registration failed');
        return;
      }

      // Always store locally as fallback so login succeeds even without legacy club_admins table
      const existingAdmins = readLocalClubAdmins(clubName);
      localStorage.setItem(
        `clubAdmins_${clubName}`,
        JSON.stringify([
          ...existingAdmins,
          {
            firstName: formData.firstName.trim(),
            lastName: formData.lastName.trim(),
            mobileNo: formData.mobileNo.trim(),
            registrationNo: formData.registrationNo.trim(),
            branch: formData.branch,
            session: formData.session,
          },
        ])
      );

      toast.success('Admin registered successfully! Please login.');
      setAuthMode('login');
      setFormData({
        firstName: '',
        lastName: '',
        mobileNo: '',
        registrationNo: '',
        branch: '',
        session: '',
      });
    } catch (error) {
      toast.error('Registration failed');
      console.error(error);
    } finally {
      setIsVerifying(false);
    }
  };

  const handleAdminLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!clubName) return;
    setIsVerifying(true);
    try {
      const regNo = formData.registrationNo.trim();
      const mobNo = formData.mobileNo.trim();

      const { data, error } = await supabase
        .from('club_admins')
        .select('id')
        .eq('club_id', clubName)
        .eq('registration_no', regNo)
        .eq('mobile_no', mobNo)
        .limit(1);

      const localMatch = readLocalClubAdmins(clubName).some(
        (a) => a.registrationNo === regNo && a.mobileNo === mobNo
      );

      if (error && !isSchemaMissingError(error) && !localMatch) {
        handleSupabaseError(error, OperationType.LIST, 'club_admins');
        toast.error('Login failed');
        return;
      }

      if ((data && data.length > 0) || localMatch) {
        localStorage.setItem(`adminAuth_${clubName}`, 'true');
        setIsAdminAuthenticated(true);
        toast.success('Login successful');
      } else {
        toast.error('Invalid credentials. Please register first or verify your details.');
      }
    } catch (error) {
      toast.error('Login failed');
      console.error(error);
    } finally {
      setIsVerifying(false);
    }
  };

  const handleLogout = () => {
    localStorage.removeItem(`adminAuth_${clubName}`);
    setIsAdminAuthenticated(false);
    toast.success('Logged out from Admin Dashboard');
  };

  const handleCreateEvent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!clubName || !eventTitle.trim()) return;

    setIsCreatingEvent(true);
    try {
      const { data, error } = await supabase
        .from('club_events')
        .insert({
          club_id: clubName,
          title: eventTitle.trim(),
          description: eventDesc.trim(),
        })
        .select()
        .single();

      if (error) {
        handleSupabaseError(error, OperationType.CREATE, 'club_events');
        toast.error('Failed to create announcement');
        return;
      }

      if (data) {
        setAnnouncements((prev) => [mapClubEventRow(data), ...prev]);
      }
      toast.success('Announcement published successfully');
      setEventTitle('');
      setEventDesc('');
      setShowEventModal(false);
    } catch {
      toast.error('Failed to create announcement');
    } finally {
      setIsCreatingEvent(false);
    }
  };

  const handleDeleteEvent = async (eventId: string) => {
    try {
      const { error } = await supabase.from('club_events').delete().eq('id', eventId);
      if (error) {
        handleSupabaseError(error, OperationType.DELETE, `club_events/${eventId}`);
        toast.error('Failed to delete announcement');
        return;
      }
      setAnnouncements((prev) => prev.filter((a) => a.id !== eventId));
      setDeleteEventId(null);
      toast.success('Announcement deleted');
    } catch (err: any) {
      handleSupabaseError(err, OperationType.DELETE, `club_events/${eventId}`);
      toast.error('Failed to delete announcement');
    }
  };

  const handleAction = async (requestId: string, studentData: Request, status: 'approved' | 'rejected') => {
    if (!clubName) return;
    try {
      if (studentData.source === 'membership' && studentData.membershipRequest) {
        const decision = status === 'approved' ? 'accepted' : 'declined';
        const updated = await reviewMembershipRequest(
          studentData.membershipRequest,
          decision,
          `${clubName} Admin`
        );
        setRequests((prev) =>
          prev.map((r) =>
            r.id === requestId
              ? { ...r, status, membershipRequest: updated }
              : r
          )
        );
        toast.success(
          status === 'approved'
            ? `${studentData.firstName} accepted as a member!`
            : `${studentData.firstName}'s request declined.`
        );
        return;
      }

      const { error: updateError } = await supabase
        .from('club_requests')
        .update({ status })
        .eq('id', requestId);

      if (updateError) {
        handleSupabaseError(updateError, OperationType.UPDATE, `club_requests/${requestId}`);
        toast.error('Failed to update status');
        return;
      }

      if (status === 'approved') {
        const studentId = `${studentData.firstName}-${studentData.lastName}-${Date.now()}`;
        const { error: studentError } = await supabase.from('club_students').upsert(
          {
            id: studentId,
            club_id: clubName,
            first_name: studentData.firstName,
            last_name: studentData.lastName,
            branch: studentData.branch,
            session: studentData.session || '',
            registration_no: studentData.registrationNo,
            mobile_no: studentData.mobileNo || '',
            post: studentData.post,
            approved_at: new Date().toISOString(),
          },
          { onConflict: 'id' }
        );
        if (studentError) {
          handleSupabaseError(studentError, OperationType.WRITE, `club_students/${studentId}`);
        }
      }

      setRequests((prev) => prev.map((r) => (r.id === requestId ? { ...r, status } : r)));
      toast.success(status === 'approved' ? 'Accepted as a member' : 'Request declined');
    } catch (err) {
      handleSupabaseError(err, OperationType.UPDATE, `club_requests/${requestId}`);
      toast.error('Failed to update status');
    }
  };

  const inputClass =
    'w-full px-4 py-3 bg-[#040e15]/90 border border-emerald-400/20 text-slate-100 placeholder:text-slate-500 text-sm focus:border-emerald-400/70 focus:ring-2 focus:ring-emerald-400/20 outline-none transition-all';

  if (!isAdminAuthenticated) {
    return (
      <div className="relative flex-1 min-h-[calc(100vh-72px)] flex items-center justify-center px-4 py-12 text-slate-100 overflow-x-clip">
        <DoomBlueprintBackdrop />

        <div className="relative z-10 w-full max-w-md bg-[#06141d]/90 backdrop-blur-md p-6 sm:p-8 border border-emerald-400/25 shadow-[0_24px_70px_rgba(0,0,0,0.65)]">
          <span aria-hidden="true" className="pointer-events-none absolute top-0 left-0 w-3.5 h-3.5 border-t-2 border-l-2 border-emerald-400/75" />
          <span aria-hidden="true" className="pointer-events-none absolute top-0 right-0 w-3.5 h-3.5 border-t-2 border-r-2 border-emerald-400/75" />
          <span aria-hidden="true" className="pointer-events-none absolute bottom-0 left-0 w-3.5 h-3.5 border-b-2 border-l-2 border-emerald-400/75" />
          <span aria-hidden="true" className="pointer-events-none absolute bottom-0 right-0 w-3.5 h-3.5 border-b-2 border-r-2 border-emerald-400/75" />

          <button
            onClick={() => navigate(`/clubs/${clubName}`)}
            className="flex items-center gap-2 font-mono text-xs uppercase tracking-[0.18em] text-slate-400 hover:text-emerald-300 mb-6 transition-colors"
          >
            <ArrowLeft className="w-4 h-4" /> Back to Dashboard
          </button>

          <div className="mb-6">
            <p className="font-mono text-[10px] uppercase tracking-[0.28em] text-emerald-300/80 mb-1">
              Club Admin Access
            </p>
            <h1 className="font-display text-2xl font-bold text-amber-50 capitalize">{clubName}</h1>
          </div>

          <div className="flex gap-3 mb-7">
            <button
              className={`flex-1 py-2.5 font-mono text-xs font-bold uppercase tracking-[0.18em] border transition ${
                authMode === 'login'
                  ? 'bg-emerald-400 text-[#041016] border-emerald-400'
                  : 'bg-[#040e15] text-slate-300 border-emerald-400/20 hover:border-emerald-400/45'
              }`}
              onClick={() => setAuthMode('login')}
            >
              Login
            </button>
            <button
              className={`flex-1 py-2.5 font-mono text-xs font-bold uppercase tracking-[0.18em] border transition ${
                authMode === 'register'
                  ? 'bg-emerald-400 text-[#041016] border-emerald-400'
                  : 'bg-[#040e15] text-slate-300 border-emerald-400/20 hover:border-emerald-400/45'
              }`}
              onClick={() => setAuthMode('register')}
            >
              Register
            </button>
          </div>

          <form onSubmit={authMode === 'register' ? handleAdminRegister : handleAdminLogin} className="space-y-4">
            {authMode === 'register' && (
              <>
                <input type="text" placeholder="First Name" value={formData.firstName} onChange={(e) => setFormData({ ...formData, firstName: e.target.value })} className={inputClass} required />
                <input type="text" placeholder="Last Name" value={formData.lastName} onChange={(e) => setFormData({ ...formData, lastName: e.target.value })} className={inputClass} required />
                <input type="tel" placeholder="Mobile no." value={formData.mobileNo} onChange={(e) => setFormData({ ...formData, mobileNo: e.target.value })} className={inputClass} required />
                <input type="text" placeholder="Registration no." value={formData.registrationNo} onChange={(e) => setFormData({ ...formData, registrationNo: e.target.value })} className={inputClass} required />
                <select value={formData.branch} onChange={(e) => setFormData({ ...formData, branch: e.target.value })} className={inputClass} required>
                  <option value="" className="bg-[#06141d]">Select Branch</option>
                  <option value="Computer Science and Engineering" className="bg-[#06141d]">Computer Science and Engineering</option>
                  <option value="Electrical Engineering" className="bg-[#06141d]">Electrical Engineering</option>
                  <option value="Mechanical Engineering" className="bg-[#06141d]">Mechanical Engineering</option>
                  <option value="Civil Engineering" className="bg-[#06141d]">Civil Engineering</option>
                </select>
                <select value={formData.session} onChange={(e) => setFormData({ ...formData, session: e.target.value })} className={inputClass} required>
                  <option value="" className="bg-[#06141d]">Select Session</option>
                  <option value="2022-26" className="bg-[#06141d]">2022-26</option>
                  <option value="2023-27" className="bg-[#06141d]">2023-27</option>
                  <option value="2024-28" className="bg-[#06141d]">2024-28</option>
                  <option value="2025-29" className="bg-[#06141d]">2025-29</option>
                </select>
              </>
            )}
            {authMode === 'login' && (
              <>
                <input type="text" placeholder="Registration no." value={formData.registrationNo} onChange={(e) => setFormData({ ...formData, registrationNo: e.target.value })} className={inputClass} required />
                <input type="tel" placeholder="Mobile no." value={formData.mobileNo} onChange={(e) => setFormData({ ...formData, mobileNo: e.target.value })} className={inputClass} required />
              </>
            )}
            <button
              type="submit"
              disabled={isVerifying}
              className="w-full py-3.5 bg-emerald-400 hover:bg-emerald-300 text-[#041016] font-mono text-xs font-bold uppercase tracking-[0.22em] clip-chamfer transition-all disabled:opacity-50"
            >
              {isVerifying ? 'Processing...' : (authMode === 'register' ? 'Register' : 'Login')}
            </button>
          </form>
        </div>
      </div>
    );
  }

  const filteredRequests = requests.filter(
    (r) => r.status === activeTab && (selectedPost === 'All' || r.post === selectedPost)
  );

  return (
    <div className="relative flex-1 min-h-screen text-slate-100 overflow-x-clip">
      <DoomBlueprintBackdrop />

      <div className="relative z-10 space-y-8 max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-8 pb-20">
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div>
            <button
              onClick={() => navigate(`/clubs/${clubName}`)}
              className="flex items-center gap-2 font-mono text-xs uppercase tracking-[0.18em] text-slate-400 hover:text-emerald-300 mb-2 transition-colors"
            >
              <ArrowLeft className="w-4 h-4" /> Back to Dashboard
            </button>
            <h1 className="font-display text-3xl sm:text-4xl font-bold text-amber-50 capitalize">{clubName} Admin</h1>
          </div>

          <button
            onClick={handleLogout}
            className="flex items-center gap-2 px-5 py-2.5 bg-rose-500/15 border border-rose-400/35 text-rose-300 hover:bg-rose-500/25 font-mono text-xs uppercase tracking-[0.16em] font-bold transition-colors"
          >
            <LogOut className="w-4 h-4" /> Logout
          </button>
        </div>

        {/* Announcements & Events */}
        <div className="bg-[#071620]/90 backdrop-blur-md rounded-3xl border border-emerald-400/20 p-6 md:p-8 shadow-[0_18px_50px_rgba(0,0,0,0.45)]">
          <div className="flex justify-between items-center mb-6 gap-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 bg-emerald-400/10 border border-emerald-400/30 text-emerald-300 rounded-xl flex items-center justify-center">
                <Megaphone className="w-5 h-5" />
              </div>
              <h2 className="font-display text-xl sm:text-2xl font-bold text-amber-50">Upcoming Events</h2>
            </div>
            <button
              onClick={() => setShowEventModal(true)}
              className="flex items-center gap-2 px-4 py-2.5 bg-emerald-400 hover:bg-emerald-300 text-[#041016] font-mono text-xs uppercase tracking-[0.16em] font-bold clip-chamfer transition"
            >
              <Plus className="w-4 h-4" /> Announce
            </button>
          </div>

          {announcements.length === 0 ? (
            <div className="text-center py-8 bg-[#040e15]/70 rounded-2xl border border-dashed border-emerald-400/20">
              <p className="text-slate-400 font-medium">No upcoming events or announcements.</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {announcements.map((ann) => (
                <div
                  key={ann.id}
                  className="p-5 rounded-2xl border border-emerald-400/15 bg-[#040e15]/80 flex flex-col group hover:border-emerald-300/35 transition relative"
                >
                  <div className="flex justify-between items-start mb-2">
                    <h3 className="font-bold text-amber-50 text-lg">{ann.title}</h3>
                    <button
                      onClick={() => setDeleteEventId(ann.id)}
                      className="text-slate-400 hover:text-rose-400 hover:bg-rose-500/10 p-1.5 rounded-lg transition opacity-0 group-hover:opacity-100"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                    {deleteEventId === ann.id && (
                      <div className="absolute inset-0 bg-[#030b10]/85 backdrop-blur-sm rounded-2xl flex items-center justify-center p-3 z-50">
                        <div className="text-center bg-[#071620] p-4 rounded-xl border border-emerald-400/25">
                          <p className="text-xs font-bold text-slate-100 mb-3">Delete announcement?</p>
                          <div className="flex gap-2 justify-center">
                            <button onClick={() => setDeleteEventId(null)} className="px-3 py-1 bg-slate-800 text-slate-200 text-xs font-semibold rounded-md hover:bg-slate-700">
                              Cancel
                            </button>
                            <button onClick={() => handleDeleteEvent(ann.id)} className="px-3 py-1 bg-rose-600 text-white text-xs font-semibold rounded-md hover:bg-rose-500">
                              Delete
                            </button>
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                  <p className="text-slate-300 text-sm mb-4 flex-1 whitespace-pre-wrap">{ann.description}</p>
                  <div className="font-mono text-[11px] text-slate-400 uppercase tracking-wider">
                    {formatTimestamp(ann.createdAt)}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Requests Panel */}
        <div className="bg-[#071620]/90 backdrop-blur-md rounded-3xl border border-emerald-400/20 overflow-hidden shadow-[0_18px_50px_rgba(0,0,0,0.45)]">
          <div className="flex border-b border-emerald-400/15 overflow-x-auto hide-scrollbar">
            {(['pending', 'approved', 'rejected'] as const).map((tab) => (
              <button
                key={tab}
                onClick={() => setActiveTab(tab)}
                className={`flex-1 min-w-[120px] py-4 px-5 text-center font-mono text-xs uppercase tracking-[0.16em] font-bold transition-all border-b-2 ${
                  activeTab === tab
                    ? 'border-emerald-400 text-emerald-300 bg-emerald-400/10'
                    : 'border-transparent text-slate-400 hover:text-slate-200 hover:bg-white/5'
                }`}
              >
                {tab === 'approved' ? 'Accepted' : tab === 'rejected' ? 'Declined' : 'Pending'} ({requests.filter((r) => r.status === tab).length})
              </button>
            ))}
            <div className="border-l border-emerald-400/15 p-2 flex items-center">
              <select
                value={selectedPost}
                onChange={(e) => setSelectedPost(e.target.value)}
                className="bg-[#040e15] text-xs font-mono font-bold text-slate-200 py-2 px-3 border border-emerald-400/20 focus:outline-none"
              >
                <option value="All">All Posts</option>
                {POSTS.map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="p-6 md:p-8">
            {filteredRequests.length === 0 ? (
              <div className="text-center py-12">
                <p className="text-slate-400 font-medium">
                  No {activeTab === 'approved' ? 'accepted' : activeTab === 'rejected' ? 'declined' : 'pending'} students found.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                {filteredRequests.map((req) => (
                  <div
                    key={req.id}
                    className="flex flex-col p-6 bg-[#040e15]/85 border border-emerald-400/15 rounded-2xl hover:border-emerald-300/35 transition"
                  >
                    <div className="flex-1">
                      <div className="flex items-start justify-between mb-4">
                        <div className="w-12 h-12 bg-emerald-400/15 border border-emerald-400/30 text-emerald-300 rounded-xl flex items-center justify-center font-bold text-lg uppercase">
                          {req.firstName.charAt(0)}
                          {req.lastName.charAt(0)}
                        </div>
                        <span
                          className={`px-2.5 py-1 font-mono text-[10px] font-bold uppercase tracking-widest border ${
                            req.status === 'pending'
                              ? 'bg-amber-400/10 text-amber-300 border-amber-400/30'
                              : req.status === 'approved'
                              ? 'bg-emerald-400/10 text-emerald-300 border-emerald-400/30'
                              : 'bg-rose-400/10 text-rose-300 border-rose-400/30'
                          }`}
                        >
                          {req.status === 'approved'
                            ? 'Accepted'
                            : req.status === 'rejected'
                            ? 'Declined'
                            : 'Pending'}
                        </span>
                      </div>

                      <h3 className="font-bold text-lg text-amber-50 mb-1">
                        {req.firstName} {req.lastName}
                      </h3>
                      <p className="font-mono text-xs text-emerald-300 uppercase tracking-wider mb-4">
                        {req.clubLabel || req.post}
                      </p>

                      <div className="space-y-2 mb-6">
                        <p className="text-xs text-slate-400 flex justify-between gap-2">
                          <span>Branch:</span> <span className="text-slate-100 text-right">{req.branch}</span>
                        </p>
                        {req.session && (
                          <p className="text-xs text-slate-400 flex justify-between gap-2">
                            <span>Session:</span> <span className="text-slate-100">{req.session}</span>
                          </p>
                        )}
                        <p className="text-xs text-slate-400 flex justify-between gap-2">
                          <span>Reg No:</span> <span className="text-slate-100">{req.registrationNo}</span>
                        </p>
                        {req.mobileNo && (
                          <p className="text-xs text-slate-400 flex justify-between gap-2">
                            <span>Mobile:</span> <span className="text-slate-100">{req.mobileNo}</span>
                          </p>
                        )}
                      </div>
                    </div>

                    {req.status === 'pending' && (
                      <div className="flex gap-3 mt-auto pt-4 border-t border-emerald-400/15">
                        <button
                          onClick={() => handleAction(req.id, req, 'approved')}
                          className="flex-1 py-2.5 bg-emerald-400/15 hover:bg-emerald-400/25 border border-emerald-400/35 text-emerald-300 font-mono text-xs uppercase font-bold transition-colors flex items-center justify-center gap-1.5"
                        >
                          <Check className="w-4 h-4" /> Accept
                        </button>
                        <button
                          onClick={() => handleAction(req.id, req, 'rejected')}
                          className="flex-1 py-2.5 bg-rose-500/15 hover:bg-rose-500/25 border border-rose-400/35 text-rose-300 font-mono text-xs uppercase font-bold transition-colors flex items-center justify-center gap-1.5"
                        >
                          <X className="w-4 h-4" /> Decline
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {showEventModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm" onClick={() => setShowEventModal(false)}>
            <div
              className="bg-[#06141d] border border-emerald-400/30 p-7 sm:p-8 max-w-lg w-full shadow-2xl"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between mb-6">
                <h2 className="font-display text-2xl font-bold text-amber-50">New Announcement</h2>
                <button
                  onClick={() => setShowEventModal(false)}
                  className="w-8 h-8 flex items-center justify-center border border-emerald-400/25 text-slate-300 hover:text-white hover:border-emerald-300 transition-colors"
                >
                  ✕
                </button>
              </div>

              <form onSubmit={handleCreateEvent} className="space-y-4">
                <div>
                  <label className="block font-mono text-xs uppercase tracking-[0.16em] text-slate-300 mb-2">Title</label>
                  <input
                    type="text"
                    value={eventTitle}
                    onChange={(e) => setEventTitle(e.target.value)}
                    className={inputClass}
                    placeholder="e.g. Next Club Meeting"
                    required
                  />
                </div>
                <div>
                  <label className="block font-mono text-xs uppercase tracking-[0.16em] text-slate-300 mb-2">Description</label>
                  <textarea
                    value={eventDesc}
                    onChange={(e) => setEventDesc(e.target.value)}
                    className={`${inputClass} resize-none h-32`}
                    placeholder="Details about the event or announcement..."
                    required
                  />
                </div>
                <button
                  type="submit"
                  disabled={isCreatingEvent}
                  className="w-full py-3.5 bg-emerald-400 hover:bg-emerald-300 text-[#041016] font-mono text-xs font-bold uppercase tracking-[0.2em] clip-chamfer transition disabled:opacity-50 mt-2"
                >
                  {isCreatingEvent ? 'Publishing...' : 'Publish Announcement'}
                </button>
              </form>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
