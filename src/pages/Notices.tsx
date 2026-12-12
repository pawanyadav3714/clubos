import { useState, useEffect } from 'react';
import { Search, Calendar, ExternalLink, Megaphone, Sparkles, Pin } from 'lucide-react';
import { motion } from 'framer-motion';
import {
  supabase,
  handleSupabaseError,
  OperationType,
  mapAnnouncementRow,
  mapClubEventRow,
  safeExternalUrl,
  formatTimestamp,
} from '../lib/supabase';
import DoomBlueprintBackdrop from '../components/DoomBlueprintBackdrop';
import Footer from '../components/Footer';
import { OFFICIAL_CLUBS } from '../constants';

interface NoticeItem {
  id: string;
  source: 'college' | 'club';
  categoryLabel: string;
  title: string;
  content: string;
  link?: string;
  linkText?: string;
  isPinned?: boolean;
  createdAt: string;
}

export default function Notices() {
  const [notices, setNotices] = useState<NoticeItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [filterSource, setFilterSource] = useState<'all' | 'college' | 'club'>('all');
  const [selectedClub, setSelectedClub] = useState<string>('All Clubs');

  useEffect(() => {
    let active = true;

    const fetchNotices = async () => {
      const [annRes, clubEvRes, v2AnnRes] = await Promise.all([
        supabase
          .from('public_announcements')
          .select('*')
          .order('created_at', { ascending: false }),
        supabase
          .from('club_events')
          .select('*')
          .order('created_at', { ascending: false }),
        supabase
          .from('announcements')
          .select('id, title, content, scope, is_pinned, attachment_url, created_at, clubs(name)')
          .order('is_pinned', { ascending: false })
          .order('created_at', { ascending: false }),
      ]);

      if (annRes.error) {
        handleSupabaseError(annRes.error, OperationType.LIST, 'public_announcements');
      }
      if (clubEvRes.error) {
        handleSupabaseError(clubEvRes.error, OperationType.LIST, 'club_events');
      }
      if (v2AnnRes.error) {
        handleSupabaseError(v2AnnRes.error, OperationType.LIST, 'announcements');
      }

      if (!active) return;

      const v2Notices: NoticeItem[] = ((v2AnnRes.data as any[]) || []).map((row) => {
        const clubName = Array.isArray(row.clubs) ? row.clubs[0]?.name : row.clubs?.name;
        const isCollege = row.scope === 'college_wide' || !clubName;
        return {
          id: `v2-${row.id}`,
          source: isCollege ? 'college' : 'club',
          categoryLabel: isCollege ? 'College Notice' : clubName,
          title: row.title ?? '',
          content: row.content ?? '',
          link: row.attachment_url ?? undefined,
          linkText: 'View Attachment',
          isPinned: Boolean(row.is_pinned),
          createdAt: row.created_at,
        };
      });

      const collegeNotices: NoticeItem[] = (annRes.data || []).map((row) => {
        const mapped = mapAnnouncementRow(row);
        return {
          id: `college-${mapped.id}`,
          source: 'college',
          categoryLabel: 'College Notice',
          title: mapped.title,
          content: mapped.content,
          link: mapped.link,
          linkText: mapped.linkText,
          createdAt: mapped.createdAt,
        };
      });

      const clubNotices: NoticeItem[] = (clubEvRes.data || []).map((row) => {
        const mapped = mapClubEventRow(row);
        return {
          id: `club-${mapped.id}`,
          source: 'club',
          categoryLabel: mapped.clubId,
          title: mapped.title,
          content: mapped.description,
          createdAt: mapped.createdAt,
        };
      });

      const combined = [...v2Notices, ...collegeNotices, ...clubNotices].sort((a, b) => {
        if (Boolean(a.isPinned) !== Boolean(b.isPinned)) {
          return a.isPinned ? -1 : 1;
        }
        return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
      });

      setNotices(combined);
      setLoading(false);
    };

    void fetchNotices();

    const channel = supabase
      .channel('notices-archive-feed')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'public_announcements' },
        () => {
          void fetchNotices();
        }
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'club_events' },
        () => {
          void fetchNotices();
        }
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'announcements' },
        () => {
          void fetchNotices();
        }
      )
      .subscribe();

    return () => {
      active = false;
      void supabase.removeChannel(channel);
    };
  }, []);

  const filteredNotices = notices.filter((n) => {
    const matchesSource = filterSource === 'all' || n.source === filterSource;
    const q = searchTerm.toLowerCase();
    const matchesQuery =
      n.title.toLowerCase().includes(q) ||
      n.content.toLowerCase().includes(q) ||
      n.categoryLabel.toLowerCase().includes(q);
    const clubQ = selectedClub.toLowerCase();
    const matchesClub =
      selectedClub === 'All Clubs' ||
      n.categoryLabel.toLowerCase().includes(clubQ) ||
      clubQ.includes(n.categoryLabel.toLowerCase()) ||
      n.title.toLowerCase().includes(clubQ) ||
      n.content.toLowerCase().includes(clubQ);
    return matchesSource && matchesQuery && matchesClub;
  });

  return (
    <div className="relative min-h-screen flex flex-col text-slate-100">
      <DoomBlueprintBackdrop />

      <div className="relative z-10 max-w-6xl mx-auto w-full px-4 sm:px-6 lg:px-8 py-10 md:py-14 space-y-10 flex-1">
        <header className="text-center space-y-3 max-w-3xl mx-auto">
          <p className="font-mono text-xs tracking-[0.3em] uppercase text-emerald-300/85">
            Announcements & Past Archives
          </p>
          <h1 className="font-display text-3xl sm:text-5xl font-bold text-amber-50 tracking-tight [text-wrap:balance]">
            Notices & Archive
          </h1>
          <p className="text-sm sm:text-base text-slate-300/80 leading-relaxed">
            Official college-wide circulars, club announcements, attachments, and historical updates in one searchable feed.
          </p>
        </header>

        {/* Search & Filter Controls */}
        <div className="bg-[#071720]/85 backdrop-blur-sm p-4 md:p-5 rounded-2xl border border-emerald-400/15 flex flex-col md:flex-row gap-4 items-center">
          <div className="relative flex-1 w-full">
            <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-emerald-300/70" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Search notices, circulars, or clubs..."
              className="w-full pl-11 pr-4 py-3 bg-[#040f17] border border-emerald-400/20 rounded-xl text-sm text-slate-100 focus:border-emerald-400/60 focus:ring-2 focus:ring-emerald-400/20 outline-none transition-colors"
            />
          </div>

          <select
            aria-label="Select Club"
            value={selectedClub}
            onChange={(e) => setSelectedClub(e.target.value)}
            className="w-full md:w-64 px-4 py-3 bg-[#040f17] border border-emerald-400/20 rounded-xl text-sm font-semibold text-slate-200 focus:border-emerald-400/60 outline-none cursor-pointer"
          >
            <option value="All Clubs" className="bg-[#05131b] text-slate-100">
              Select Club (All)
            </option>
            {OFFICIAL_CLUBS.map((club, index) => (
              <option key={club} value={club} className="bg-[#05131b] text-slate-100">
                {index + 1}. {club}
              </option>
            ))}
          </select>

          <div className="flex bg-[#040f17] p-1.5 rounded-xl border border-emerald-400/20 gap-1 w-full md:w-auto">
            {(
              [
                { id: 'all', label: 'All Notices' },
                { id: 'college', label: 'College' },
                { id: 'club', label: 'Clubs' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilterSource(tab.id)}
                className={`flex-1 md:flex-none px-4 py-2 rounded-lg font-mono text-xs uppercase tracking-wider transition-colors whitespace-nowrap ${
                  filterSource === tab.id
                    ? 'bg-emerald-400 text-[#041016] font-bold'
                    : 'text-slate-300 hover:text-amber-100'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {loading ? (
          <div className="space-y-4">
            {[1, 2, 3].map((i) => (
              <div
                key={i}
                className="h-32 bg-[#071720]/80 rounded-2xl border border-emerald-400/15 animate-pulse"
              />
            ))}
          </div>
        ) : filteredNotices.length === 0 ? (
          <div className="bg-[#071720]/85 backdrop-blur-sm rounded-3xl border border-emerald-400/20 p-16 text-center space-y-4">
            <div className="w-16 h-16 bg-emerald-400/10 border border-emerald-400/25 text-emerald-300 rounded-2xl flex items-center justify-center mx-auto">
              <Megaphone className="w-8 h-8" />
            </div>
            <h2 className="font-display text-2xl font-bold text-amber-50">No notices found</h2>
            <p className="text-sm text-slate-400 max-w-md mx-auto">
              College-wide notices published by faculty and club announcements will automatically appear here.
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            {filteredNotices.map((notice, idx) => {
              const validHref = safeExternalUrl(notice.link);
              return (
                <motion.article
                  key={notice.id}
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: Math.min(idx * 0.03, 0.25) }}
                  className="bg-[#071720]/85 backdrop-blur-sm p-6 md:p-8 rounded-2xl border border-emerald-400/15 hover:border-amber-300/35 transition-colors flex flex-col md:flex-row md:items-center justify-between gap-6"
                >
                  <div className="space-y-2.5 flex-1">
                    <div className="flex flex-wrap items-center gap-2 font-mono text-[11px] uppercase tracking-wider text-slate-400">
                      <span
                        className={`inline-flex items-center gap-1.5 font-semibold ${
                          notice.source === 'college' ? 'text-amber-300' : 'text-emerald-300'
                        }`}
                      >
                        {notice.source === 'college' ? (
                          <Megaphone className="w-3.5 h-3.5" />
                        ) : (
                          <Sparkles className="w-3.5 h-3.5" />
                        )}
                        {notice.categoryLabel}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="inline-flex items-center gap-1 tabular-nums">
                        <Calendar className="w-3 h-3" />
                        {formatTimestamp(notice.createdAt)}
                      </span>
                      {notice.isPinned && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="inline-flex items-center gap-1 text-amber-200">
                            <Pin className="w-3 h-3" />
                            Pinned
                          </span>
                        </>
                      )}
                    </div>

                    <h2 className="font-display text-xl font-bold text-amber-50">
                      {notice.title}
                    </h2>
                    <p className="text-sm text-slate-300/85 leading-relaxed whitespace-pre-wrap">
                      {notice.content}
                    </p>
                  </div>

                  {validHref && (
                    <a
                      href={validHref}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center justify-center gap-2 px-5 py-3 bg-emerald-400/15 border border-emerald-400/30 text-emerald-200 hover:bg-emerald-400 hover:text-[#041016] font-mono text-xs font-bold uppercase tracking-[0.16em] transition-colors shrink-0 clip-chamfer"
                    >
                      <ExternalLink className="w-4 h-4" />
                      {notice.linkText || 'View Attachment'}
                    </a>
                  )}
                </motion.article>
              );
            })}
          </div>
        )}
      </div>

      <div className="relative z-10">
        <Footer />
      </div>
    </div>
  );
}
