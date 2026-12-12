import { Fragment, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Users, Sparkles, Briefcase, CalendarDays, Bell, Menu, X } from 'lucide-react';
import { User } from '../types';
import { motion, AnimatePresence } from 'framer-motion';

interface NavbarProps {
  user: User | null;
}

export default function Navbar({ user }: NavbarProps) {
  const location = useLocation();
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);

  const isDashboard =
    location.pathname.startsWith('/student-dashboard') ||
    location.pathname.startsWith('/faculty-dashboard');

  if (isDashboard) return null;

  const navLinks = [
    { to: '/clubs', label: 'Clubs', icon: Users },
    { to: '/events', label: 'Events', icon: Sparkles },
    { to: '/recruitments', label: 'Recruitments', icon: Briefcase },
    { to: '/calendar', label: 'Calendar', icon: CalendarDays },
    { to: '/notices', label: 'Notices', icon: Bell },
  ];

  const isLinkActive = (to: string) =>
    location.pathname === to || (to === '/clubs' && location.pathname.startsWith('/clubs/'));

  const primaryActionHref = user
    ? user.role === 'faculty'
      ? '/faculty-dashboard'
      : '/student-dashboard'
    : '/auth?role=student';

  const primaryActionLabel = user ? 'Dashboard' : 'Sign In';

  return (
    <nav className="sticky top-0 z-50 bg-[#051016]/95 backdrop-blur-md text-slate-100">
      <div className="max-w-7xl mx-auto px-4 md:px-8 h-16 md:h-[72px] flex items-center justify-between gap-4 md:gap-8">
        {/* Zone 1: Single-line Brand Wordmark */}
        <Link
          to="/"
          className="font-display text-lg md:text-xl font-bold tracking-[0.14em] text-amber-100 hover:text-emerald-300 transition-colors whitespace-nowrap shrink-0"
        >
          ClubOS
        </Link>

        {/* Zone 2: 5 Single-line Nav Links with Subtle Slashes */}
        <div className="hidden lg:flex items-center justify-center gap-4">
          {navLinks.map((link, idx) => {
            const active = isLinkActive(link.to);
            return (
              <Fragment key={link.to}>
                {idx > 0 && (
                  <span
                    aria-hidden="true"
                    className="text-emerald-500/35 font-mono text-xs select-none"
                  >
                    /
                  </span>
                )}
                <Link
                  to={link.to}
                  className={`relative px-2.5 py-1.5 font-mono text-xs uppercase tracking-[0.18em] transition-colors whitespace-nowrap shrink-0 ${
                    active
                      ? 'text-emerald-300 bg-emerald-400/10'
                      : 'text-slate-300 hover:text-amber-100'
                  }`}
                >
                  {link.label}
                  {active && (
                    <span className="absolute inset-x-2 -bottom-[1px] h-[2px] bg-gradient-to-r from-emerald-400 via-amber-300 to-emerald-400" />
                  )}
                </Link>
              </Fragment>
            );
          })}
        </div>

        {/* Zone 3: Architectural Bordered Sign In + Boxed Menu Toggle */}
        <div className="flex items-center gap-2.5 shrink-0">
          <Link
            to={primaryActionHref}
            className="inline-flex items-center justify-center px-4 sm:px-5 h-10 font-mono text-[11px] font-semibold uppercase tracking-[0.2em] text-slate-100 border border-emerald-400/35 bg-[#071822]/90 hover:bg-emerald-400/15 hover:border-emerald-300 transition-colors whitespace-nowrap shrink-0"
          >
            {primaryActionLabel}
          </Link>

          <button
            type="button"
            onClick={() => setIsMobileMenuOpen(!isMobileMenuOpen)}
            aria-label="Toggle navigation menu"
            className="lg:hidden w-10 h-10 inline-flex items-center justify-center text-slate-100 border border-emerald-400/35 bg-[#071822]/90 hover:bg-emerald-400/15 hover:border-emerald-300 transition-colors shrink-0"
          >
            {isMobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {/* Stepped Architectural Blueprint Bottom Line */}
      <div aria-hidden="true" className="w-full h-3 overflow-hidden pointer-events-none -mb-2.5">
        <svg
          viewBox="0 0 1200 14"
          preserveAspectRatio="none"
          className="w-full h-full"
          fill="none"
        >
          <path
            d="M0 1 L65 1 L88 11 L380 11 L404 2 L796 2 L820 11 L1112 11 L1135 1 L1200 1"
            stroke="#34d399"
            strokeOpacity="0.32"
            strokeWidth="1.2"
          />
        </svg>
      </div>

      {/* Mobile Nav Overlay */}
      <AnimatePresence>
        {isMobileMenuOpen && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            className="lg:hidden bg-[#06141c] border-t border-emerald-400/20 overflow-hidden mt-2"
          >
            <div className="p-4 space-y-1.5">
              {navLinks.map((link) => {
                const active = isLinkActive(link.to);
                return (
                  <Link
                    key={link.to}
                    to={link.to}
                    onClick={() => setIsMobileMenuOpen(false)}
                    className={`flex items-center gap-3 px-4 py-3 font-mono text-xs uppercase tracking-[0.16em] transition-colors ${
                      active
                        ? 'bg-emerald-400/15 text-emerald-300 border border-emerald-400/25'
                        : 'text-slate-300 hover:bg-white/5 hover:text-amber-100'
                    }`}
                  >
                    <link.icon className="w-4 h-4 shrink-0" />
                    <span>{link.label}</span>
                  </Link>
                );
              })}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </nav>
  );
}
