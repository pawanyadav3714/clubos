import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { toast } from 'react-hot-toast';
import {
  Search,
  CheckCircle2,
  Clock,
  XCircle,
  Send,
  Users,
  ArrowRight,
  Sparkles,
  FileCheck2,
  Building2,
} from 'lucide-react';
import {
  supabase,
  handleSupabaseError,
  OperationType,
  mapClubRequestRow,
  mapClubStudentRow,
  formatTimestamp,
} from '../lib/supabase';
import { BRANCHES, SESSIONS } from '../types';
import { POSTS } from '../constants';
import DoomBlueprintBackdrop from '../components/DoomBlueprintBackdrop';
import Footer from '../components/Footer';

interface ClubDrive {
  name: string;
  domain: string;
}

const CLUB_DRIVES: ClubDrive[] = [
  { name: 'Sandhan Club', domain: 'Research & Technical Forum' },
  { name: 'Code Hack Club', domain: 'Coding, AI & Development' },
  { name: 'Science & Innovation Club (SIC)', domain: 'Robotics, Science & Hardware' },
  { name: 'Entrepreneurship Cell (E-Cell)', domain: 'Startups & Entrepreneurship' },
  { name: 'Sports Club', domain: 'Athletics & Tournaments' },
  { name: 'Arts & Cultural Society', domain: 'Music, Dance & Stage' },
  { name: 'Rang Srijan', domain: 'Fine Arts & Painting' },
  { name: 'Literary Club', domain: 'Debate, Poetry & Writing' },
  { name: 'Eco Club', domain: 'Sustainability & Green Campus' },
  { name: 'National Service Scheme (NSS)', domain: 'Social Service & Outreach' },
  { name: 'Unnat Bharat Abhiyan (UBA)', domain: 'Rural Development & Civic Tech' },
  { name: 'Udaan Bharat', domain: 'Leadership & Youth Forum' },
  { name: "Institution's Innovation Council (IIC)", domain: 'Innovation & Prototyping' },
  { name: 'Prahari Club', domain: 'Vigilance & Student Welfare' },
];

interface TrackedApplication {
  id: string;
  clubId: string;
  firstName: string;
  lastName: string;
  branch: string;
  session: string;
  registrationNo: string;
  post: string;
  status: 'approved' | 'pending' | 'rejected';
  timestamp: string;
}

export default function Recruitments() {
  const [activeTab, setActiveTab] = useState<'apply' | 'track'>('apply');

  // Application form state
  const [selectedClub, setSelectedClub] = useState(CLUB_DRIVES[0].name);
  const [selectedPost, setSelectedPost] = useState(POSTS[0]);
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [registrationNo, setRegistrationNo] = useState('');
  const [mobileNo, setMobileNo] = useState('');
  const [branch, setBranch] = useState(BRANCHES[0]);
  const [session, setSession] = useState(SESSIONS[0]);
  const [submitting, setSubmitting] = useState(false);

  // Status tracking state
  const [trackRegNo, setTrackRegNo] = useState('');
  const [tracking, setTracking] = useState(false);
  const [hasSearched, setHasSearched] = useState(false);
  const [applications, setApplications] = useState<TrackedApplication[]>([]);

  const handleSubmitApplication = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedReg = registrationNo.trim();
    const trimmedFirst = firstName.trim();
    const trimmedLast = lastName.trim();
    const trimmedMobile = mobileNo.trim();

    if (!trimmedFirst || !trimmedLast || !trimmedReg || !trimmedMobile) {
      toast.error('Please fill in all required fields.');
      return;
    }

    setSubmitting(true);
    try {
      const { data: existingMember, error: memberErr } = await supabase
        .from('club_students')
        .select('id')
        .eq('club_id', selectedClub)
        .eq('registration_no', trimmedReg)
        .limit(1);

      if (memberErr) {
        handleSupabaseError(memberErr, OperationType.LIST, 'club_students');
        toast.error('Unable to verify club membership right now.');
        return;
      }

      if (existingMember && existingMember.length > 0) {
        toast.error(`You are already an approved member of ${selectedClub}.`);
        return;
      }

      const { data: existingReq, error: reqErr } = await supabase
        .from('club_requests')
        .select('id')
        .eq('club_id', selectedClub)
        .eq('registration_no', trimmedReg)
        .limit(1);

      if (reqErr) {
        handleSupabaseError(reqErr, OperationType.LIST, 'club_requests');
        toast.error('Unable to verify existing applications right now.');
        return;
      }

      if (existingReq && existingReq.length > 0) {
        toast.error(`You have already applied to ${selectedClub}. Check status in the Track tab.`);
        return;
      }

      const { error: insertErr } = await supabase.from('club_requests').insert({
        club_id: selectedClub,
        first_name: trimmedFirst,
        last_name: trimmedLast,
        branch,
        session,
        registration_no: trimmedReg,
        mobile_no: trimmedMobile,
        post: selectedPost,
        status: 'pending',
      });

      if (insertErr) {
        handleSupabaseError(insertErr, OperationType.CREATE, 'club_requests');
        toast.error('Failed to submit application. Please try again.');
        return;
      }

      localStorage.setItem(
        `studentAuth_${selectedClub}`,
        JSON.stringify({ branch, registrationNo: trimmedReg, mobileNo: trimmedMobile })
      );

      toast.success(`Application submitted to ${selectedClub} for ${selectedPost}!`);
      setTrackRegNo(trimmedReg);
      setFirstName('');
      setLastName('');
      setMobileNo('');
    } catch (err) {
      handleSupabaseError(err, OperationType.CREATE, 'club_requests');
      toast.error('Something went wrong while submitting your application.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleTrackStatus = async (e: React.FormEvent) => {
    e.preventDefault();
    const queryReg = trackRegNo.trim();
    if (!queryReg) {
      toast.error('Please enter your registration number.');
      return;
    }

    setTracking(true);
    setHasSearched(true);
    try {
      const [studentsRes, requestsRes] = await Promise.all([
        supabase
          .from('club_students')
          .select('*')
          .eq('registration_no', queryReg)
          .order('approved_at', { ascending: false }),
        supabase
          .from('club_requests')
          .select('*')
          .eq('registration_no', queryReg)
          .order('created_at', { ascending: false }),
      ]);

      if (studentsRes.error) {
        handleSupabaseError(studentsRes.error, OperationType.LIST, 'club_students');
      }
      if (requestsRes.error) {
        handleSupabaseError(requestsRes.error, OperationType.LIST, 'club_requests');
      }

      const mergedByClub = new Map<string, TrackedApplication>();

      if (studentsRes.data) {
        for (const row of studentsRes.data) {
          const mapped = mapClubStudentRow(row);
          mergedByClub.set(mapped.clubId, {
            id: mapped.id,
            clubId: mapped.clubId,
            firstName: mapped.firstName,
            lastName: mapped.lastName,
            branch: mapped.branch,
            session: mapped.session,
            registrationNo: mapped.registrationNo,
            post: mapped.post,
            status: 'approved',
            timestamp: mapped.approvedAt,
          });
        }
      }

      if (requestsRes.data) {
        for (const row of requestsRes.data) {
          const mapped = mapClubRequestRow(row);
          if (!mergedByClub.has(mapped.clubId)) {
            const normalizedStatus: 'approved' | 'pending' | 'rejected' =
              mapped.status === 'approved'
                ? 'approved'
                : mapped.status === 'rejected'
                ? 'rejected'
                : 'pending';
            mergedByClub.set(mapped.clubId, {
              id: mapped.id,
              clubId: mapped.clubId,
              firstName: mapped.firstName,
              lastName: mapped.lastName,
              branch: mapped.branch,
              session: mapped.session,
              registrationNo: mapped.registrationNo,
              post: mapped.post,
              status: normalizedStatus,
              timestamp: mapped.createdAt,
            });
          }
        }
      }

      setApplications(Array.from(mergedByClub.values()));
    } catch (err) {
      handleSupabaseError(err, OperationType.LIST, 'club_requests');
      toast.error('Failed to look up application status.');
    } finally {
      setTracking(false);
    }
  };

  return (
    <div className="relative min-h-screen flex flex-col text-slate-100">
      <DoomBlueprintBackdrop />

      <div className="relative z-10 max-w-7xl mx-auto w-full px-4 sm:px-6 lg:px-8 py-10 md:py-14 space-y-10 flex-1">
        {/* Hero Header */}
        <motion.div
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          className="rounded-3xl bg-[#071720]/85 backdrop-blur-sm border border-emerald-400/20 p-8 sm:p-12"
        >
          <div className="max-w-3xl space-y-3">
            <p className="font-mono text-xs tracking-[0.3em] uppercase text-emerald-300/85">
              Active Club Hiring Drives · GEC Palamu
            </p>
            <h1 className="font-display text-3xl sm:text-5xl font-bold text-amber-50 tracking-tight [text-wrap:balance]">
              Campus Recruitments
            </h1>
            <p className="text-slate-300/85 text-sm sm:text-base leading-relaxed">
              Apply for open roles across technical, cultural, and student-led clubs, and track your real-time application status in one place.
            </p>
          </div>

          <div className="grid grid-cols-3 gap-4 mt-8 pt-6 border-t border-emerald-400/15 max-w-2xl">
            <div>
              <p className="font-mono tabular-nums text-2xl sm:text-3xl font-bold text-amber-100">
                {CLUB_DRIVES.length}
              </p>
              <p className="font-mono text-[11px] uppercase tracking-wider text-slate-400">
                Active Clubs
              </p>
            </div>
            <div>
              <p className="font-mono tabular-nums text-2xl sm:text-3xl font-bold text-emerald-300">
                {POSTS.length}
              </p>
              <p className="font-mono text-[11px] uppercase tracking-wider text-slate-400">
                Open Roles
              </p>
            </div>
            <div>
              <p className="font-mono text-2xl sm:text-3xl font-bold text-amber-200">Live</p>
              <p className="font-mono text-[11px] uppercase tracking-wider text-slate-400">
                Status Sync
              </p>
            </div>
          </div>
        </motion.div>

        {/* Mode Switch Tabs */}
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="inline-flex bg-[#071720]/90 p-1.5 rounded-xl border border-emerald-400/20">
            <button
              type="button"
              onClick={() => setActiveTab('apply')}
              className={`px-5 py-2.5 rounded-lg font-mono text-xs uppercase tracking-[0.14em] flex items-center gap-2 transition-colors whitespace-nowrap ${
                activeTab === 'apply'
                  ? 'bg-emerald-400 text-[#041016] font-bold'
                  : 'text-slate-300 hover:text-amber-100'
              }`}
            >
              <Send className="w-3.5 h-3.5" />
              Open Drives & Apply
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('track')}
              className={`px-5 py-2.5 rounded-lg font-mono text-xs uppercase tracking-[0.14em] flex items-center gap-2 transition-colors whitespace-nowrap ${
                activeTab === 'track'
                  ? 'bg-emerald-400 text-[#041016] font-bold'
                  : 'text-slate-300 hover:text-amber-100'
              }`}
            >
              <FileCheck2 className="w-3.5 h-3.5" />
              Track Application Status
            </button>
          </div>

          <Link
            to="/clubs"
            className="font-mono text-xs uppercase tracking-[0.16em] text-amber-200 hover:text-emerald-300 flex items-center gap-1.5 transition-colors"
          >
            Explore Club Directory <ArrowRight className="w-4 h-4" />
          </Link>
        </div>

        {activeTab === 'apply' ? (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
            {/* Left Column: Active Club Drives & Roles */}
            <div className="lg:col-span-7 space-y-6">
              <div className="bg-[#071720]/85 backdrop-blur-sm rounded-2xl border border-emerald-400/15 p-6 sm:p-8 space-y-5">
                <div className="flex items-center justify-between">
                  <div>
                    <h2 className="font-display text-xl font-bold text-amber-50">
                      01. Choose a Club Drive
                    </h2>
                    <p className="text-sm text-slate-400 mt-0.5">
                      Select any active campus club to apply directly to its admin portal.
                    </p>
                  </div>
                  <Building2 className="w-5 h-5 text-emerald-400/70" />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {CLUB_DRIVES.map((club) => {
                    const isSelected = selectedClub === club.name;
                    return (
                      <button
                        key={club.name}
                        type="button"
                        onClick={() => setSelectedClub(club.name)}
                        className={`text-left p-4 rounded-xl border transition-all ${
                          isSelected
                            ? 'border-emerald-400 bg-emerald-400/15 ring-1 ring-emerald-400/40'
                            : 'border-emerald-400/15 bg-[#040f17]/80 hover:border-amber-300/35'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <h3 className="font-bold text-slate-100 text-sm leading-snug">
                            {club.name}
                          </h3>
                          <span className="font-mono text-[10px] uppercase tracking-widest text-emerald-300 shrink-0">
                            Open
                          </span>
                        </div>
                        <p className="text-xs text-slate-400 mt-1.5">{club.domain}</p>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="bg-[#071720]/85 backdrop-blur-sm rounded-2xl border border-emerald-400/15 p-6 sm:p-8 space-y-4">
                <div className="flex items-center justify-between">
                  <div>
                    <h2 className="font-display text-xl font-bold text-amber-50">
                      02. Available Roles
                    </h2>
                    <p className="text-sm text-slate-400 mt-0.5">
                      Pick the position that best matches your skills.
                    </p>
                  </div>
                  <Sparkles className="w-5 h-5 text-amber-300/80" />
                </div>

                <div className="flex flex-wrap gap-2.5">
                  {POSTS.map((role) => {
                    const active = selectedPost === role;
                    return (
                      <button
                        key={role}
                        type="button"
                        onClick={() => setSelectedPost(role)}
                        className={`px-4 py-2 rounded-lg text-xs font-mono font-semibold uppercase tracking-wider border transition-colors ${
                          active
                            ? 'bg-emerald-400 text-[#041016] border-emerald-400'
                            : 'bg-[#040f17] text-slate-300 border-emerald-400/20 hover:border-amber-300/40 hover:text-amber-100'
                        }`}
                      >
                        {role}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Right Column: Application Form */}
            <div className="lg:col-span-5">
              <div className="bg-[#071720]/90 backdrop-blur-sm rounded-2xl border border-emerald-400/20 p-6 sm:p-8 sticky top-24">
                <div className="mb-6">
                  <p className="font-mono text-[11px] uppercase tracking-[0.22em] text-emerald-300">
                    Recruitment Form
                  </p>
                  <h2 className="font-display text-2xl font-bold text-amber-50 mt-1">
                    Apply to {selectedClub}
                  </h2>
                  <p className="text-sm text-slate-400 mt-1">
                    Role: <span className="font-semibold text-amber-200">{selectedPost}</span>
                  </p>
                </div>

                <form onSubmit={handleSubmitApplication} className="space-y-4">
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block font-mono text-[11px] uppercase tracking-wider text-slate-400 mb-1.5">
                        First Name
                      </label>
                      <input
                        type="text"
                        required
                        value={firstName}
                        onChange={(e) => setFirstName(e.target.value)}
                        placeholder="First Name"
                        className="w-full px-3.5 py-2.5 bg-[#040f17] border border-emerald-400/20 rounded-xl text-sm text-slate-100 focus:border-emerald-400/60 focus:ring-2 focus:ring-emerald-400/20 outline-none"
                      />
                    </div>
                    <div>
                      <label className="block font-mono text-[11px] uppercase tracking-wider text-slate-400 mb-1.5">
                        Last Name
                      </label>
                      <input
                        type="text"
                        required
                        value={lastName}
                        onChange={(e) => setLastName(e.target.value)}
                        placeholder="Last Name"
                        className="w-full px-3.5 py-2.5 bg-[#040f17] border border-emerald-400/20 rounded-xl text-sm text-slate-100 focus:border-emerald-400/60 focus:ring-2 focus:ring-emerald-400/20 outline-none"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block font-mono text-[11px] uppercase tracking-wider text-slate-400 mb-1.5">
                      Registration Number
                    </label>
                    <input
                      type="text"
                      required
                      value={registrationNo}
                      onChange={(e) => setRegistrationNo(e.target.value)}
                      placeholder="e.g. 23105135001"
                      className="w-full px-3.5 py-2.5 bg-[#040f17] border border-emerald-400/20 rounded-xl text-sm text-slate-100 focus:border-emerald-400/60 focus:ring-2 focus:ring-emerald-400/20 outline-none"
                    />
                  </div>

                  <div>
                    <label className="block font-mono text-[11px] uppercase tracking-wider text-slate-400 mb-1.5">
                      Mobile Number
                    </label>
                    <input
                      type="tel"
                      required
                      value={mobileNo}
                      onChange={(e) => setMobileNo(e.target.value)}
                      placeholder="10-digit mobile number"
                      className="w-full px-3.5 py-2.5 bg-[#040f17] border border-emerald-400/20 rounded-xl text-sm text-slate-100 focus:border-emerald-400/60 focus:ring-2 focus:ring-emerald-400/20 outline-none"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block font-mono text-[11px] uppercase tracking-wider text-slate-400 mb-1.5">
                        Club
                      </label>
                      <select
                        value={selectedClub}
                        onChange={(e) => setSelectedClub(e.target.value)}
                        className="w-full px-3 py-2.5 bg-[#040f17] border border-emerald-400/20 rounded-xl text-sm text-slate-100 focus:border-emerald-400/60 outline-none"
                      >
                        {CLUB_DRIVES.map((c) => (
                          <option key={c.name} value={c.name} className="bg-[#05131b]">
                            {c.name}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block font-mono text-[11px] uppercase tracking-wider text-slate-400 mb-1.5">
                        Role
                      </label>
                      <select
                        value={selectedPost}
                        onChange={(e) => setSelectedPost(e.target.value)}
                        className="w-full px-3 py-2.5 bg-[#040f17] border border-emerald-400/20 rounded-xl text-sm text-slate-100 focus:border-emerald-400/60 outline-none"
                      >
                        {POSTS.map((p) => (
                          <option key={p} value={p} className="bg-[#05131b]">
                            {p}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block font-mono text-[11px] uppercase tracking-wider text-slate-400 mb-1.5">
                        Branch
                      </label>
                      <select
                        value={branch}
                        onChange={(e) => setBranch(e.target.value)}
                        className="w-full px-3 py-2.5 bg-[#040f17] border border-emerald-400/20 rounded-xl text-sm text-slate-100 focus:border-emerald-400/60 outline-none"
                      >
                        {BRANCHES.map((b) => (
                          <option key={b} value={b} className="bg-[#05131b]">
                            {b}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block font-mono text-[11px] uppercase tracking-wider text-slate-400 mb-1.5">
                        Session
                      </label>
                      <select
                        value={session}
                        onChange={(e) => setSession(e.target.value)}
                        className="w-full px-3 py-2.5 bg-[#040f17] border border-emerald-400/20 rounded-xl text-sm text-slate-100 focus:border-emerald-400/60 outline-none"
                      >
                        {SESSIONS.map((s) => (
                          <option key={s} value={s} className="bg-[#05131b]">
                            {s}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={submitting}
                    className="w-full py-3.5 mt-2 bg-emerald-400 hover:bg-emerald-300 text-[#041016] font-mono text-xs font-bold uppercase tracking-[0.18em] transition-colors disabled:opacity-50 flex items-center justify-center gap-2 clip-chamfer"
                  >
                    <Send className="w-4 h-4" />
                    {submitting ? 'Submitting Application...' : 'Submit Application'}
                  </button>
                </form>
              </div>
            </div>
          </div>
        ) : (
          /* Status Tracker View */
          <div className="bg-[#071720]/85 backdrop-blur-sm rounded-3xl border border-emerald-400/15 p-6 sm:p-10 space-y-8">
            <div className="max-w-2xl">
              <h2 className="font-display text-2xl font-bold text-amber-50">
                Track Application Status
              </h2>
              <p className="text-sm text-slate-400 mt-1">
                Enter your college registration number to check the live review status across every club you applied to.
              </p>

              <form onSubmit={handleTrackStatus} className="mt-5 flex flex-col sm:flex-row gap-3">
                <div className="relative flex-1">
                  <Search className="w-4 h-4 text-emerald-300/70 absolute left-4 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={trackRegNo}
                    onChange={(e) => setTrackRegNo(e.target.value)}
                    placeholder="Enter Registration No."
                    className="w-full pl-11 pr-4 py-3 bg-[#040f17] border border-emerald-400/20 rounded-xl text-sm text-slate-100 focus:border-emerald-400/60 focus:ring-2 focus:ring-emerald-400/20 outline-none"
                  />
                </div>
                <button
                  type="submit"
                  disabled={tracking}
                  className="px-6 py-3 bg-emerald-400 hover:bg-emerald-300 text-[#041016] font-mono text-xs font-bold uppercase tracking-[0.18em] transition-colors disabled:opacity-50 shrink-0 clip-chamfer"
                >
                  {tracking ? 'Checking...' : 'Check Status'}
                </button>
              </form>
            </div>

            {hasSearched && !tracking && applications.length === 0 && (
              <div className="text-center py-12 bg-[#040f17]/80 rounded-2xl border border-emerald-400/15 space-y-3">
                <div className="w-14 h-14 bg-emerald-400/10 border border-emerald-400/25 rounded-2xl flex items-center justify-center mx-auto text-emerald-300">
                  <Users className="w-7 h-7" />
                </div>
                <h3 className="font-display text-lg font-bold text-amber-50">
                  No Applications Found
                </h3>
                <p className="text-sm text-slate-400 max-w-md mx-auto">
                  We couldn&apos;t find any club recruitment records for registration number{' '}
                  <span className="font-mono font-semibold text-amber-200">{trackRegNo.trim()}</span>.
                </p>
                <button
                  type="button"
                  onClick={() => setActiveTab('apply')}
                  className="mt-2 px-5 py-2.5 bg-emerald-400 hover:bg-emerald-300 text-[#041016] font-mono text-xs font-bold uppercase tracking-[0.16em] transition-colors clip-chamfer"
                >
                  Apply to a Club Drive
                </button>
              </div>
            )}

            {applications.length > 0 && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {applications.map((app) => {
                  const statusConfig =
                    app.status === 'approved'
                      ? {
                          label: 'Approved',
                          icon: CheckCircle2,
                          textClass: 'text-emerald-300',
                        }
                      : app.status === 'rejected'
                      ? {
                          label: 'Not Selected',
                          icon: XCircle,
                          textClass: 'text-rose-300',
                        }
                      : {
                          label: 'Pending Review',
                          icon: Clock,
                          textClass: 'text-amber-300',
                        };
                  const StatusIcon = statusConfig.icon;

                  return (
                    <div
                      key={`${app.clubId}-${app.id}`}
                      className="p-6 rounded-2xl border border-emerald-400/15 bg-[#040f17]/80 hover:border-amber-300/35 transition-all flex flex-col justify-between gap-4"
                    >
                      <div className="space-y-2">
                        <div className="flex items-start justify-between gap-3">
                          <div>
                            <h3 className="font-display text-lg font-bold text-amber-50">
                              {app.clubId}
                            </h3>
                            <p className="text-sm font-semibold text-emerald-300">{app.post}</p>
                          </div>
                          <span
                            className={`inline-flex items-center gap-1.5 font-mono text-xs font-semibold uppercase tracking-wider shrink-0 ${statusConfig.textClass}`}
                          >
                            <StatusIcon className="w-4 h-4" />
                            {statusConfig.label}
                          </span>
                        </div>

                        <div className="text-xs text-slate-400 space-y-1 pt-2">
                          <p>
                            Applicant:{' '}
                            <span className="font-semibold text-slate-200">
                              {app.firstName} {app.lastName}
                            </span>
                          </p>
                          <p>
                            Branch & Session:{' '}
                            <span className="font-semibold text-slate-200">
                              {app.branch} ({app.session || 'N/A'})
                            </span>
                          </p>
                          <p className="font-mono tabular-nums text-[11px] text-slate-500">
                            Updated: {formatTimestamp(app.timestamp)}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center justify-between pt-3 border-t border-emerald-400/15">
                        <Link
                          to={`/clubs/${encodeURIComponent(app.clubId)}`}
                          className="font-mono text-[11px] uppercase tracking-wider text-slate-400 hover:text-amber-200"
                        >
                          View Club Profile
                        </Link>
                        <Link
                          to={`/club-student/${encodeURIComponent(app.clubId)}`}
                          className="font-mono text-[11px] uppercase tracking-wider text-emerald-300 hover:text-emerald-200 flex items-center gap-1"
                        >
                          Student Portal <ArrowRight className="w-3.5 h-3.5" />
                        </Link>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>

      <div className="relative z-10">
        <Footer />
      </div>
    </div>
  );
}
