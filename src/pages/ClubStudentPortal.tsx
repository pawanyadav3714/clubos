import React, { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import {
  supabase,
  handleSupabaseError,
  OperationType,
  mapClubStudentRow,
  mapClubRequestRow,
  mapClubEventRow,
  formatTimestamp,
} from '../lib/supabase';
import { Calendar, BookOpen, MessageSquare, ChevronRight, LogOut, User, Megaphone, ArrowLeft } from 'lucide-react';
import { BRANCHES, SESSIONS } from '../types';
import { POSTS } from '../constants';
import { toast } from 'react-hot-toast';
import DoomBlueprintBackdrop from '../components/DoomBlueprintBackdrop';

export default function ClubStudentPortal() {
  const { clubName } = useParams<{ clubName: string }>();
  const navigate = useNavigate();
  const [activeTab, setActiveTab] = useState<'login' | 'signup'>('signup');
  const [loading, setLoading] = useState(false);
  const [studentStatus, setStudentStatus] = useState<'none' | 'pending' | 'approved' | 'rejected'>('none');
  const [profileInfo, setProfileInfo] = useState<any>(null);
  const [showProfile, setShowProfile] = useState(false);
  const [showAnnouncements, setShowAnnouncements] = useState(false);
  const [announcements, setAnnouncements] = useState<any[]>([]);

  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [branch, setBranch] = useState(BRANCHES[0]);
  const [session, setSession] = useState(SESSIONS[0]);
  const [registrationNo, setRegistrationNo] = useState('');
  const [post, setPost] = useState(POSTS[0]);
  const [mobileNo, setMobileNo] = useState('');

  useEffect(() => {
    const checkLocalAuth = async () => {
      if (!clubName) return;
      const storedAuth = localStorage.getItem(`studentAuth_${clubName}`);
      if (!storedAuth) return;

      let studentInfo: any;
      try {
        studentInfo = JSON.parse(storedAuth);
      } catch {
        localStorage.removeItem(`studentAuth_${clubName}`);
        return;
      }

      if (studentInfo.firstName) setFirstName(studentInfo.firstName);
      if (studentInfo.lastName) setLastName(studentInfo.lastName);
      if (studentInfo.registrationNo) setRegistrationNo(studentInfo.registrationNo);
      if (studentInfo.mobileNo) setMobileNo(studentInfo.mobileNo);
      if (studentInfo.branch) setBranch(studentInfo.branch);

      let studQuery = supabase.from('club_students').select('*').eq('club_id', clubName);
      if (studentInfo.registrationNo) {
        studQuery = studQuery
          .eq('registration_no', studentInfo.registrationNo)
          .eq('mobile_no', studentInfo.mobileNo)
          .eq('branch', studentInfo.branch);
      } else {
        studQuery = studQuery
          .eq('first_name', studentInfo.firstName)
          .eq('last_name', studentInfo.lastName);
      }

      const { data: studentsData, error: studentsErr } = await studQuery.limit(1);
      if (studentsErr) {
        handleSupabaseError(studentsErr, OperationType.LIST, 'club_students');
        return;
      }

      if (studentsData && studentsData.length > 0) {
        const mapped = mapClubStudentRow(studentsData[0]);
        setStudentStatus('approved');
        setProfileInfo(mapped);
        setFirstName(mapped.firstName);
        setLastName(mapped.lastName);
        return;
      }

      let reqQuery = supabase.from('club_requests').select('*').eq('club_id', clubName);
      if (studentInfo.registrationNo) {
        reqQuery = reqQuery
          .eq('registration_no', studentInfo.registrationNo)
          .eq('mobile_no', studentInfo.mobileNo)
          .eq('branch', studentInfo.branch);
      } else {
        reqQuery = reqQuery
          .eq('first_name', studentInfo.firstName)
          .eq('last_name', studentInfo.lastName);
      }

      const { data: reqData, error: reqErr } = await reqQuery.limit(1);
      if (reqErr) {
        handleSupabaseError(reqErr, OperationType.LIST, 'club_requests');
        return;
      }

      if (reqData && reqData.length > 0) {
        const req = mapClubRequestRow(reqData[0]);
        setStudentStatus(req.status as 'pending' | 'rejected' | 'approved');
      } else {
        setStudentStatus('none');
        localStorage.removeItem(`studentAuth_${clubName}`);
      }
    };
    void checkLocalAuth();
  }, [clubName]);

  useEffect(() => {
    if (studentStatus !== 'approved' || !clubName) {
      setAnnouncements([]);
      return;
    }
    let active = true;

    const fetchEvents = async () => {
      const { data, error } = await supabase
        .from('club_events')
        .select('*')
        .eq('club_id', clubName)
        .order('created_at', { ascending: false });

      if (error) {
        handleSupabaseError(error, OperationType.LIST, 'club_events');
        return;
      }
      if (active && data) {
        setAnnouncements(data.map(mapClubEventRow));
      }
    };

    void fetchEvents();

    const channel = supabase
      .channel(`club-student-events-${clubName}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'club_events' },
        () => {
          void fetchEvents();
        }
      )
      .subscribe();

    return () => {
      active = false;
      void supabase.removeChannel(channel);
    };
  }, [clubName, studentStatus]);

  const handleLogout = async () => {
    localStorage.removeItem(`studentAuth_${clubName}`);
    setStudentStatus('none');
    setProfileInfo(null);
    setShowProfile(false);
    toast.success("Previous account logged out successfully");
  };

  const handleSignup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!clubName) return;
    setLoading(true);

    try {
      const { data: sessionData } = await supabase.auth.getSession();
      if (sessionData.session) {
        await supabase.auth.signOut();
      }

      const { data: existing, error: checkErr } = await supabase
        .from('club_requests')
        .select('id')
        .eq('club_id', clubName)
        .eq('registration_no', registrationNo.trim())
        .limit(1);

      if (checkErr) {
        handleSupabaseError(checkErr, OperationType.LIST, 'club_requests');
        toast.error('Failed to verify existing application');
        return;
      }
      if (existing && existing.length > 0) {
        toast.error('You have already applied.');
        return;
      }

      const { error: insertErr } = await supabase.from('club_requests').insert({
        club_id: clubName,
        first_name: firstName.trim(),
        last_name: lastName.trim(),
        branch,
        session,
        registration_no: registrationNo.trim(),
        mobile_no: mobileNo.trim(),
        post,
        status: 'pending',
      });

      if (insertErr) {
        handleSupabaseError(insertErr, OperationType.CREATE, 'club_requests');
        toast.error('Failed to submit request');
        return;
      }

      localStorage.setItem(
        `studentAuth_${clubName}`,
        JSON.stringify({ branch, registrationNo: registrationNo.trim(), mobileNo: mobileNo.trim() })
      );
      setStudentStatus('pending');
      toast.success('Request sent successfully to Club Admin');
    } catch (err) {
      toast.error('Failed to submit request');
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!clubName) return;
    setLoading(true);

    try {
      const { data: sessionData } = await supabase.auth.getSession();
      if (sessionData.session) {
        await supabase.auth.signOut();
      }

      const { data: studentRows, error: studentErr } = await supabase
        .from('club_students')
        .select('*')
        .eq('club_id', clubName)
        .eq('branch', branch)
        .eq('registration_no', registrationNo.trim())
        .eq('mobile_no', mobileNo.trim())
        .limit(1);

      if (studentErr) {
        handleSupabaseError(studentErr, OperationType.LIST, 'club_students');
        toast.error('Login failed');
        return;
      }

      if (studentRows && studentRows.length > 0) {
        const mapped = mapClubStudentRow(studentRows[0]);
        localStorage.setItem(
          `studentAuth_${clubName}`,
          JSON.stringify({ branch, registrationNo: registrationNo.trim(), mobileNo: mobileNo.trim() })
        );
        setStudentStatus('approved');
        setProfileInfo(mapped);
        setFirstName(mapped.firstName);
        setLastName(mapped.lastName);
        toast.success(`Welcome back ${mapped.firstName}!`);
        return;
      }

      const { data: reqRows, error: reqErr } = await supabase
        .from('club_requests')
        .select('*')
        .eq('club_id', clubName)
        .eq('branch', branch)
        .eq('registration_no', registrationNo.trim())
        .eq('mobile_no', mobileNo.trim())
        .limit(1);

      if (reqErr) {
        handleSupabaseError(reqErr, OperationType.LIST, 'club_requests');
        toast.error('Login failed');
        return;
      }

      if (reqRows && reqRows.length > 0) {
        const mapped = mapClubRequestRow(reqRows[0]);
        localStorage.setItem(
          `studentAuth_${clubName}`,
          JSON.stringify({ branch, registrationNo: registrationNo.trim(), mobileNo: mobileNo.trim() })
        );
        setFirstName(mapped.firstName);
        setLastName(mapped.lastName);
        setStudentStatus(mapped.status as 'pending' | 'rejected' | 'approved');
      } else {
        toast.error('No account found. Please sign up or check your details.');
      }
    } catch (err) {
      toast.error('Login failed');
    } finally {
      setLoading(false);
    }
  };

  const inputClass =
    'w-full px-4 py-3 bg-[#040e15]/90 border border-emerald-400/20 text-slate-100 placeholder:text-slate-500 text-sm focus:border-emerald-400/70 focus:ring-2 focus:ring-emerald-400/20 outline-none transition-all';

  if (studentStatus === 'approved') {
    return (
      <div className="relative flex-1 min-h-screen text-slate-100 overflow-x-clip">
        <DoomBlueprintBackdrop />

        <div className="relative z-10 max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8 pb-20">
          <div className="flex justify-between items-center bg-[#071620]/90 backdrop-blur-md p-4 rounded-2xl border border-emerald-400/20">
            <button
              onClick={() => setShowProfile(true)}
              className="flex items-center gap-3 hover:bg-emerald-400/10 p-2 pr-4 rounded-xl transition-colors cursor-pointer text-left"
            >
              <div className="w-10 h-10 bg-emerald-400/15 border border-emerald-400/35 text-emerald-300 rounded-full flex items-center justify-center font-bold">
                <User className="w-5 h-5" />
              </div>
              <div className="hidden sm:block">
                <p className="text-sm font-bold text-amber-50">
                  {firstName} {lastName}
                </p>
                <p className="font-mono text-[11px] text-emerald-300/80 uppercase tracking-wider">Student Portal</p>
              </div>
            </button>
            <div className="flex items-center gap-4">
              <span className="font-mono text-xs uppercase tracking-[0.18em] text-amber-100 hidden sm:inline-block border border-emerald-400/25 px-4 py-1.5 bg-[#040e15]">
                {clubName}
              </span>
            </div>
          </div>

          {showProfile && profileInfo && (
            <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm" onClick={() => setShowProfile(false)}>
              <div className="bg-[#06141d] border border-emerald-400/30 p-7 max-w-sm w-full shadow-2xl" onClick={(e) => e.stopPropagation()}>
                <div className="flex items-center justify-between mb-6">
                  <h2 className="font-display text-2xl font-bold text-amber-50">Student Profile</h2>
                  <button
                    onClick={() => setShowProfile(false)}
                    className="w-8 h-8 flex items-center justify-center border border-emerald-400/25 text-slate-300 hover:text-white transition-colors"
                  >
                    ✕
                  </button>
                </div>
                <div className="flex flex-col items-center mb-6">
                  <div className="w-20 h-20 bg-emerald-400/15 border border-emerald-400/35 text-emerald-300 rounded-full flex items-center justify-center font-bold text-2xl mb-4">
                    {profileInfo.firstName.charAt(0)}
                    {profileInfo.lastName.charAt(0)}
                  </div>
                  <h3 className="text-xl font-bold text-amber-50">
                    {profileInfo.firstName} {profileInfo.lastName}
                  </h3>
                  <p className="font-mono text-xs text-emerald-300 uppercase tracking-widest mt-2 bg-emerald-400/10 border border-emerald-400/25 px-3 py-1">
                    {profileInfo.post}
                  </p>
                </div>
                <div className="space-y-3 bg-[#040e15] p-5 border border-emerald-400/15">
                  <div className="flex justify-between items-center text-sm">
                    <span className="text-slate-400">Branch</span>
                    <span className="font-semibold text-slate-100 text-right">{profileInfo.branch}</span>
                  </div>
                  <div className="flex justify-between items-center text-sm">
                    <span className="text-slate-400">Session</span>
                    <span className="font-semibold text-slate-100">{profileInfo.session || 'N/A'}</span>
                  </div>
                  <div className="flex justify-between items-center text-sm">
                    <span className="text-slate-400">Reg No.</span>
                    <span className="font-semibold text-slate-100">{profileInfo.registrationNo}</span>
                  </div>
                  {profileInfo.mobileNo && (
                    <div className="flex justify-between items-center text-sm">
                      <span className="text-slate-400">Mobile No.</span>
                      <span className="font-semibold text-slate-100">{profileInfo.mobileNo}</span>
                    </div>
                  )}
                </div>

                <button
                  onClick={handleLogout}
                  className="w-full mt-6 flex items-center justify-center gap-2 text-rose-300 bg-rose-500/15 border border-rose-400/35 px-4 py-3 font-mono text-xs uppercase tracking-[0.16em] font-bold hover:bg-rose-500/25 transition"
                >
                  <LogOut className="w-4 h-4" /> Logout
                </button>
              </div>
            </div>
          )}

          <div className="relative overflow-hidden bg-[#06141d]/90 backdrop-blur-md border border-emerald-400/25 rounded-3xl p-8 md:p-12 shadow-[0_20px_60px_rgba(0,0,0,0.5)]">
            <p className="font-mono text-xs uppercase tracking-[0.28em] text-emerald-300/85 mb-3">
              Verified Member
            </p>
            <h1 className="font-display text-3xl sm:text-4xl md:text-5xl font-bold text-amber-50 mb-4 capitalize">
              Welcome to {clubName}!
            </h1>
            <p className="text-slate-300 text-base sm:text-lg max-w-2xl leading-relaxed">
              You are an official member. Stay updated with upcoming events, access learning resources, and collaborate with your peers.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <div
              onClick={() => setShowAnnouncements(true)}
              className="bg-[#071620]/90 backdrop-blur-md p-8 rounded-3xl border border-emerald-400/20 hover:border-emerald-300/45 transition-all group cursor-pointer"
            >
              <div className="w-14 h-14 bg-emerald-400/10 border border-emerald-400/30 text-emerald-300 rounded-2xl flex items-center justify-center mb-6 group-hover:scale-110 transition-transform">
                <Calendar className="w-7 h-7" />
              </div>
              <h3 className="font-display text-xl font-bold text-amber-50 mb-2">Upcoming Events</h3>
              <p className="text-slate-400 text-sm mb-5">View announcements and schedules.</p>
              <button className="font-mono text-xs uppercase tracking-[0.16em] text-emerald-300 font-bold flex items-center gap-1 group/btn">
                View Schedule <ChevronRight className="w-4 h-4 group-hover/btn:translate-x-1 transition-transform" />
              </button>
            </div>

            <div className="bg-[#071620]/90 backdrop-blur-md p-8 rounded-3xl border border-emerald-400/20 hover:border-amber-300/40 transition-all group">
              <div className="w-14 h-14 bg-amber-400/10 border border-amber-300/30 text-amber-300 rounded-2xl flex items-center justify-center mb-6 group-hover:scale-110 transition-transform">
                <BookOpen className="w-7 h-7" />
              </div>
              <h3 className="font-display text-xl font-bold text-amber-50 mb-2">Resources</h3>
              <p className="text-slate-400 text-sm mb-5">Access study materials and guides.</p>
              <button className="font-mono text-xs uppercase tracking-[0.16em] text-amber-300 font-bold flex items-center gap-1 group/btn">
                Browse Files <ChevronRight className="w-4 h-4 group-hover/btn:translate-x-1 transition-transform" />
              </button>
            </div>

            <div className="bg-[#071620]/90 backdrop-blur-md p-8 rounded-3xl border border-emerald-400/20 hover:border-teal-300/45 transition-all group">
              <div className="w-14 h-14 bg-teal-400/10 border border-teal-400/30 text-teal-300 rounded-2xl flex items-center justify-center mb-6 group-hover:scale-110 transition-transform">
                <MessageSquare className="w-7 h-7" />
              </div>
              <h3 className="font-display text-xl font-bold text-amber-50 mb-2">Discussions</h3>
              <p className="text-slate-400 text-sm mb-5">Connect with other club members.</p>
              <button className="font-mono text-xs uppercase tracking-[0.16em] text-teal-300 font-bold flex items-center gap-1 group/btn">
                Join Chat <ChevronRight className="w-4 h-4 group-hover/btn:translate-x-1 transition-transform" />
              </button>
            </div>
          </div>

          {showAnnouncements && (
            <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm" onClick={() => setShowAnnouncements(false)}>
              <div
                className="bg-[#06141d] border border-emerald-400/30 p-6 md:p-8 max-w-2xl w-full max-h-[85vh] overflow-y-auto shadow-2xl"
                onClick={(e) => e.stopPropagation()}
              >
                <div className="flex items-center justify-between mb-6 sticky top-0 bg-[#06141d] pb-4 border-b border-emerald-400/15">
                  <div className="flex items-center gap-3">
                    <div className="w-11 h-11 bg-emerald-400/10 border border-emerald-400/30 text-emerald-300 rounded-xl flex items-center justify-center">
                      <Megaphone className="w-5 h-5" />
                    </div>
                    <h2 className="font-display text-2xl font-bold text-amber-50">Announcements & Events</h2>
                  </div>
                  <button
                    onClick={() => setShowAnnouncements(false)}
                    className="w-9 h-9 flex items-center justify-center border border-emerald-400/25 text-slate-300 hover:text-white transition-colors"
                  >
                    ✕
                  </button>
                </div>

                {announcements.length === 0 ? (
                  <div className="text-center py-12">
                    <p className="text-slate-400 font-medium">No announcements or events right now.</p>
                  </div>
                ) : (
                  <div className="space-y-4">
                    {announcements.map((ann) => (
                      <div key={ann.id} className="p-6 rounded-2xl border border-emerald-400/15 bg-[#040e15] flex flex-col">
                        <h3 className="text-xl font-bold text-amber-50 mb-2">{ann.title}</h3>
                        <p className="text-sm text-slate-300 mb-4 flex-1 whitespace-pre-wrap">{ann.description}</p>
                        <div className="font-mono text-xs text-slate-400 uppercase tracking-wider flex items-center gap-2">
                          <Calendar className="w-3.5 h-3.5 text-emerald-400" />
                          {formatTimestamp(ann.createdAt)}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="relative flex-1 min-h-[calc(100vh-72px)] flex items-center justify-center px-4 py-12 text-slate-100 overflow-x-clip">
      <DoomBlueprintBackdrop />

      <div className="relative z-10 w-full max-w-lg bg-[#06141d]/90 backdrop-blur-md border border-emerald-400/25 shadow-[0_24px_70px_rgba(0,0,0,0.65)] overflow-hidden">
        <span aria-hidden="true" className="pointer-events-none absolute top-0 left-0 w-3.5 h-3.5 border-t-2 border-l-2 border-emerald-400/75" />
        <span aria-hidden="true" className="pointer-events-none absolute top-0 right-0 w-3.5 h-3.5 border-t-2 border-r-2 border-emerald-400/75" />
        <span aria-hidden="true" className="pointer-events-none absolute bottom-0 left-0 w-3.5 h-3.5 border-b-2 border-l-2 border-emerald-400/75" />
        <span aria-hidden="true" className="pointer-events-none absolute bottom-0 right-0 w-3.5 h-3.5 border-b-2 border-r-2 border-emerald-400/75" />

        <div className="p-6 sm:p-8 pb-4">
          <button
            onClick={() => navigate(`/clubs/${clubName}`)}
            className="flex items-center gap-2 font-mono text-xs uppercase tracking-[0.18em] text-slate-400 hover:text-emerald-300 mb-5 transition-colors"
          >
            <ArrowLeft className="w-4 h-4" /> Back to Hub
          </button>
          <p className="font-mono text-[10px] uppercase tracking-[0.28em] text-emerald-300/80 mb-1">
            Club Membership
          </p>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-amber-50 mb-1.5 capitalize">
            {clubName} Portal
          </h1>
          <p className="text-sm text-slate-400">Access the student ecosystem</p>
        </div>

        {studentStatus === 'pending' && (
          <div className="px-6 sm:px-8 pb-8">
            <div className="p-6 bg-amber-400/10 border border-amber-400/30 text-center space-y-3">
              <p className="font-display text-amber-200 font-bold text-lg">Your request is pending approval</p>
              <p className="text-slate-300 text-sm">The club admin will review your application soon.</p>
              <button
                onClick={handleLogout}
                className="mt-3 px-6 py-2.5 border border-amber-300/40 text-amber-200 hover:bg-amber-400/15 font-mono text-xs uppercase tracking-[0.16em] font-bold transition"
              >
                Logout
              </button>
            </div>
          </div>
        )}

        {studentStatus === 'rejected' && (
          <div className="px-6 sm:px-8 pb-8">
            <div className="p-6 bg-rose-500/10 border border-rose-400/30 text-center space-y-3">
              <p className="font-display text-rose-200 font-bold text-lg">Your request was rejected by Club Admin</p>
              <button
                onClick={handleLogout}
                className="mt-3 px-6 py-2.5 border border-rose-300/40 text-rose-200 hover:bg-rose-500/15 font-mono text-xs uppercase tracking-[0.16em] font-bold transition"
              >
                Return to Start
              </button>
            </div>
          </div>
        )}

        {studentStatus === 'none' && (
          <>
            <div className="flex border-y border-emerald-400/15">
              <button
                onClick={() => setActiveTab('login')}
                className={`flex-1 py-3.5 font-mono text-xs uppercase tracking-[0.18em] font-bold transition-all border-b-2 ${
                  activeTab === 'login'
                    ? 'border-emerald-400 text-emerald-300 bg-emerald-400/10'
                    : 'border-transparent text-slate-400 hover:text-slate-200'
                }`}
              >
                Login
              </button>
              <button
                onClick={() => setActiveTab('signup')}
                className={`flex-1 py-3.5 font-mono text-xs uppercase tracking-[0.18em] font-bold transition-all border-b-2 ${
                  activeTab === 'signup'
                    ? 'border-emerald-400 text-emerald-300 bg-emerald-400/10'
                    : 'border-transparent text-slate-400 hover:text-slate-200'
                }`}
              >
                Sign Up
              </button>
            </div>

            <div className="p-6 sm:p-8">
              {activeTab === 'login' ? (
                <form onSubmit={handleLogin} className="space-y-4">
                  <select value={branch} onChange={(e) => setBranch(e.target.value)} className={inputClass}>
                    {BRANCHES.map((b) => (
                      <option key={b} value={b} className="bg-[#06141d]">
                        {b}
                      </option>
                    ))}
                  </select>
                  <input type="text" placeholder="Registration No." value={registrationNo} onChange={(e) => setRegistrationNo(e.target.value)} required className={inputClass} />
                  <input type="tel" placeholder="Mobile No." value={mobileNo} onChange={(e) => setMobileNo(e.target.value)} required className={inputClass} />
                  <button
                    type="submit"
                    disabled={loading}
                    className="w-full py-3.5 mt-2 bg-emerald-400 hover:bg-emerald-300 text-[#041016] font-mono text-xs font-bold uppercase tracking-[0.22em] clip-chamfer disabled:opacity-50"
                  >
                    {loading ? 'Logging in...' : 'Login to Portal'}
                  </button>
                </form>
              ) : (
                <form onSubmit={handleSignup} className="space-y-4">
                  <div className="grid grid-cols-2 gap-3 sm:gap-4">
                    <input type="text" placeholder="First Name" value={firstName} onChange={(e) => setFirstName(e.target.value)} required className={inputClass} />
                    <input type="text" placeholder="Last Name" value={lastName} onChange={(e) => setLastName(e.target.value)} required className={inputClass} />
                  </div>
                  <input type="text" placeholder="Registration No." value={registrationNo} onChange={(e) => setRegistrationNo(e.target.value)} required className={inputClass} />
                  <input type="tel" placeholder="Mobile No." value={mobileNo} onChange={(e) => setMobileNo(e.target.value)} required className={inputClass} />
                  <select value={post} onChange={(e) => setPost(e.target.value)} className={inputClass}>
                    {POSTS.map((p) => (
                      <option key={p} value={p} className="bg-[#06141d]">
                        {p}
                      </option>
                    ))}
                  </select>
                  <select value={branch} onChange={(e) => setBranch(e.target.value)} className={inputClass}>
                    {BRANCHES.map((b) => (
                      <option key={b} value={b} className="bg-[#06141d]">
                        {b}
                      </option>
                    ))}
                  </select>
                  <select value={session} onChange={(e) => setSession(e.target.value)} className={inputClass}>
                    {SESSIONS.map((s) => (
                      <option key={s} value={s} className="bg-[#06141d]">
                        {s}
                      </option>
                    ))}
                  </select>
                  <button
                    type="submit"
                    disabled={loading}
                    className="w-full py-3.5 mt-2 bg-emerald-400 hover:bg-emerald-300 text-[#041016] font-mono text-xs font-bold uppercase tracking-[0.22em] clip-chamfer disabled:opacity-50"
                  >
                    {loading ? 'Submitting...' : 'Sign Up Request'}
                  </button>
                </form>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
