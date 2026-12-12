import React, { useState, useEffect } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { supabase, fetchOrSyncAppUser } from '../lib/supabase';
import { UserRole } from '../types';
import { Mail, Lock, User as UserIcon, LogIn, UserPlus, Globe, Building2 } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import DoomBlueprintBackdrop from '../components/DoomBlueprintBackdrop';
import { OFFICIAL_CLUBS } from '../constants';

export default function Auth() {
  const navigate = useNavigate();
  const location = useLocation();
  const queryParams = new URLSearchParams(location.search);
  const initialRole = (queryParams.get('role') as UserRole) || 'student';

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [selectedClub, setSelectedClub] = useState<string>(
    () => localStorage.getItem('clubos_selected_club') || OFFICIAL_CLUBS[0]
  );
  const [role, setRole] = useState<UserRole>(initialRole);
  const [isSignUp, setIsSignUp] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [infoMessage, setInfoMessage] = useState('');

  useEffect(() => {
    if (initialRole) {
      setRole(initialRole);
    }
  }, [initialRole]);

  const handleAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError('');
    setInfoMessage('');

    try {
      if (!isSignUp) {
        // Login flow
        const { data, error: signInError } = await supabase.auth.signInWithPassword({
          email: email.trim(),
          password,
        });

        if (signInError || !data.user) {
          const msg = signInError?.message || 'Sign in failed.';
          if (msg.toLowerCase().includes('invalid login credentials')) {
            setError('Incorrect email or password');
          } else if (msg.toLowerCase().includes('email not confirmed')) {
            setError('Please confirm your email address before signing in.');
          } else {
            setError(msg);
          }
          return;
        }

        localStorage.setItem('clubos_selected_club', selectedClub);
        localStorage.setItem(`selectedClub_${data.user.id}`, selectedClub);
        const appUser = await fetchOrSyncAppUser(data.user, role);
        navigate(appUser.role === 'faculty' ? '/faculty-dashboard' : '/student-dashboard');
      } else {
        // Signup flow
        const fullName = `${firstName.trim()} ${lastName.trim()}`.trim();
        localStorage.setItem('clubos_selected_club', selectedClub);
        const { data, error: signUpError } = await supabase.auth.signUp({
          email: email.trim(),
          password,
          options: {
            data: {
              full_name: fullName,
              first_name: firstName.trim(),
              last_name: lastName.trim(),
              firstName: firstName.trim(),
              lastName: lastName.trim(),
              selected_club: selectedClub,
              role,
            },
          },
        });

        if (signUpError) {
          const msg = signUpError.message || 'Sign up failed.';
          if (msg.toLowerCase().includes('already registered')) {
            setError('This email is already registered. Please sign in instead.');
            setIsSignUp(false);
          } else {
            setError(msg);
          }
          return;
        }

        if (data.user && data.session) {
          const appUser = await fetchOrSyncAppUser(data.user, role);
          navigate(appUser.role === 'faculty' ? '/faculty-dashboard' : '/student-dashboard');
        } else {
          setInfoMessage('Account created! Please check your email to verify your account, then sign in.');
          setIsSignUp(false);
        }
      }
    } catch (err: any) {
      setError(err.message || 'Authentication failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleSignIn = async () => {
    setError('');
    setInfoMessage('');
    try {
      sessionStorage.setItem('pendingAuthRole', role);
      localStorage.setItem('clubos_selected_club', selectedClub);
      const { error: oauthError } = await supabase.auth.signInWithOAuth({
        provider: 'google',
        options: {
          redirectTo: `${window.location.origin}${window.location.pathname}`,
        },
      });
      if (oauthError) {
        setError(oauthError.message);
      }
    } catch (err: any) {
      setError(err.message || 'Google sign-in failed.');
    }
  };

  return (
    <div className="relative flex-1 min-h-[calc(100vh-72px)] flex items-center justify-center px-4 py-10 sm:py-16 text-slate-100 overflow-x-clip">
      <DoomBlueprintBackdrop />

      <motion.div
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
        className="relative z-10 w-full max-w-md bg-[#06141d]/90 backdrop-blur-md border border-emerald-400/25 p-6 sm:p-8 shadow-[0_24px_70px_rgba(0,0,0,0.65)]"
      >
        {/* Architectural Corner Accents */}
        <span aria-hidden="true" className="pointer-events-none absolute top-0 left-0 w-3.5 h-3.5 border-t-2 border-l-2 border-emerald-400/75" />
        <span aria-hidden="true" className="pointer-events-none absolute top-0 right-0 w-3.5 h-3.5 border-t-2 border-r-2 border-emerald-400/75" />
        <span aria-hidden="true" className="pointer-events-none absolute bottom-0 left-0 w-3.5 h-3.5 border-b-2 border-l-2 border-emerald-400/75" />
        <span aria-hidden="true" className="pointer-events-none absolute bottom-0 right-0 w-3.5 h-3.5 border-b-2 border-r-2 border-emerald-400/75" />

        <div className="text-center mb-8 space-y-2">
          <p className="font-mono text-[10px] sm:text-[11px] uppercase tracking-[0.3em] text-emerald-300/80">
            {role === 'student' ? 'Member Access' : 'Faculty Access'}
          </p>
          <h2 className="font-display text-2xl sm:text-3xl font-bold text-amber-50 tracking-wide">
            {role === 'student' ? 'Student Portal' : 'Faculty Portal'}
          </h2>
          <p className="text-sm text-slate-400 leading-relaxed">
            {isSignUp ? 'Create your account to get started' : 'Sign in to manage your profile'}
          </p>
        </div>

        <form onSubmit={handleAuth} className="space-y-4">
          <AnimatePresence mode="wait">
            {isSignUp && (
              <motion.div
                initial={{ opacity: 0, y: -10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                className="grid grid-cols-2 gap-3 sm:gap-4"
              >
                <div className="space-y-1.5">
                  <label className="block font-mono text-[10px] sm:text-[11px] font-semibold text-slate-300 uppercase tracking-[0.16em]">
                    First Name
                  </label>
                  <div className="relative">
                    <UserIcon className="absolute left-3 top-3.5 w-4 h-4 text-emerald-400/65" />
                    <input
                      type="text"
                      required
                      value={firstName}
                      onChange={(e) => setFirstName(e.target.value)}
                      placeholder="First name"
                      className="w-full pl-9 pr-3 py-2.5 bg-[#040e15]/90 border border-emerald-400/20 text-sm text-slate-100 placeholder:text-slate-500 focus:border-emerald-400/70 focus:ring-2 focus:ring-emerald-400/20 outline-none transition-all"
                    />
                  </div>
                </div>
                <div className="space-y-1.5">
                  <label className="block font-mono text-[10px] sm:text-[11px] font-semibold text-slate-300 uppercase tracking-[0.16em]">
                    Last Name
                  </label>
                  <div className="relative">
                    <UserIcon className="absolute left-3 top-3.5 w-4 h-4 text-emerald-400/65" />
                    <input
                      type="text"
                      required
                      value={lastName}
                      onChange={(e) => setLastName(e.target.value)}
                      placeholder="Last name"
                      className="w-full pl-9 pr-3 py-2.5 bg-[#040e15]/90 border border-emerald-400/20 text-sm text-slate-100 placeholder:text-slate-500 focus:border-emerald-400/70 focus:ring-2 focus:ring-emerald-400/20 outline-none transition-all"
                    />
                  </div>
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          <div className="space-y-1.5">
            <label className="block font-mono text-[10px] sm:text-[11px] font-semibold text-slate-300 uppercase tracking-[0.16em]">
              Email Address
            </label>
            <div className="relative">
              <Mail className="absolute left-3.5 top-3.5 w-4 h-4 text-emerald-400/65" />
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="e.g. name@university.edu"
                className="w-full pl-10 pr-4 py-2.5 bg-[#040e15]/90 border border-emerald-400/20 text-sm text-slate-100 placeholder:text-slate-500 focus:border-emerald-400/70 focus:ring-2 focus:ring-emerald-400/20 outline-none transition-all"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="block font-mono text-[10px] sm:text-[11px] font-semibold text-slate-300 uppercase tracking-[0.16em]">
              Select Club
            </label>
            <div className="relative">
              <Building2 className="absolute left-3.5 top-3.5 w-4 h-4 text-emerald-400/65 pointer-events-none" />
              <select
                required
                value={selectedClub}
                onChange={(e) => {
                  setSelectedClub(e.target.value);
                  localStorage.setItem('clubos_selected_club', e.target.value);
                }}
                className="w-full pl-10 pr-4 py-2.5 bg-[#040e15]/90 border border-emerald-400/20 text-sm text-slate-100 focus:border-emerald-400/70 focus:ring-2 focus:ring-emerald-400/20 outline-none transition-all cursor-pointer"
              >
                {OFFICIAL_CLUBS.map((club, index) => (
                  <option key={club} value={club} className="bg-[#06141d] text-slate-100">
                    {index + 1}. {club}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="block font-mono text-[10px] sm:text-[11px] font-semibold text-slate-300 uppercase tracking-[0.16em]">
              Password
            </label>
            <div className="relative">
              <Lock className="absolute left-3.5 top-3.5 w-4 h-4 text-emerald-400/65" />
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full pl-10 pr-4 py-2.5 bg-[#040e15]/90 border border-emerald-400/20 text-sm text-slate-100 placeholder:text-slate-500 focus:border-emerald-400/70 focus:ring-2 focus:ring-emerald-400/20 outline-none transition-all"
              />
            </div>
          </div>

          {error && (
            <p className="text-xs text-rose-300 bg-rose-500/10 border border-rose-400/30 px-3 py-2">
              {error}
            </p>
          )}
          {infoMessage && (
            <p className="text-xs text-emerald-300 bg-emerald-500/10 border border-emerald-400/30 px-3 py-2 font-medium">
              {infoMessage}
            </p>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full py-3.5 bg-emerald-400 hover:bg-emerald-300 text-[#041016] font-mono text-xs font-bold uppercase tracking-[0.22em] clip-chamfer shadow-[0_0_24px_rgba(52,211,153,0.24)] transition-all flex items-center justify-center gap-2.5 disabled:opacity-50 active:scale-[0.98]"
          >
            {loading ? (
              <div className="w-5 h-5 border-2 border-[#041016]/30 border-t-[#041016] rounded-full animate-spin" />
            ) : (
              <>
                {isSignUp ? <UserPlus className="w-4 h-4" /> : <LogIn className="w-4 h-4" />}
                <span>{isSignUp ? 'Create Account' : 'Sign In'}</span>
              </>
            )}
          </button>

          <div className="relative my-6">
            <div className="absolute inset-0 flex items-center">
              <div className="w-full border-t border-emerald-400/15" />
            </div>
            <div className="relative flex justify-center">
              <span className="bg-[#06141d] px-3 font-mono text-[10px] text-slate-400 font-semibold uppercase tracking-[0.26em]">
                Or
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={handleGoogleSignIn}
            className="w-full py-3 border border-emerald-400/35 bg-[#071822]/90 hover:bg-emerald-400/15 hover:border-emerald-300 text-slate-100 font-mono text-xs font-semibold uppercase tracking-[0.16em] transition-all flex items-center justify-center gap-3 active:scale-[0.98]"
          >
            <Globe className="w-4 h-4 text-emerald-300" />
            <span>Continue with Google</span>
          </button>
        </form>

        <div className="mt-7 text-center">
          <button
            type="button"
            onClick={() => {
              setIsSignUp(!isSignUp);
              setError('');
              setInfoMessage('');
            }}
            className="font-mono text-xs tracking-[0.12em] text-emerald-300 hover:text-amber-200 transition-colors"
          >
            {isSignUp ? 'Already have an account? Sign in' : "Don't have an account? Sign up"}
          </button>
        </div>
      </motion.div>
    </div>
  );
}
