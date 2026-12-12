import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { Calendar, Search, ArrowRight, Ticket, Users, MapPin } from 'lucide-react';
import { motion } from 'framer-motion';
import {
  supabase,
  handleSupabaseError,
  OperationType,
  mapClubEventRow,
  formatTimestamp,
} from '../lib/supabase';
import DoomBlueprintBackdrop from '../components/DoomBlueprintBackdrop';
import Footer from '../components/Footer';
import { OFFICIAL_CLUBS } from '../constants';

interface ClubEventItem {
  id: string;
  clubId: string;
  title: string;
  description: string;
  venue?: string;
  eventType?: string;
  createdAt: string;
}

export default function Events() {
  const [events, setEvents] = useState<ClubEventItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedClub, setSelectedClub] = useState('All Clubs');

  useEffect(() => {
    let active = true;

    const fetchEvents = async () => {
      const [legacyRes, v2Res] = await Promise.all([
        supabase
          .from('club_events')
          .select('*')
          .order('created_at', { ascending: false }),
        supabase
          .from('events')
          .select('id, title, description, event_type, venue, start_time, created_at, clubs(name)')
          .order('start_time', { ascending: false }),
      ]);

      if (legacyRes.error) {
        handleSupabaseError(legacyRes.error, OperationType.LIST, 'club_events');
      }
      if (v2Res.error) {
        handleSupabaseError(v2Res.error, OperationType.LIST, 'events');
      }

      if (!active) return;

      const merged: ClubEventItem[] = [];
      const seenKeys = new Set<string>();

      if (v2Res.data) {
        for (const row of v2Res.data as any[]) {
          const clubName =
            (Array.isArray(row.clubs) ? row.clubs[0]?.name : row.clubs?.name) || 'College-Wide';
          const key = `${clubName}::${row.title}`;
          seenKeys.add(key);
          merged.push({
            id: `v2-${row.id}`,
            clubId: clubName,
            title: row.title ?? '',
            description: row.description ?? '',
            venue: row.venue ?? undefined,
            eventType: row.event_type ? String(row.event_type).replace(/_/g, ' ') : undefined,
            createdAt: row.start_time || row.created_at,
          });
        }
      }

      if (legacyRes.data) {
        for (const row of legacyRes.data) {
          const mapped = mapClubEventRow(row);
          const key = `${mapped.clubId}::${mapped.title}`;
          if (!seenKeys.has(key)) {
            merged.push({
              id: `legacy-${mapped.id}`,
              clubId: mapped.clubId,
              title: mapped.title,
              description: mapped.description,
              createdAt: mapped.createdAt,
            });
          }
        }
      }

      merged.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
      setEvents(merged);
      setLoading(false);
    };

    void fetchEvents();

    const channel = supabase
      .channel('public-club-events')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'club_events' }, () => {
        void fetchEvents();
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'events' }, () => {
        void fetchEvents();
      })
      .subscribe();

    return () => {
      active = false;
      void supabase.removeChannel(channel);
    };
  }, []);

  const clubs = [
    'All Clubs',
    ...OFFICIAL_CLUBS,
    ...Array.from(new Set(events.map((e) => e.clubId))).filter(
      (c) => !OFFICIAL_CLUBS.includes(c as any)
    ),
  ];

  const filteredEvents = events.filter((ev) => {
    const q = searchTerm.toLowerCase();
    const matchesSearch =
      ev.title.toLowerCase().includes(q) ||
      ev.description.toLowerCase().includes(q) ||
      ev.clubId.toLowerCase().includes(q);
    const normEventClub = ev.clubId.toLowerCase();
    const normSelected = selectedClub.toLowerCase();
    const matchesClub =
      selectedClub === 'All Clubs' ||
      normEventClub === normSelected ||
      normSelected.includes(normEventClub) ||
      normEventClub.includes(normSelected);
    return matchesSearch && matchesClub;
  });

  return (
    <div className="relative min-h-screen flex flex-col text-slate-100">
      <DoomBlueprintBackdrop />

      <div className="relative z-10 max-w-7xl mx-auto w-full px-4 sm:px-6 lg:px-8 py-10 md:py-14 space-y-10 flex-1">
        <header className="text-center space-y-3 max-w-3xl mx-auto">
          <p className="font-mono text-xs tracking-[0.3em] uppercase text-emerald-300/85">
            Workshops · Competitions · Fests
          </p>
          <h1 className="font-display text-3xl sm:text-5xl font-bold text-amber-50 tracking-tight [text-wrap:balance]">
            Campus Events
          </h1>
          <p className="text-sm sm:text-base text-slate-300/80 leading-relaxed">
            Discover upcoming workshops, hackathons, technical competitions, and cultural fests hosted across GEC Palamu clubs.
          </p>
        </header>

        {/* Search & Filter Bar */}
        <div className="bg-[#071720]/85 backdrop-blur-sm p-4 md:p-5 rounded-2xl border border-emerald-400/15 flex flex-col md:flex-row gap-4 items-center">
          <div className="relative flex-1 w-full">
            <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-emerald-300/70" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Search workshops, competitions, or club names..."
              className="w-full pl-11 pr-4 py-3 bg-[#040f17] border border-emerald-400/20 rounded-xl text-sm font-medium text-slate-100 focus:border-emerald-400/60 focus:ring-2 focus:ring-emerald-400/20 outline-none transition-colors"
            />
          </div>
          <select
            aria-label="Select Club"
            value={selectedClub}
            onChange={(e) => setSelectedClub(e.target.value)}
            className="w-full md:w-72 px-4 py-3 bg-[#040f17] border border-emerald-400/20 rounded-xl text-sm font-semibold text-slate-200 focus:border-emerald-400/60 outline-none cursor-pointer"
          >
            {clubs.map((club, idx) => (
              <option key={club} value={club} className="bg-[#05131b] text-slate-100">
                {idx === 0 ? 'Select Club (All)' : `${idx}. ${club}`}
              </option>
            ))}
          </select>
        </div>

        {loading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {[1, 2, 3].map((i) => (
              <div
                key={i}
                className="h-60 bg-[#071720]/80 rounded-2xl border border-emerald-400/15 animate-pulse"
              />
            ))}
          </div>
        ) : filteredEvents.length === 0 ? (
          <div className="bg-[#071720]/85 backdrop-blur-sm rounded-3xl border border-emerald-400/20 p-12 md:p-20 text-center space-y-5">
            <div className="w-16 h-16 bg-emerald-400/10 border border-emerald-400/25 text-emerald-300 rounded-2xl flex items-center justify-center mx-auto">
              <Ticket className="w-8 h-8" />
            </div>
            <div className="space-y-2 max-w-md mx-auto">
              <h2 className="font-display text-2xl font-bold text-amber-50">
                No events published yet
              </h2>
              <p className="text-sm text-slate-400 leading-relaxed">
                Events announced by club admins in their portals appear here automatically in real time.
              </p>
            </div>
            <Link
              to="/clubs"
              className="inline-flex items-center gap-2 px-6 py-3 bg-emerald-400 hover:bg-emerald-300 text-[#041016] font-mono text-xs font-bold uppercase tracking-[0.18em] transition-colors clip-chamfer"
            >
              <Users className="w-4 h-4" /> Explore Clubs Directory
            </Link>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {filteredEvents.map((ev, idx) => (
              <motion.article
                key={ev.id}
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: Math.min(idx * 0.04, 0.25) }}
                className="bg-[#071720]/85 backdrop-blur-sm p-7 rounded-2xl border border-emerald-400/15 hover:border-amber-300/40 transition-all flex flex-col justify-between gap-6"
              >
                <div className="space-y-3.5">
                  <div className="flex flex-wrap items-center gap-2 font-mono text-[11px] uppercase tracking-wider text-slate-400">
                    <span className="text-emerald-300 font-semibold">{ev.clubId}</span>
                    <span aria-hidden="true">·</span>
                    <span className="inline-flex items-center gap-1 tabular-nums">
                      <Calendar className="w-3 h-3 text-amber-300/80" />
                      {formatTimestamp(ev.createdAt)}
                    </span>
                    {ev.eventType && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="text-amber-200/80">{ev.eventType}</span>
                      </>
                    )}
                  </div>

                  <h2 className="font-display text-xl font-bold text-amber-50 leading-snug">
                    {ev.title}
                  </h2>

                  <p className="text-sm text-slate-300/85 leading-relaxed whitespace-pre-wrap line-clamp-4">
                    {ev.description}
                  </p>

                  {ev.venue && (
                    <p className="inline-flex items-center gap-1.5 text-xs text-slate-400 font-medium">
                      <MapPin className="w-3.5 h-3.5 text-emerald-400/80 shrink-0" />
                      <span>{ev.venue}</span>
                    </p>
                  )}
                </div>

                <div className="pt-4 border-t border-emerald-400/15 flex items-center justify-between gap-3">
                  <Link
                    to={`/clubs/${encodeURIComponent(ev.clubId)}`}
                    className="font-mono text-[11px] font-semibold uppercase tracking-wider text-slate-400 hover:text-amber-200 transition-colors"
                  >
                    Club Profile
                  </Link>
                  <Link
                    to={`/club-student/${encodeURIComponent(ev.clubId)}`}
                    className="inline-flex items-center gap-1.5 px-4 py-2 bg-emerald-400 hover:bg-emerald-300 text-[#041016] font-mono text-[11px] font-bold uppercase tracking-[0.16em] transition-colors clip-chamfer"
                  >
                    <span>Register</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </Link>
                </div>
              </motion.article>
            ))}
          </div>
        )}
      </div>

      <div className="relative z-10">
        <Footer />
      </div>
    </div>
  );
}
