import { useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight, FileText, Save } from 'lucide-react';
import type { Category, DayNote, Meeting, Task, Trip } from '../types';
import {
  addDaysJalali,
  buildJalaliMonthGrid,
  buildJalaliWeek,
  formatJalaliFull,
  formatJalaliShort,
  getTodayJalaliKey,
  JALALI_MONTHS,
  parseJalaliKey,
  PERSIAN_WEEKDAYS,
  toPersianDigits,
} from '../utils/jalali';

interface JalaliCalendarPanelProps {
  selectedDateJ: string;
  onSelectDate: (dateJ: string) => void;
  tasks: Task[];
  meetings: Meeting[];
  trips: Trip[];
  categories: Category[];
  dayNotes: Record<string, DayNote>;
  onSaveDayNote: (dateJ: string, content: string) => Promise<void>;
}

export function JalaliCalendarPanel({
  selectedDateJ,
  onSelectDate,
  tasks,
  meetings,
  trips,
  categories,
  dayNotes,
  onSaveDayNote,
}: JalaliCalendarPanelProps) {
  const todayJ = getTodayJalaliKey();
  const parsedSel = parseJalaliKey(selectedDateJ) ?? parseJalaliKey(todayJ)!;

  const [viewMode, setViewMode] = useState<'month' | 'week'>('month');
  const [viewYear, setViewYear] = useState(parsedSel.jy);
  const [viewMonth, setViewMonth] = useState(parsedSel.jm);
  const [noteDraft, setNoteDraft] = useState('');
  const [savingNote, setSavingNote] = useState(false);
  const [noteSavedFeedback, setNoteSavedFeedback] = useState(false);

  useEffect(() => {
    const p = parseJalaliKey(selectedDateJ);
    if (p) {
      setViewYear(p.jy);
      setViewMonth(p.jm);
    }
  }, [selectedDateJ]);

  useEffect(() => {
    setNoteDraft(dayNotes[selectedDateJ]?.content ?? '');
    setNoteSavedFeedback(false);
  }, [selectedDateJ, dayNotes]);

  const catColorMap = new Map(categories.map((c) => [c.id, c.color]));

  // Map date -> unique category colors + item counts
  const dayIndicators = new Map<string, { colors: string[]; count: number; hasTrip: boolean }>();
  const ensureDay = (d: string) => {
    let entry = dayIndicators.get(d);
    if (!entry) {
      entry = { colors: [], count: 0, hasTrip: false };
      dayIndicators.set(d, entry);
    }
    return entry;
  };

  for (const t of tasks) {
    if (!t.dueDateJ) continue;
    const entry = ensureDay(t.dueDateJ);
    entry.count += 1;
    const col = (t.categoryId && catColorMap.get(t.categoryId)) || '#64748B';
    if (!entry.colors.includes(col)) entry.colors.push(col);
  }
  for (const m of meetings) {
    const entry = ensureDay(m.dateJ);
    entry.count += 1;
    if (!entry.colors.includes('#0284C7')) entry.colors.push('#0284C7');
  }
  for (const tr of trips) {
    const entry = ensureDay(tr.departureDateJ);
    entry.hasTrip = true;
    if (!entry.colors.includes('#D97706')) entry.colors.push('#D97706');
  }

  const cells =
    viewMode === 'month'
      ? buildJalaliMonthGrid(viewYear, viewMonth, todayJ)
      : buildJalaliWeek(selectedDateJ, todayJ);

  const handlePrev = () => {
    if (viewMode === 'month') {
      if (viewMonth === 1) {
        setViewYear((y) => y - 1);
        setViewMonth(12);
      } else {
        setViewMonth((m) => m - 1);
      }
    } else {
      onSelectDate(addDaysJalali(selectedDateJ, -7));
    }
  };

  const handleNext = () => {
    if (viewMode === 'month') {
      if (viewMonth === 12) {
        setViewYear((y) => y + 1);
        setViewMonth(1);
      } else {
        setViewMonth((m) => m + 1);
      }
    } else {
      onSelectDate(addDaysJalali(selectedDateJ, 7));
    }
  };

  const handleSaveNote = async () => {
    setSavingNote(true);
    try {
      await onSaveDayNote(selectedDateJ, noteDraft);
      setNoteSavedFeedback(true);
      setTimeout(() => setNoteSavedFeedback(false), 1800);
    } finally {
      setSavingNote(false);
    }
  };

  const selectedDayMeetings = meetings.filter((m) => m.dateJ === selectedDateJ);
  const selectedDayTrips = trips.filter(
    (tr) => tr.departureDateJ === selectedDateJ || tr.prepDeadlineJ === selectedDateJ
  );

  return (
    <div className="theme-surface flex flex-col rounded-xl border">
      {/* Calendar Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-black/5 px-5 py-4 dark:border-white/5">
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={handlePrev}
              aria-label={viewMode === 'month' ? 'ماه قبل' : 'هفته قبل'}
              className="rounded-lg border border-slate-200 p-1.5 text-slate-600 transition-colors hover:bg-slate-50 hover:text-slate-900 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={handleNext}
              aria-label={viewMode === 'month' ? 'ماه بعد' : 'هفته بعد'}
              className="rounded-lg border border-slate-200 p-1.5 text-slate-600 transition-colors hover:bg-slate-50 hover:text-slate-900 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
          </div>
          <div>
            <h2 className="text-base font-bold text-slate-900 tabular-nums dark:text-slate-100">
              {JALALI_MONTHS[viewMonth - 1]} {toPersianDigits(viewYear)}
            </h2>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => onSelectDate(todayJ)}
            className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
          >
            برو به امروز
          </button>

          <div className="flex items-center rounded-lg bg-slate-100 p-0.5 dark:bg-slate-800">
            <button
              type="button"
              onClick={() => setViewMode('month')}
              className={`rounded-md px-3 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                viewMode === 'month'
                  ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-900 dark:text-slate-100'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
              }`}
            >
              ماهانه
            </button>
            <button
              type="button"
              onClick={() => setViewMode('week')}
              className={`rounded-md px-3 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                viewMode === 'week'
                  ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-900 dark:text-slate-100'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
              }`}
            >
              هفتگی
            </button>
          </div>
        </div>
      </div>

      {/* Calendar Grid */}
      <div className="p-4">
        <div className="mb-2 grid grid-cols-7 gap-1.5 text-center text-xs font-semibold text-slate-500 dark:text-slate-400">
          {PERSIAN_WEEKDAYS.map((dayName, idx) => (
            <div
              key={dayName}
              className={`py-1 ${idx === 6 ? 'text-rose-600 dark:text-rose-400' : ''}`}
            >
              {dayName}
            </div>
          ))}
        </div>

        <div className="grid grid-cols-7 gap-1.5">
          {cells.map((cell) => {
            const isSelected = cell.dateJ === selectedDateJ;
            const info = dayIndicators.get(cell.dateJ);
            const hasNote = Boolean(dayNotes[cell.dateJ]?.content?.trim());

            const dayTasks =
              viewMode === 'week' ? tasks.filter((t) => t.dueDateJ === cell.dateJ) : [];

            return (
              <button
                key={cell.dateJ}
                type="button"
                onClick={() => onSelectDate(cell.dateJ)}
                className={`group flex flex-col items-stretch rounded-lg border p-2 text-right transition-colors ${
                  viewMode === 'week' ? 'min-h-36 justify-between' : 'min-h-18 justify-between'
                } ${
                  isSelected
                    ? 'border-teal-600 bg-teal-50/70 dark:border-teal-500 dark:bg-teal-950/35'
                    : cell.isToday
                      ? 'border-teal-400/70 bg-white hover:bg-slate-50 dark:border-teal-600/60 dark:bg-slate-900 dark:hover:bg-slate-800/70'
                      : cell.isFriday
                        ? 'border-rose-100/90 bg-rose-50/30 hover:bg-rose-50/60 dark:border-rose-950/40 dark:bg-rose-950/15 dark:hover:bg-rose-950/30'
                        : 'border-slate-100 bg-white hover:border-slate-200 hover:bg-slate-50/70 dark:border-slate-800/80 dark:bg-slate-900 dark:hover:border-slate-700 dark:hover:bg-slate-800/50'
                } ${!cell.isCurrentMonth && viewMode === 'month' ? 'opacity-45' : ''}`}
              >
                <div className="flex items-center justify-between gap-1">
                  <span
                    className={`flex h-6 w-6 items-center justify-center rounded-md text-xs font-semibold tabular-nums ${
                      cell.isToday
                        ? 'bg-teal-600 text-white'
                        : cell.isFriday
                          ? 'text-rose-600 dark:text-rose-400'
                          : 'text-slate-800 dark:text-slate-200'
                    }`}
                  >
                    {toPersianDigits(cell.jd)}
                  </span>
                  {hasNote && (
                    <FileText className="h-3 w-3 text-slate-400 dark:text-slate-500" />
                  )}
                </div>

                {/* Weekly mode inline task preview */}
                {viewMode === 'week' && (
                  <div className="my-1.5 flex-1 space-y-1 overflow-hidden">
                    {dayTasks.slice(0, 3).map((t) => (
                      <div
                        key={t.id}
                        className={`truncate text-[11px] ${
                          t.done
                            ? 'text-slate-400 line-through dark:text-slate-500'
                            : 'text-slate-700 dark:text-slate-300'
                        }`}
                      >
                        {t.title}
                      </div>
                    ))}
                    {dayTasks.length > 3 && (
                      <div className="text-[10px] text-slate-400 tabular-nums">
                        +{toPersianDigits(dayTasks.length - 3)} مورد دیگر
                      </div>
                    )}
                  </div>
                )}

                {/* Colored category indicators */}
                <div className="flex items-center justify-between gap-1 pt-1">
                  <div className="flex flex-wrap items-center gap-1">
                    {info?.colors.slice(0, 4).map((color) => (
                      <span
                        key={color}
                        className="h-1.5 w-1.5 rounded-full"
                        style={{ backgroundColor: color }}
                      />
                    ))}
                  </div>
                  {info && info.count > 0 && (
                    <span className="text-[10px] font-medium text-slate-400 tabular-nums dark:text-slate-500">
                      {toPersianDigits(info.count)}
                    </span>
                  )}
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Selected Day Context & Daily Notes */}
      <div className="border-t border-slate-100 px-5 py-4 dark:border-slate-800">
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
              یادداشت و رویدادهای {formatJalaliFull(selectedDateJ)}
            </h3>
          </div>
          <div className="flex items-center gap-2">
            {noteSavedFeedback && (
              <span className="text-xs font-medium text-emerald-600 dark:text-emerald-400">
                ذخیره شد
              </span>
            )}
            <button
              type="button"
              onClick={handleSaveNote}
              disabled={savingNote}
              className="flex items-center gap-1.5 rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
            >
              <Save className="h-3.5 w-3.5" />
              <span>{savingNote ? 'در حال ذخیره...' : 'ذخیره یادداشت روز'}</span>
            </button>
          </div>
        </div>

        {(selectedDayMeetings.length > 0 || selectedDayTrips.length > 0) && (
          <div className="mb-3 space-y-1 text-xs text-slate-600 dark:text-slate-300">
            {selectedDayMeetings.map((m) => (
              <div key={m.id} className="flex items-center gap-2">
                <span className="font-semibold text-sky-700 dark:text-sky-400">جلسه:</span>
                <span>{m.title}</span>
                {m.timeStr && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="tabular-nums">{toPersianDigits(m.timeStr)}</span>
                  </>
                )}
                {m.peopleTags.length > 0 && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="text-slate-500 dark:text-slate-400">
                      {m.peopleTags.join('، ')}
                    </span>
                  </>
                )}
              </div>
            ))}
            {selectedDayTrips.map((tr) => (
              <div key={tr.id} className="flex items-center gap-2">
                <span className="font-semibold text-amber-700 dark:text-amber-400">
                  {tr.departureDateJ === selectedDateJ ? 'تاریخ حرکت سفر:' : 'ددلاین آماده‌سازی سفر:'}
                </span>
                <span>
                  {tr.title} ({tr.destination})
                </span>
                <span aria-hidden="true">·</span>
                <span className="tabular-nums text-slate-500">
                  {formatJalaliShort(tr.departureDateJ)}
                </span>
              </div>
            ))}
          </div>
        )}

        <textarea
          rows={2}
          value={noteDraft}
          onChange={(e) => setNoteDraft(e.target.value)}
          onBlur={() => {
            if (noteDraft !== (dayNotes[selectedDateJ]?.content ?? '')) {
              void handleSaveNote();
            }
          }}
          placeholder="یادداشت‌ها، تصمیم‌ها یا نکات مهم این روز را بنویسید..."
          className="w-full resize-none rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-800 placeholder:text-slate-400 focus:border-teal-600 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-teal-500"
        />
      </div>
    </div>
  );
}
