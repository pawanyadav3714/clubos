import {
  Sparkles,
  Code,
  Music,
  Trophy,
  Cpu,
  Brush,
  Send,
  ArrowRight,
  BookOpen,
  Leaf,
  HeartHandshake,
  Lightbulb,
  Shield,
  Rocket,
  Globe,
  Building2,
} from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import JoinClubModal from '../components/JoinClubModal';
import DoomBlueprintBackdrop from '../components/DoomBlueprintBackdrop';
import Footer from '../components/Footer';
import { OFFICIAL_CLUBS } from '../constants';

const withBase = (path: string) =>
  `${import.meta.env.BASE_URL}${path.startsWith('/') ? path.slice(1) : path}`;

const GALLERY_IMAGES = [
  withBase('/gallery/col1.jpg'),
  withBase('/gallery/col2.jpg'),
  withBase('/gallery/col3.jpg'),
  withBase('/gallery/col4.png'),
  withBase('/gallery/col5.jpg'),
  withBase('/gallery/col6.png'),
  withBase('/gallery/col7.jpg'),
  withBase('/gallery/c1.jpeg'),
];

const CLUBS = [
  {
    name: 'Sandhan Club',
    domain: 'Research · Technical Forum',
    desc: 'Fostering analytical inquiry, technical research, quiz leagues, and peer-led academic exploration.',
    icon: Sparkles,
    iconAccent: 'text-cyan-200 border-cyan-300/30 bg-cyan-400/10',
  },
  {
    name: 'Code Hack Club',
    domain: 'Technical · Coding & AI',
    desc: 'Student-driven technical community advancing coding skills, software engineering, and innovation through workshops and hackathons.',
    icon: Code,
    iconAccent: 'text-emerald-300 border-emerald-400/30 bg-emerald-500/10',
  },
  {
    name: 'Science & Innovation Club (SIC)',
    domain: 'Science · Robotics & Hardware',
    desc: 'Science and Innovation Club crafting robotics, engineering prototypes, electronics builds, and experimental science.',
    icon: Cpu,
    iconAccent: 'text-cyan-300 border-cyan-400/30 bg-cyan-500/10',
  },
  {
    name: 'Entrepreneurship Cell (E-Cell)',
    domain: 'Entrepreneurship · Startups',
    desc: 'Supporting student founders through startup bootcamps, pitch nights, business model clinics, and venture mentorship.',
    icon: Rocket,
    iconAccent: 'text-amber-300 border-amber-400/30 bg-amber-500/10',
  },
  {
    name: 'Sports Club',
    domain: 'Athletics · Campus Tournaments',
    desc: 'Driving competitive athletics, inter-college sports championships, fitness sessions, and team spirit across campus.',
    icon: Trophy,
    iconAccent: 'text-emerald-300 border-emerald-400/30 bg-emerald-500/10',
  },
  {
    name: 'Arts & Cultural Society',
    domain: 'Cultural · Music, Dance & Stage',
    desc: 'Celebrating music, theatre, dance, performing arts, and cultural heritage across flagship college festivals.',
    icon: Music,
    iconAccent: 'text-amber-200 border-amber-300/30 bg-amber-400/10',
  },
  {
    name: 'Rang Srijan',
    domain: 'Fine Arts · Painting & Design',
    desc: 'Creative painting, sketching, mural design, and visual arts collective for campus artists and storytellers.',
    icon: Brush,
    iconAccent: 'text-emerald-200 border-emerald-300/30 bg-emerald-400/10',
  },
  {
    name: 'Literary Club',
    domain: 'Literature · Debate & Writing',
    desc: 'Cultivating creative writing, debates, poetry slams, elocution, and campus publications.',
    icon: BookOpen,
    iconAccent: 'text-teal-200 border-teal-300/30 bg-teal-400/10',
  },
  {
    name: 'Eco Club',
    domain: 'Sustainability · Green Campus',
    desc: 'Leading plantation drives, environmental awareness campaigns, waste reduction, and green engineering initiatives.',
    icon: Leaf,
    iconAccent: 'text-emerald-300 border-emerald-400/30 bg-emerald-500/10',
  },
  {
    name: 'National Service Scheme (NSS)',
    domain: 'Social · Outreach & Service',
    desc: 'Dedicated to community outreach, blood donation camps, literacy drives, and civic leadership.',
    icon: HeartHandshake,
    iconAccent: 'text-amber-300 border-amber-400/30 bg-amber-500/10',
  },
  {
    name: 'Unnat Bharat Abhiyan (UBA)',
    domain: 'Rural Development · Civic Tech',
    desc: 'Connecting technical education with rural development through sustainable engineering solutions and field surveys.',
    icon: Globe,
    iconAccent: 'text-teal-300 border-teal-400/30 bg-teal-500/10',
  },
  {
    name: 'Udaan Bharat',
    domain: 'Leadership · Youth Forum',
    desc: 'Empowering student leadership, youth empowerment dialogues, career workshops, and civic initiatives.',
    icon: Send,
    iconAccent: 'text-cyan-200 border-cyan-300/30 bg-cyan-400/10',
  },
  {
    name: "Institution's Innovation Council (IIC)",
    domain: 'Innovation · IPR & Prototyping',
    desc: 'Driving ideation, design thinking sprints, patent awareness, and interdisciplinary student innovation builds.',
    icon: Lightbulb,
    iconAccent: 'text-amber-200 border-amber-300/30 bg-amber-400/10',
  },
  {
    name: 'Prahari Club',
    domain: 'Vigilance · Discipline & Awareness',
    desc: 'Promoting campus safety, anti-ragging awareness, cyber hygiene, and responsible student citizenship.',
    icon: Shield,
    iconAccent: 'text-emerald-300 border-emerald-400/30 bg-emerald-500/10',
  },
];

export default function Clubs() {
  const [selectedClub, setSelectedClub] = useState<string | null>(null);
  const [clubFilter, setClubFilter] = useState<string>('All Clubs');
  const navigate = useNavigate();

  const visibleClubs =
    clubFilter === 'All Clubs' ? CLUBS : CLUBS.filter((c) => c.name === clubFilter);

  return (
    <div className="relative min-h-screen flex flex-col text-slate-100">
      <DoomBlueprintBackdrop />

      <div className="relative z-10 max-w-7xl mx-auto w-full px-4 sm:px-6 lg:px-8 py-10 md:py-14 space-y-10 flex-1">
        <header className="text-center space-y-3 max-w-2xl mx-auto">
          <p className="font-mono text-xs tracking-[0.3em] uppercase text-emerald-300/85">
            Club Directory · GEC Palamu
          </p>
          <h1 className="font-display text-3xl sm:text-5xl font-bold text-amber-50 tracking-tight [text-wrap:balance]">
            Campus Life & Clubs
          </h1>
          <p className="text-sm sm:text-base text-slate-300/80 leading-relaxed">
            Beyond academics—explore all 14 official technical, cultural, sports, and social societies across ClubOS.
          </p>
        </header>

        {/* Select Club Filter Bar */}
        <div className="bg-[#071720]/85 backdrop-blur-sm p-4 md:p-5 rounded-2xl border border-emerald-400/15 flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-2.5 text-slate-300">
            <Building2 className="w-4 h-4 text-emerald-400 shrink-0" />
            <span className="font-mono text-xs uppercase tracking-[0.2em]">Select Club</span>
          </div>
          <select
            aria-label="Select Club"
            value={clubFilter}
            onChange={(e) => setClubFilter(e.target.value)}
            className="w-full sm:w-80 px-4 py-2.5 bg-[#040f17] border border-emerald-400/25 rounded-xl text-sm font-semibold text-slate-100 focus:border-emerald-400/60 outline-none cursor-pointer"
          >
            <option value="All Clubs" className="bg-[#05131b] text-slate-100">
              All Clubs (14)
            </option>
            {OFFICIAL_CLUBS.map((club, index) => (
              <option key={club} value={club} className="bg-[#05131b] text-slate-100">
                {index + 1}. {club}
              </option>
            ))}
          </select>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {visibleClubs.map((club, i) => {
            const Icon = club.icon;
            return (
              <motion.div
                key={club.name}
                initial={{ opacity: 0, y: 14 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: Math.min(i * 0.03, 0.25) }}
                onClick={() => navigate(`/clubs/${encodeURIComponent(club.name)}`)}
                className="group flex flex-col sm:flex-row gap-6 bg-[#071720]/85 backdrop-blur-sm p-6 sm:p-8 rounded-2xl border border-emerald-400/15 hover:border-amber-300/40 transition-all items-center sm:items-start text-center sm:text-left cursor-pointer"
              >
                <div
                  className={`w-16 h-16 sm:w-20 sm:h-20 shrink-0 rounded-2xl border flex items-center justify-center transition-transform duration-200 group-hover:scale-105 ${club.iconAccent}`}
                >
                  <Icon className="w-8 h-8" />
                </div>

                <div className="space-y-2.5 flex-1">
                  <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-slate-400">
                    {club.domain}
                  </p>
                  <h2 className="font-display text-xl sm:text-2xl font-bold text-amber-50 group-hover:text-emerald-200 transition-colors">
                    {club.name}
                  </h2>
                  <p className="text-sm text-slate-300/80 leading-relaxed">{club.desc}</p>
                  <div className="pt-2">
                    <span className="inline-flex items-center gap-2 px-5 py-2 bg-emerald-400/10 border border-emerald-400/30 text-emerald-200 group-hover:bg-emerald-400 group-hover:text-[#041016] font-mono text-xs font-semibold uppercase tracking-[0.18em] transition-colors clip-chamfer">
                      <span>View Details</span>
                      <ArrowRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-0.5" />
                    </span>
                  </div>
                </div>
              </motion.div>
            );
          })}
        </div>

        {/* Campus Moments Masonry */}
        <section className="space-y-6 pt-6">
          <div className="flex items-center justify-between border-b border-emerald-400/15 pb-4">
            <h2 className="font-display text-xl sm:text-2xl font-bold text-amber-50">
              Campus Highlights
            </h2>
            <span className="font-mono text-xs text-slate-400 uppercase tracking-widest">
              Club Moments
            </span>
          </div>

          <div className="columns-1 sm:columns-2 lg:columns-3 gap-5 space-y-5">
            {GALLERY_IMAGES.map((src, i) => (
              <motion.div
                key={src}
                initial={{ opacity: 0, scale: 0.98 }}
                whileInView={{ opacity: 1, scale: 1 }}
                viewport={{ once: true, amount: 0.15 }}
                transition={{ delay: Math.min(i * 0.05, 0.25) }}
                className="group overflow-hidden rounded-2xl bg-[#071720] border border-emerald-400/15 hover:border-amber-300/35 transition-all duration-300 break-inside-avoid relative"
              >
                <img
                  src={src}
                  alt={`Club Activity ${i + 1}`}
                  className="w-full h-auto transition-transform duration-500 group-hover:scale-105"
                  referrerPolicy="no-referrer"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-[#030b10]/60 via-transparent to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-300" />
              </motion.div>
            ))}
          </div>
        </section>

        <AnimatePresence>
          {selectedClub && (
            <JoinClubModal clubName={selectedClub} onClose={() => setSelectedClub(null)} />
          )}
        </AnimatePresence>
      </div>

      <div className="relative z-10">
        <Footer />
      </div>
    </div>
  );
}
