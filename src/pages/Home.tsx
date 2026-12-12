import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { ShieldCheck, ArrowRight, Users, ClipboardList, BookOpen, Megaphone } from 'lucide-react';
import { motion } from 'framer-motion';
import {
  supabase,
  handleSupabaseError,
  OperationType,
  mapAnnouncementRow,
  PublicAnnouncementRow,
} from '../lib/supabase';
import Footer from '../components/Footer';
import AnnouncementModal from '../components/AnnouncementModal';
import DoomBlueprintBackdrop from '../components/DoomBlueprintBackdrop';
import clubosEmblem from '../assets/images/clubos_hero_emblem_1797061433293.jpg';

export default function Home() {
  const [announcements, setAnnouncements] = useState<PublicAnnouncementRow[]>([]);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [emblemFailed, setEmblemFailed] = useState(false);

  useEffect(() => {
    let active = true;

    const fetchAnnouncements = async () => {
      const { data, error } = await supabase
        .from('public_announcements')
        .select('*')
        .order('created_at', { ascending: false });

      if (error) {
        handleSupabaseError(error, OperationType.LIST, 'public_announcements');
        return;
      }
      if (active && data) {
        setAnnouncements(data.map(mapAnnouncementRow));
      }
    };

    void fetchAnnouncements();

    const channel = supabase
      .channel('home-public-announcements')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'public_announcements' },
        () => {
          void fetchAnnouncements();
        }
      )
      .subscribe();

    return () => {
      active = false;
      void supabase.removeChannel(channel);
    };
  }, []);

  const features = [
    {
      icon: ShieldCheck,
      title: 'Secure Profiles',
      desc: 'Centralized data storage with role-based access control for all club and academic records.',
      accent: 'text-teal-300',
      well: 'bg-teal-400/10 border-teal-400/20',
    },
    {
      icon: ClipboardList,
      title: 'Fast Verification',
      desc: 'One-click approval workflow for club leads and faculty to manage member requests.',
      accent: 'text-amber-300',
      well: 'bg-amber-400/10 border-amber-400/20',
    },
    {
      icon: BookOpen,
      title: 'Digital Learning',
      desc: 'Access workshops, event materials, syllabi, and campus resources from any device.',
      accent: 'text-cyan-300',
      well: 'bg-cyan-400/10 border-cyan-400/20',
    },
    {
      icon: Users,
      title: 'Real-time Sync',
      desc: 'Instant announcements and centralized schedule updates for events and exams.',
      accent: 'text-emerald-300',
      well: 'bg-emerald-400/10 border-emerald-400/20',
    },
  ];

  return (
    <div className="relative text-slate-100 min-h-screen flex flex-col overflow-x-clip">
      <DoomBlueprintBackdrop />
      {/* Live Announcement Ticker Bar */}
      {announcements.length > 0 && (
        <div className="bg-[#061822] border-b border-teal-400/20 px-4 py-2 flex items-center gap-4 w-full relative z-20">
          <button
            type="button"
            onClick={() => setIsModalOpen(true)}
            aria-label="Open campus announcements"
            className="shrink-0 p-2 bg-teal-400/15 border border-teal-400/35 text-teal-200 rounded-lg hover:bg-teal-400/25 transition-colors z-20 relative"
          >
            <Megaphone className="w-4 h-4" />
          </button>
          <div className="flex-1 overflow-hidden relative">
            <div className="absolute left-0 top-0 bottom-0 w-8 md:w-16 bg-gradient-to-r from-[#061822] to-transparent z-10 pointer-events-none" />
            <div className="absolute right-0 top-0 bottom-0 w-8 md:w-16 bg-gradient-to-l from-[#061822] to-transparent z-10 pointer-events-none" />
            <div className="whitespace-nowrap animate-marquee flex w-max hover:[animation-play-state:paused] py-0.5 items-center">
              {[0, 1].map((dupIdx) => (
                <div
                  key={dupIdx}
                  className="flex gap-10 pr-10 items-center"
                  aria-hidden={dupIdx === 1}
                >
                  {announcements.map((ann) => (
                    <button
                      key={`${ann.id}-${dupIdx}`}
                      type="button"
                      onClick={() => setIsModalOpen(true)}
                      className="flex items-center gap-3 text-sm font-medium text-slate-200 hover:text-amber-200 transition-colors"
                    >
                      <span className="font-mono text-[11px] font-semibold tracking-widest text-amber-300">
                        NEW
                      </span>
                      <span className="text-teal-500/50" aria-hidden="true">
                        ·
                      </span>
                      <span>{ann.content}</span>
                    </button>
                  ))}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
      <AnnouncementModal isOpen={isModalOpen} setIsOpen={setIsModalOpen} />

      {/* Hero Section — ClubOS Obsidian-Teal & Champagne-Gold Aesthetic */}
      <section className="relative z-10 overflow-hidden min-h-[calc(100vh-72px)] flex flex-col items-center justify-center px-4 sm:px-8 py-14 md:py-20 bg-[radial-gradient(ellipse_at_top,#0a2430_0%,#05131b_46%,#040d13_100%)]">
        {/* Ambient Emerald-Teal & Warm Gold Atmospheric Glow */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0"
          style={{
            backgroundImage:
              'radial-gradient(circle at 50% 42%, rgba(20, 184, 166, 0.14) 0%, rgba(232, 198, 125, 0.06) 28%, transparent 62%)',
          }}
        />

        {/* Blueprint Technical Gears, Constellation Network & Schematic Silhouettes */}
        <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden select-none">
          {/* Top-left slow rotating blueprint gear */}
          <svg
            viewBox="0 0 220 220"
            className="absolute -top-12 -left-12 w-56 h-56 md:w-72 md:h-72 text-teal-300/12 animate-spin-slow"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.2"
          >
            <circle cx="110" cy="110" r="56" />
            <circle cx="110" cy="110" r="82" strokeDasharray="8 10" />
            <path d="M110 14v16M110 190v16M14 110h16M190 110h16M42 42l12 12M166 166l12 12M178 42l-12 12M54 166l-12 12" />
            <circle cx="110" cy="110" r="95" strokeDasharray="16 14" strokeWidth="1.5" />
          </svg>

          {/* Bottom-right large blueprint gear */}
          <svg
            viewBox="0 0 280 280"
            className="absolute -bottom-16 -right-14 w-72 h-72 md:w-[26rem] md:h-[26rem] text-teal-300/12 animate-spin-slow-reverse"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.2"
          >
            <circle cx="140" cy="140" r="70" />
            <circle cx="140" cy="140" r="102" strokeDasharray="10 12" />
            <circle cx="140" cy="140" r="126" strokeDasharray="20 14" strokeWidth="1.8" />
            <path d="M140 8v20M140 252v20M8 140h20M252 140h20M47 47l14 14M219 219l14 14M233 47l-14 14M61 219l-14 14" />
          </svg>

          {/* Constellation Star-Node Mesh Layer */}
          <svg
            viewBox="0 0 1440 800"
            preserveAspectRatio="xMidYMid slice"
            className="w-full h-full opacity-55"
            fill="none"
          >
            {/* Left constellation cluster */}
            <g stroke="#2dd4bf" strokeOpacity="0.18" strokeWidth="1">
              <line x1="120" y1="540" x2="225" y2="570" />
              <line x1="225" y1="570" x2="310" y2="520" />
              <line x1="310" y1="520" x2="370" y2="610" />
              <line x1="225" y1="570" x2="265" y2="670" />
              <line x1="120" y1="540" x2="185" y2="650" />
              <line x1="185" y1="650" x2="265" y2="670" />
              <line x1="310" y1="190" x2="405" y2="270" />
              <line x1="405" y1="270" x2="355" y2="380" />
              <line x1="485" y1="105" x2="565" y2="140" />
            </g>
            {/* Right constellation cluster */}
            <g stroke="#2dd4bf" strokeOpacity="0.18" strokeWidth="1">
              <line x1="930" y1="145" x2="1015" y2="110" />
              <line x1="1015" y1="110" x2="985" y2="225" />
              <line x1="930" y1="145" x2="985" y2="225" />
              <line x1="1120" y1="560" x2="1020" y2="640" />
              <line x1="1020" y1="640" x2="945" y2="590" />
              <line x1="1245" y1="210" x2="1320" y2="170" />
              <line x1="1320" y1="170" x2="1365" y2="260" />
            </g>
            {/* Star & Emerald Constellation Nodes */}
            <g fill="#5eead4" fillOpacity="0.5">
              <circle cx="120" cy="540" r="2.5" />
              <circle cx="225" cy="570" r="3" />
              <circle cx="310" cy="520" r="2.5" />
              <circle cx="370" cy="610" r="2" />
              <circle cx="265" cy="670" r="3.5" fill="#e8c67d" fillOpacity="0.6" />
              <circle cx="185" cy="650" r="2" />
              <circle cx="310" cy="190" r="2" />
              <circle cx="405" cy="270" r="2.5" fill="#e8c67d" fillOpacity="0.55" />
              <circle cx="355" cy="380" r="2" />
              <circle cx="930" cy="145" r="2.5" />
              <circle cx="1015" cy="110" r="2" />
              <circle cx="985" cy="225" r="2.5" fill="#e8c67d" fillOpacity="0.5" />
              <circle cx="1120" cy="560" r="2" />
              <circle cx="1020" cy="640" r="3" />
              <circle cx="945" cy="590" r="2" />
              <circle cx="1320" cy="170" r="2.5" />
              <circle cx="1365" cy="260" r="2" />
            </g>

            {/* Bottom-left subtle technical architectural compass & orbit accents */}
            <g stroke="#2dd4bf" strokeOpacity="0.22" strokeWidth="1.25">
              <circle cx="120" cy="705" r="34" />
              <circle cx="120" cy="705" r="18" strokeDasharray="4 4" />
              <path d="M120 658v94M73 705h94" strokeOpacity="0.16" />
              <path d="M210 695l22-14 22 14-22 14z" />
              <line x1="232" y1="681" x2="232" y2="664" />
              <circle cx="232" cy="661" r="3" />
            </g>

            {/* Bottom-right subtle dual interlocked blueprint gears */}
            <g stroke="#e8c67d" strokeOpacity="0.2" strokeWidth="1.2">
              <circle cx="1185" cy="705" r="26" strokeDasharray="6 5" />
              <circle cx="1185" cy="705" r="10" />
              <circle cx="1230" cy="672" r="16" strokeDasharray="4 4" />
              <circle cx="1230" cy="672" r="6" />
            </g>
          </svg>
        </div>

        {/* Centerpiece ClubOS Emblem + Controls */}
        <motion.div
          initial={{ opacity: 0, y: 18 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.7, ease: [0.16, 1, 0.3, 1] }}
          className="relative z-10 w-full max-w-4xl mx-auto flex flex-col items-center text-center"
        >
          <h1 className="sr-only">
            ClubOS — Campus Club Ecosystem, Government Engineering College Palamu
          </h1>

          {/* Hero Ornate ClubOS Emblem */}
          {!emblemFailed ? (
            <div className="relative w-full max-w-[780px] aspect-[16/9] flex items-center justify-center">
              <img
                src={clubosEmblem}
                alt="ClubOS — Campus Club Ecosystem, GEC Palamu"
                referrerPolicy="no-referrer"
                onError={() => setEmblemFailed(true)}
                className="w-full h-full object-contain mix-blend-lighten select-none [mask-image:radial-gradient(ellipse_78%_76%_at_center,black_60%,transparent_100%)]"
              />
            </div>
          ) : (
            <div className="py-12 px-6 space-y-4">
              <p className="font-display text-6xl sm:text-8xl font-extrabold tracking-wider bg-gradient-to-b from-amber-100 via-amber-300 to-teal-300 bg-clip-text text-transparent">
                ClubOS
              </p>
              <p className="font-display text-sm sm:text-base tracking-[0.35em] text-amber-200/90 uppercase">
                Campus Club Ecosystem · GEC Palamu
              </p>
            </div>
          )}

          {/* Subtle Tracked Tagline */}
          <p className="mt-3 font-mono text-[11px] sm:text-xs tracking-[0.34em] uppercase text-slate-400">
            Clubs <span className="text-emerald-400/70 mx-1.5">·</span> Events{' '}
            <span className="text-emerald-400/70 mx-1.5">·</span> Innovation
          </p>

          {/* Hero Primary & Secondary Actions — Side-by-Side Reference Arrangement */}
          <div className="mt-8 sm:mt-10 flex flex-row items-center justify-center gap-4 sm:gap-8">
            <Link
              to="/auth?role=student"
              className="group inline-flex items-center justify-center gap-3 px-6 sm:px-9 py-3.5 sm:py-4 bg-emerald-400 hover:bg-emerald-300 text-[#041016] font-mono text-[11px] sm:text-xs font-bold uppercase tracking-[0.22em] transition-all duration-200 active:scale-95 clip-chamfer shadow-[0_0_28px_rgba(52,211,153,0.28)] whitespace-nowrap shrink-0"
            >
              <span>Members</span>
              <ArrowRight className="w-4 h-4 transition-transform duration-200 group-hover:translate-x-1" />
            </Link>

            <Link
              to="/auth?role=faculty"
              className="group inline-flex items-center justify-center gap-2 py-3.5 font-mono text-[11px] sm:text-xs font-semibold uppercase tracking-[0.2em] text-slate-200 hover:text-emerald-300 transition-colors whitespace-nowrap shrink-0"
            >
              <span className="text-emerald-400/70" aria-hidden="true">
                [
              </span>
              <span>Faculty Portal</span>
              <ArrowRight className="w-3.5 h-3.5 text-emerald-400 transition-transform duration-200 group-hover:translate-x-1" />
              <span className="text-emerald-400/70" aria-hidden="true">
                ]
              </span>
            </Link>
          </div>
        </motion.div>

        {/* Bottom Hairline Divider */}
        <div
          aria-hidden="true"
          className="absolute bottom-0 inset-x-0 h-px bg-gradient-to-r from-transparent via-teal-400/25 to-transparent"
        />
      </section>

      {/* Portal Features Section (Existing section preserved, unified with obsidian-teal theme) */}
      <section className="relative z-10 max-w-7xl mx-auto w-full px-4 sm:px-8 py-16 md:py-24">
        <div className="text-center mb-12 md:mb-16 space-y-3">
          <p className="font-mono text-xs tracking-[0.28em] uppercase text-teal-300/80">
            Unified Campus Platform
          </p>
          <h2 className="font-display text-2xl sm:text-4xl md:text-5xl font-bold text-amber-50 tracking-tight [text-wrap:balance]">
            Smart Academic Ecosystem
          </h2>
          <p className="text-sm md:text-base text-slate-400 max-w-2xl mx-auto leading-relaxed">
            A unified platform designed for efficiency, transparency, and the pursuit of academic excellence in higher technical education.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5 md:gap-6">
          {features.map((feature, idx) => (
            <motion.div
              key={feature.title}
              initial={{ opacity: 0, y: 14 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.2 }}
              transition={{ duration: 0.4, delay: idx * 0.06 }}
              className="p-7 bg-[#071620]/90 border border-teal-400/15 hover:border-amber-300/35 rounded-2xl transition-colors h-full flex flex-col items-start text-left space-y-4"
            >
              <div
                className={`w-12 h-12 rounded-xl border flex items-center justify-center ${feature.well}`}
              >
                <feature.icon className={`w-6 h-6 ${feature.accent}`} />
              </div>
              <h3 className="text-lg font-bold text-slate-100 leading-snug">
                {feature.title}
              </h3>
              <p className="text-sm text-slate-400 leading-relaxed">{feature.desc}</p>
            </motion.div>
          ))}
        </div>
      </section>

      {/* Quick Stats / Institutional Impact Section (Existing section preserved, unified theme) */}
      <section className="relative z-10 max-w-7xl mx-auto w-full px-4 sm:px-8 pb-20 md:pb-24">
        <div className="relative overflow-hidden rounded-3xl bg-[#071722]/90 backdrop-blur-md border border-teal-400/15 p-8 sm:p-12 md:p-16 text-center space-y-12">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0"
            style={{
              backgroundImage:
                'radial-gradient(circle at 85% 15%, rgba(232, 198, 125, 0.1) 0%, transparent 45%), radial-gradient(circle at 15% 85%, rgba(20, 184, 166, 0.12) 0%, transparent 45%)',
            }}
          />

          <div className="relative z-10 space-y-3">
            <p className="font-mono text-xs tracking-[0.28em] uppercase text-amber-300/90">
              Institutional Impact
            </p>
            <h3 className="font-display text-2xl sm:text-4xl md:text-5xl font-bold text-slate-50 tracking-tight [text-wrap:balance]">
              Standardizing Academic Workflows
            </h3>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-8 max-w-4xl mx-auto relative z-10 pt-2 border-t border-teal-400/15">
            <div className="space-y-1.5 pt-6">
              <span className="font-mono tabular-nums text-4xl md:text-6xl font-bold block bg-gradient-to-b from-amber-100 via-amber-200 to-teal-300 bg-clip-text text-transparent">
                10k+
              </span>
              <span className="text-slate-400 font-mono text-xs uppercase tracking-[0.2em]">
                Registered Students
              </span>
            </div>
            <div className="space-y-1.5 pt-6">
              <span className="font-mono tabular-nums text-4xl md:text-6xl font-bold block bg-gradient-to-b from-amber-100 via-teal-200 to-teal-400 bg-clip-text text-transparent">
                250+
              </span>
              <span className="text-slate-400 font-mono text-xs uppercase tracking-[0.2em]">
                Expert Faculty
              </span>
            </div>
            <div className="space-y-1.5 pt-6">
              <span className="font-mono tabular-nums text-4xl md:text-6xl font-bold block bg-gradient-to-b from-amber-100 via-emerald-200 to-emerald-400 bg-clip-text text-transparent">
                4
              </span>
              <span className="text-slate-400 font-mono text-xs uppercase tracking-[0.2em]">
                Core Branches
              </span>
            </div>
          </div>
        </div>
      </section>

      <div className="relative z-10">
        <Footer />
      </div>
    </div>
  );
}
