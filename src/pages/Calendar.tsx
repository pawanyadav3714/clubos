import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Sparkles,
  Bell,
  GraduationCap,
  Sun,
  ExternalLink,
  ArrowRight,
} from 'lucide-react';
import {
  supabase,
  handleSupabaseError,
  OperationType,
  mapClubEventRow,
  mapAnnouncementRow,
  mapExamAlertRow,
  safeExternalUrl,
} from '../lib/supabase';
import DoomBlueprintBackdrop from '../components/DoomBlueprintBackdrop';
import Footer from '../components/Footer';
import { OFFICIAL_CLUBS } from '../constants';

type CalendarCategory = 'event' | 'notice' | 'exam' | 'holiday';

interface CalendarEntry {
  id: string;
  dateKey: string;
  title: string;
  description: string;
  category: CalendarCategory;
  sourceLabel: string;
  clubName?: string;
  externalLink?: string | null;
}

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

function toDateKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function parseIsoToDateKey(value?: string | null): string | null {
  if (!value) return null;
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return null;
  return toDateKey(parsed);
}

function getAcademicHolidays(year: number): CalendarEntry[] {
  const fixedHolidays: Array<{ month: number; day: number; title: string; description: string }> = [
    { month: 1, day: 1, title: "New Year's Day", description: 'Campus holiday for the New Year.' },
    { month: 1, day: 26, title: 'Republic Day', description: 'National holiday & flag hoisting ceremony at campus.' },
    { month: 2, day: 28, title: 'National Science Day', description: 'Campus technical exhibition and science observance.' },
    { month: 4, day: 14, title: 'Ambedkar Jayanti', description: 'Public holiday.' },
    { month: 8, day: 15, title: 'Independence Day', description: 'National holiday & cultural celebration on campus.' },
    { month: 9, day: 5, title: "Teachers' Day", description: 'Academic celebration honoring faculty mentors.' },
    { month: 9, day: 15, title: "Engineers' Day", description: 'Technical talks and project showcases across departments.' },
    { month: 10, day: 2, title: 'Gandhi Jayanti', description: 'National holiday and NSS campus cleanliness drive.' },
    { month: 11, day: 26, title: 'Constitution Day', description: 'Campus pledge and civic awareness observance.' },
    { month: 12, day: 25, title: 'Christmas Day', description: 'Winter campus holiday.' },
  ];

  return fixedHolidays.map((h) => {
    const m = String(h.month).padStart(2, '0');
    const d = String(h.day).padStart(2, '0');
    return {
      id: `holiday-${year}-${m}-${d}`,
      dateKey: `${year}-${m}-${d}`,
      title: h.title,
      description: h.description,
      category: 'holiday',
      sourceLabel: 'College Calendar',
    };
  });
}

const CATEGORY_META: Record<
  CalendarCategory,
  { label: string; dot: string; text: string; icon: typeof Sparkles }
> = {
  event: {
    label: 'Club Event',
    dot: 'bg-emerald-400',
    text: 'text-emerald-300',
    icon: Sparkles,
  },
  notice: {
    label: 'College Notice',
    dot: 'bg-cyan-400',
    text: 'text-cyan-300',
    icon: Bell,
  },
  exam: {
    label: 'Exam Alert',
    dot: 'bg-amber-400',
    text: 'text-amber-300',
    icon: GraduationCap,
  },
  holiday: {
    label: 'Holiday / Observance',
    dot: 'bg-teal-300',
    text: 'text-teal-200',
    icon: Sun,
  },
};

export default function Calendar() {
  const today = useMemo(() => new Date(), []);
  const todayKey = useMemo(() => toDateKey(today), [today]);

  const [viewYear, setViewYear] = useState(today.getFullYear());
  const [viewMonth, setViewMonth] = useState(today.getMonth());
  const [selectedDateKey, setSelectedDateKey] = useState<string | null>(todayKey);
  const [categoryFilter, setCategoryFilter] = useState<'all' | CalendarCategory>('all');
  const [selectedClub, setSelectedClub] = useState<string>('All Clubs');
  const [liveEntries, setLiveEntries] = useState<CalendarEntry[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;

    const loadCalendarData = async () => {
      try {
        const [eventsRes, noticesRes, v2CalendarRes, sessionRes] = await Promise.all([
          supabase.from('club_events').select('*').order('created_at', { ascending: false }),
          supabase.from('public_announcements').select('*').order('created_at', { ascending: false }),
          supabase.from('college_calendar').select('*').order('start_date', { ascending: true }),
          supabase.auth.getSession(),
        ]);

        const entries: CalendarEntry[] = [];

        if (v2CalendarRes.error) {
          handleSupabaseError(v2CalendarRes.error, OperationType.LIST, 'college_calendar');
        } else if (v2CalendarRes.data) {
          for (const row of v2CalendarRes.data as any[]) {
            const dateKey = parseIsoToDateKey(row.start_date);
            if (!dateKey) continue;
            const mappedCategory: CalendarCategory =
              row.entry_type === 'examination'
                ? 'exam'
                : row.entry_type === 'holiday'
                ? 'holiday'
                : row.entry_type === 'club_event' || row.entry_type === 'festival'
                ? 'event'
                : 'notice';
            entries.push({
              id: `v2-cal-${row.id}`,
              dateKey,
              title: row.title ?? '',
              description: row.description ?? '',
              category: mappedCategory,
              sourceLabel: String(row.entry_type || 'academic').replace(/_/g, ' '),
            });
          }
        }

        if (eventsRes.error) {
          handleSupabaseError(eventsRes.error, OperationType.LIST, 'club_events');
        } else if (eventsRes.data) {
          for (const row of eventsRes.data) {
            const ev = mapClubEventRow(row);
            const dateKey = parseIsoToDateKey(ev.createdAt);
            if (!dateKey) continue;
            entries.push({
              id: `event-${ev.id}`,
              dateKey,
              title: ev.title,
              description: ev.description,
              category: 'event',
              sourceLabel: ev.clubId,
              clubName: ev.clubId,
            });
          }
        }

        if (noticesRes.error) {
          handleSupabaseError(noticesRes.error, OperationType.LIST, 'public_announcements');
        } else if (noticesRes.data) {
          for (const row of noticesRes.data) {
            const ann = mapAnnouncementRow(row);
            const dateKey = parseIsoToDateKey(ann.createdAt);
            if (!dateKey) continue;
            entries.push({
              id: `notice-${ann.id}`,
              dateKey,
              title: ann.title,
              description: ann.content,
              category: 'notice',
              sourceLabel: ann.adminName || 'Administration',
              externalLink: safeExternalUrl(ann.link),
            });
          }
        }

        if (sessionRes.data.session) {
          const examsRes = await supabase
            .from('examination_alerts')
            .select('*')
            .order('created_at', { ascending: false });

          if (examsRes.error) {
            handleSupabaseError(examsRes.error, OperationType.LIST, 'examination_alerts');
          } else if (examsRes.data) {
            for (const row of examsRes.data) {
              const ex = mapExamAlertRow(row);
              const dateKey = parseIsoToDateKey(ex.createdAt);
              if (!dateKey) continue;
              entries.push({
                id: `exam-${ex.id}`,
                dateKey,
                title: ex.title,
                description: ex.content,
                category: 'exam',
                sourceLabel: ex.facultyName ? `Exam Cell · ${ex.facultyName}` : 'Examination Cell',
              });
            }
          }
        }

        if (active) {
          setLiveEntries(entries);
          setLoading(false);
        }
      } catch (err) {
        handleSupabaseError(err, OperationType.LIST, 'calendar');
        if (active) setLoading(false);
      }
    };

    void loadCalendarData();

    const channel = supabase
      .channel('college-calendar-live')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'club_events' }, () => {
        void loadCalendarData();
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'public_announcements' }, () => {
        void loadCalendarData();
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'college_calendar' }, () => {
        void loadCalendarData();
      })
      .subscribe();

    return () => {
      active = false;
      void supabase.removeChannel(channel);
    };
  }, []);

  const allEntries = useMemo(() => {
    const holidays = getAcademicHolidays(viewYear);
    let combined = [...liveEntries, ...holidays];
    if (categoryFilter !== 'all') {
      combined = combined.filter((item) => item.category === categoryFilter);
    }
    if (selectedClub !== 'All Clubs') {
      const q = selectedClub.toLowerCase();
      combined = combined.filter((item) => {
        const clubOrSource = (item.clubName || item.sourceLabel || '').toLowerCase();
        const hay = `${item.title} ${clubOrSource} ${item.description}`.toLowerCase();
        return hay.includes(q) || (clubOrSource.length > 0 && q.includes(clubOrSource));
      });
    }
    return combined;
  }, [liveEntries, viewYear, categoryFilter, selectedClub]);

  const entriesByDate = useMemo(() => {
    const map = new Map<string, CalendarEntry[]>();
    for (const entry of allEntries) {
      const existing = map.get(entry.dateKey);
      if (existing) {
        existing.push(entry);
      } else {
        map.set(entry.dateKey, [entry]);
      }
    }
    return map;
  }, [allEntries]);

  const monthPrefix = `${viewYear}-${String(viewMonth + 1).padStart(2, '0')}`;

  const monthEntries = useMemo(() => {
    return allEntries
      .filter((e) => e.dateKey.startsWith(monthPrefix))
      .sort((a, b) => a.dateKey.localeCompare(b.dateKey));
  }, [allEntries, monthPrefix]);

  const displayedSideEntries = useMemo(() => {
    if (selectedDateKey) {
      return entriesByDate.get(selectedDateKey) || [];
    }
    return monthEntries;
  }, [selectedDateKey, entriesByDate, monthEntries]);

  const calendarCells = useMemo(() => {
    const firstDayWeekday = new Date(viewYear, viewMonth, 1).getDay();
    const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
    const cells: Array<{ day: number | null; dateKey: string | null }> = [];

    for (let i = 0; i < firstDayWeekday; i++) {
      cells.push({ day: null, dateKey: null });
    }
    for (let d = 1; d <= daysInMonth; d++) {
      const key = `${viewYear}-${String(viewMonth + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      cells.push({ day: d, dateKey: key });
    }
    while (cells.length % 7 !== 0) {
      cells.push({ day: null, dateKey: null });
    }
    return cells;
  }, [viewYear, viewMonth]);

  const goPrevMonth = () => {
    if (viewMonth === 0) {
      setViewYear((y) => y - 1);
      setViewMonth(11);
    } else {
      setViewMonth((m) => m - 1);
    }
    setSelectedDateKey(null);
  };

  const goNextMonth = () => {
    if (viewMonth === 11) {
      setViewYear((y) => y + 1);
      setViewMonth(0);
    } else {
      setViewMonth((m) => m + 1);
    }
    setSelectedDateKey(null);
  };

  const goToday = () => {
    setViewYear(today.getFullYear());
    setViewMonth(today.getMonth());
    setSelectedDateKey(todayKey);
  };

  return (
    <div className="relative min-h-screen flex flex-col text-slate-100">
      <DoomBlueprintBackdrop />

      <div className="relative z-10 max-w-7xl mx-auto w-full px-4 sm:px-6 lg:px-8 py-10 md:py-14 space-y-8 flex-1">
        {/* Hero */}
        <motion.div
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          className="rounded-3xl bg-[#071720]/85 backdrop-blur-sm border border-emerald-400/20 p-8 sm:p-10"
        >
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-6">
            <div className="max-w-2xl space-y-3">
              <p className="font-mono text-xs tracking-[0.3em] uppercase text-emerald-300/85">
                Academic & Campus Schedule
              </p>
              <h1 className="font-display text-3xl sm:text-5xl font-bold text-amber-50 tracking-tight [text-wrap:balance]">
                College Calendar
              </h1>
              <p className="text-slate-300/85 text-sm sm:text-base leading-relaxed">
                Track club events, college announcements, examination schedules, and campus holidays on one centralized calendar.
              </p>
            </div>

            <div className="flex flex-col sm:flex-row flex-wrap items-stretch sm:items-center gap-3">
              <select
                aria-label="Select Club"
                value={selectedClub}
                onChange={(e) => setSelectedClub(e.target.value)}
                className="px-4 py-2.5 bg-[#040f17] border border-emerald-400/25 rounded-xl text-xs font-mono font-semibold text-slate-100 focus:border-emerald-400/60 outline-none cursor-pointer"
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

              <div className="flex flex-wrap gap-1.5 bg-[#040f17] p-1.5 rounded-xl border border-emerald-400/20">
                {(
                  [
                    { id: 'all', label: 'All' },
                    { id: 'event', label: 'Events' },
                    { id: 'notice', label: 'Notices' },
                    { id: 'exam', label: 'Exams' },
                    { id: 'holiday', label: 'Holidays' },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setCategoryFilter(tab.id)}
                    className={`px-3.5 py-2 rounded-lg font-mono text-xs uppercase tracking-wider transition-colors ${
                      categoryFilter === tab.id
                        ? 'bg-emerald-400 text-[#041016] font-bold'
                        : 'text-slate-300 hover:text-amber-100'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </motion.div>

        {/* Main Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Calendar Board */}
          <div className="lg:col-span-8 bg-[#071720]/85 backdrop-blur-sm rounded-3xl border border-emerald-400/15 p-5 sm:p-8 space-y-6">
            {/* Month Controls */}
            <div className="flex items-center justify-between gap-4">
              <div>
                <h2 className="font-display text-2xl font-bold text-amber-50">
                  {MONTH_NAMES[viewMonth]} {viewYear}
                </h2>
                <p className="font-mono text-xs text-slate-400 mt-0.5 tabular-nums">
                  {monthEntries.length} scheduled item{monthEntries.length === 1 ? '' : 's'} this month
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={goToday}
                  className="px-3.5 py-2 font-mono text-xs uppercase tracking-wider text-emerald-200 bg-emerald-400/10 hover:bg-emerald-400/20 border border-emerald-400/25 rounded-lg transition-colors"
                >
                  Today
                </button>
                <button
                  type="button"
                  onClick={goPrevMonth}
                  aria-label="Previous month"
                  className="p-2 rounded-lg border border-emerald-400/20 text-slate-200 hover:bg-emerald-400/10 transition-colors"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={goNextMonth}
                  aria-label="Next month"
                  className="p-2 rounded-lg border border-emerald-400/20 text-slate-200 hover:bg-emerald-400/10 transition-colors"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Weekday Header */}
            <div className="grid grid-cols-7 gap-2 text-center">
              {WEEKDAYS.map((day) => (
                <div
                  key={day}
                  className="font-mono text-[11px] font-semibold text-slate-400 uppercase tracking-widest py-2"
                >
                  {day}
                </div>
              ))}
            </div>

            {/* Days Grid */}
            <div className="grid grid-cols-7 gap-1.5 sm:gap-2">
              {calendarCells.map((cell, idx) => {
                if (!cell.day || !cell.dateKey) {
                  return (
                    <div
                      key={`empty-${idx}`}
                      className="h-16 sm:h-24 rounded-xl bg-[#040f17]/40 border border-transparent"
                    />
                  );
                }

                const dayItems = entriesByDate.get(cell.dateKey) || [];
                const isToday = cell.dateKey === todayKey;
                const isSelected = cell.dateKey === selectedDateKey;

                return (
                  <button
                    key={cell.dateKey}
                    type="button"
                    onClick={() => setSelectedDateKey(isSelected ? null : cell.dateKey)}
                    className={`h-16 sm:h-24 p-2 rounded-xl border text-left flex flex-col justify-between transition-all ${
                      isSelected
                        ? 'border-emerald-400 bg-emerald-400/15 ring-1 ring-emerald-400/40'
                        : isToday
                        ? 'border-amber-300/50 bg-amber-300/10 hover:bg-amber-300/15'
                        : 'border-emerald-400/12 bg-[#040f17]/80 hover:border-emerald-400/35'
                    }`}
                  >
                    <span
                      className={`font-mono tabular-nums text-xs sm:text-sm font-bold w-7 h-7 flex items-center justify-center rounded-md ${
                        isToday
                          ? 'bg-emerald-400 text-[#041016]'
                          : isSelected
                          ? 'text-emerald-200'
                          : 'text-slate-200'
                      }`}
                    >
                      {cell.day}
                    </span>

                    {dayItems.length > 0 && (
                      <div className="space-y-1">
                        <div className="flex flex-wrap gap-1">
                          {dayItems.slice(0, 4).map((item) => (
                            <span
                              key={item.id}
                              className={`w-1.5 h-1.5 rounded-full ${CATEGORY_META[item.category].dot}`}
                              title={item.title}
                            />
                          ))}
                        </div>
                        <p className="hidden sm:block text-[10px] font-medium text-slate-300 truncate">
                          {dayItems[0].title}
                        </p>
                      </div>
                    )}
                  </button>
                );
              })}
            </div>

            {/* Legend */}
            <div className="flex flex-wrap items-center gap-5 pt-4 border-t border-emerald-400/15 font-mono text-[11px] uppercase tracking-wider text-slate-400">
              {(Object.keys(CATEGORY_META) as CalendarCategory[]).map((cat) => (
                <div key={cat} className="flex items-center gap-2">
                  <span className={`w-2 h-2 rounded-full ${CATEGORY_META[cat].dot}`} />
                  <span>{CATEGORY_META[cat].label}</span>
                </div>
              ))}
            </div>
          </div>

          {/* Right Panel: Selected Day or Full Month Agenda */}
          <div className="lg:col-span-4 bg-[#071720]/85 backdrop-blur-sm rounded-3xl border border-emerald-400/15 p-6 space-y-5">
            <div className="flex items-center justify-between gap-2 pb-4 border-b border-emerald-400/15">
              <div>
                <h3 className="font-display text-lg font-bold text-amber-50">
                  {selectedDateKey
                    ? new Date(`${selectedDateKey}T00:00:00`).toLocaleDateString(undefined, {
                        weekday: 'short',
                        month: 'short',
                        day: 'numeric',
                      })
                    : `${MONTH_NAMES[viewMonth]} Schedule`}
                </h3>
                <p className="text-xs text-slate-400">
                  {selectedDateKey ? 'Selected date agenda' : 'All items for this month'}
                </p>
              </div>
              {selectedDateKey && (
                <button
                  type="button"
                  onClick={() => setSelectedDateKey(null)}
                  className="font-mono text-[11px] uppercase tracking-wider text-emerald-300 hover:text-amber-200"
                >
                  Show Month
                </button>
              )}
            </div>

            {loading ? (
              <div className="py-12 flex justify-center">
                <div className="animate-spin rounded-full h-8 w-8 border-t-2 border-b-2 border-emerald-400" />
              </div>
            ) : displayedSideEntries.length === 0 ? (
              <div className="py-10 text-center space-y-2">
                <CalendarDays className="w-8 h-8 text-emerald-400/40 mx-auto" />
                <p className="text-sm font-semibold text-slate-200">No entries scheduled</p>
                <p className="text-xs text-slate-400">
                  Select another highlighted date or switch to full month view.
                </p>
              </div>
            ) : (
              <div className="space-y-3 max-h-[540px] overflow-y-auto pr-1">
                {displayedSideEntries.map((item) => {
                  const meta = CATEGORY_META[item.category];
                  const Icon = meta.icon;
                  return (
                    <div
                      key={item.id}
                      className="p-4 rounded-xl border border-emerald-400/15 bg-[#040f17]/85 hover:border-amber-300/35 transition-colors space-y-2"
                    >
                      <div className="flex items-center justify-between gap-2 font-mono text-[11px]">
                        <span className={`inline-flex items-center gap-1.5 font-semibold uppercase tracking-wider ${meta.text}`}>
                          <Icon className="w-3 h-3" />
                          {meta.label}
                        </span>
                        <span className="text-slate-500 tabular-nums">
                          {new Date(`${item.dateKey}T00:00:00`).toLocaleDateString(undefined, {
                            month: 'short',
                            day: 'numeric',
                          })}
                        </span>
                      </div>

                      <h4 className="font-bold text-amber-50 text-sm leading-snug">
                        {item.title}
                      </h4>
                      {item.description && (
                        <p className="text-xs text-slate-300/80 line-clamp-3 whitespace-pre-wrap leading-relaxed">
                          {item.description}
                        </p>
                      )}

                      <div className="flex items-center justify-between pt-2 text-xs">
                        <span className="font-mono text-[11px] uppercase tracking-wider text-slate-400">
                          {item.sourceLabel}
                        </span>
                        {item.clubName && (
                          <Link
                            to={`/clubs/${encodeURIComponent(item.clubName)}`}
                            className="font-mono text-[11px] uppercase tracking-wider text-emerald-300 hover:text-amber-200 inline-flex items-center gap-1"
                          >
                            Club <ArrowRight className="w-3 h-3" />
                          </Link>
                        )}
                        {item.externalLink && (
                          <a
                            href={item.externalLink}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="font-mono text-[11px] uppercase tracking-wider text-amber-200 hover:text-emerald-300 inline-flex items-center gap-1"
                          >
                            Open <ExternalLink className="w-3 h-3" />
                          </a>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>

      <div className="relative z-10">
        <Footer />
      </div>
    </div>
  );
}
