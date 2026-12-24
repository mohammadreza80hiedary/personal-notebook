import { useState, type FormEvent } from 'react';
import { Check, Clock, Dumbbell, Plus, Trash2 } from 'lucide-react';
import { AnimatePresence, motion } from 'framer-motion';
import type { Workout } from '../types';
import {
  buildJalaliWeek,
  formatJalaliDayMonth,
  getTodayJalaliKey,
  PERSIAN_WEEKDAYS,
  toPersianDigits,
} from '../utils/jalali';
import {
  EASE_OUT_EXPO,
  SPRING_SNAPPY,
  panelReveal,
  staggerContainer,
  staggerItem,
} from '../utils/motion';

interface WorkoutViewProps {
  workouts: Workout[];
  onCreateWorkout: (payload: {
    title: string;
    workoutType: string;
    durationMin: number;
    weekdays: number[];
    preferredTime: string;
    notes: string;
  }) => Promise<void>;
  onToggleWorkout: (id: string, dateJ: string) => Promise<void>;
  onDeleteWorkout: (id: string) => Promise<void>;
}

const WORKOUT_TYPES = ['بدنسازی', 'دویدن', 'شنا', 'یوگا و کششی', 'دوچرخه‌سواری', 'هوازی در خانه', 'کوهنوردی'];

export function WorkoutView({
  workouts,
  onCreateWorkout,
  onToggleWorkout,
  onDeleteWorkout,
}: WorkoutViewProps) {
  const todayJ = getTodayJalaliKey();
  const currentWeek = buildJalaliWeek(todayJ, todayJ);

  const [showForm, setShowForm] = useState(false);
  const [title, setTitle] = useState('');
  const [workoutType, setWorkoutType] = useState('بدنسازی');
  const [durationMin, setDurationMin] = useState(45);
  const [weekdays, setWeekdays] = useState<number[]>([0, 2, 4]);
  const [preferredTime, setPreferredTime] = useState('18:30');
  const [notes, setNotes] = useState('');
  const [pulsedSessionKey, setPulsedSessionKey] = useState<string | null>(null);

  const toggleWeekday = (idx: number) => {
    setWeekdays((prev) =>
      prev.includes(idx) ? prev.filter((d) => d !== idx) : [...prev, idx].sort((a, b) => a - b)
    );
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!title.trim() || weekdays.length === 0) return;
    await onCreateWorkout({
      title: title.trim(),
      workoutType,
      durationMin,
      weekdays,
      preferredTime,
      notes: notes.trim(),
    });
    setTitle('');
    setNotes('');
    setShowForm(false);
  };

  const handleToggleSession = (w: Workout, dateJ: string, currentlyDone: boolean) => {
    const key = `${w.id}:${dateJ}`;
    if (!currentlyDone) {
      setPulsedSessionKey(key);
      window.setTimeout(() => {
        setPulsedSessionKey((prev) => (prev === key ? null : prev));
      }, 560);
    }
    void onToggleWorkout(w.id, dateJ);
  };

  const weekDateSet = new Set(currentWeek.map((c) => c.dateJ));
  let plannedSessions = 0;
  let completedSessions = 0;
  let completedMinutes = 0;

  for (const w of workouts) {
    plannedSessions += w.weekdays.length;
    for (const d of w.completedDates) {
      if (weekDateSet.has(d)) {
        completedSessions += 1;
        completedMinutes += w.durationMin;
      }
    }
  }

  return (
    <div className="space-y-6">
      {/* Header & Summary Strip */}
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.32, ease: EASE_OUT_EXPO }}
        className="theme-surface flex flex-wrap items-center justify-between gap-4 rounded-xl border px-5 py-4"
      >
        <div className="flex flex-wrap items-center gap-6">
          <div className="flex items-center gap-2.5">
            <Dumbbell className="h-5 w-5 text-emerald-600 dark:text-emerald-400" />
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
                برنامه‌ریزی و تایم‌بندی ورزش
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                تقویم هفتگی تمرینات (شنبه تا جمعه)
              </p>
            </div>
          </div>

          <div className="flex items-center gap-6 border-r border-slate-200 pr-6 text-xs tabular-nums dark:border-slate-800">
            <div>
              <div className="text-slate-500 dark:text-slate-400">جلسات انجام‌شده این هفته</div>
              <motion.div
                key={completedSessions}
                initial={{ scale: 1.15, opacity: 0.7 }}
                animate={{ scale: 1, opacity: 1 }}
                transition={SPRING_SNAPPY}
                className="mt-0.5 text-base font-bold text-slate-900 dark:text-slate-100"
              >
                {toPersianDigits(completedSessions)} از {toPersianDigits(plannedSessions)} جلسه
              </motion.div>
            </div>
            <div>
              <div className="text-slate-500 dark:text-slate-400">مجموع زمان تمرین هفته</div>
              <motion.div
                key={completedMinutes}
                initial={{ scale: 1.15, opacity: 0.7 }}
                animate={{ scale: 1, opacity: 1 }}
                transition={SPRING_SNAPPY}
                className="mt-0.5 text-base font-bold text-emerald-700 dark:text-emerald-400"
              >
                {toPersianDigits(completedMinutes)} دقیقه
              </motion.div>
            </div>
          </div>
        </div>

        <motion.button
          type="button"
          whileHover={{ scale: 1.03, y: -1 }}
          whileTap={{ scale: 0.94 }}
          transition={SPRING_SNAPPY}
          onClick={() => setShowForm((v) => !v)}
          className="theme-accent-bg flex items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-semibold whitespace-nowrap shrink-0"
        >
          <Plus className="h-4 w-4" />
          <span>{showForm ? 'بستن فرم' : 'افزودن برنامه ورزشی'}</span>
        </motion.button>
      </motion.div>

      {/* Add Workout Form */}
      <AnimatePresence>
        {showForm && (
          <motion.form
            variants={panelReveal}
            initial="hidden"
            animate="visible"
            exit="exit"
            onSubmit={(e) => void handleSubmit(e)}
            className="theme-surface space-y-4 rounded-xl border p-5"
          >
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-medium text-slate-500">عنوان تمرین</label>
                <input
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="مثلاً: تمرین بالاتنه یا دویدن صبحگاهی"
                  className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-500">نوع تمرین</label>
                <select
                  value={workoutType}
                  onChange={(e) => setWorkoutType(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                >
                  {WORKOUT_TYPES.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-500">مدت (دقیقه)</label>
                  <input
                    type="number"
                    min={5}
                    max={300}
                    value={durationMin}
                    onChange={(e) => setDurationMin(Number(e.target.value))}
                    className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm tabular-nums text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-500">ساعت دلخواه</label>
                  <input
                    type="time"
                    value={preferredTime}
                    onChange={(e) => setPreferredTime(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 bg-slate-50 px-2 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  />
                </div>
              </div>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-500">
                روزهای هفته
              </label>
              <div className="flex flex-wrap gap-2">
                {PERSIAN_WEEKDAYS.map((day, idx) => {
                  const active = weekdays.includes(idx);
                  return (
                    <motion.button
                      key={day}
                      type="button"
                      whileHover={{ scale: 1.04 }}
                      whileTap={{ scale: 0.93 }}
                      transition={SPRING_SNAPPY}
                      onClick={() => toggleWeekday(idx)}
                      className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors ${
                        active
                          ? 'theme-accent-bg border-transparent'
                          : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-300'
                      }`}
                    >
                      {day}
                    </motion.button>
                  );
                })}
              </div>
            </div>

            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="توضیحات یا نکات تمرینی (اختیاری)"
              className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            />

            <div className="flex justify-end gap-2">
              <motion.button
                type="button"
                whileTap={{ scale: 0.94 }}
                onClick={() => setShowForm(false)}
                className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs text-slate-600 dark:border-slate-700 dark:text-slate-300"
              >
                انصراف
              </motion.button>
              <motion.button
                type="submit"
                whileHover={{ scale: 1.03 }}
                whileTap={{ scale: 0.94 }}
                transition={SPRING_SNAPPY}
                disabled={!title.trim() || weekdays.length === 0}
                className="theme-accent-bg rounded-lg px-4 py-1.5 text-xs font-semibold disabled:opacity-40"
              >
                ذخیره برنامه
              </motion.button>
            </div>
          </motion.form>
        )}
      </AnimatePresence>

      {/* 7-Day Weekly Schedule Grid with Staggered Entrance */}
      <motion.div
        variants={staggerContainer}
        initial="hidden"
        animate="visible"
        className="grid grid-cols-1 gap-3 md:grid-cols-7"
      >
        {currentWeek.map((dayCell) => {
          const dayWorkouts = workouts.filter((w) => w.weekdays.includes(dayCell.weekdayIndex));
          return (
            <motion.div
              key={dayCell.dateJ}
              variants={staggerItem}
              className={`theme-surface flex flex-col rounded-xl border p-3.5 ${
                dayCell.isToday
                  ? 'border-teal-600 dark:border-teal-500'
                  : dayCell.isFriday
                    ? 'border-rose-200/70 bg-rose-50/20 dark:border-rose-950/50 dark:bg-rose-950/10'
                    : ''
              }`}
            >
              <div className="mb-3 flex items-center justify-between border-b border-black/5 pb-2 dark:border-white/5">
                <span
                  className={`text-xs font-bold ${
                    dayCell.isToday
                      ? 'text-teal-700 dark:text-teal-400'
                      : dayCell.isFriday
                        ? 'text-rose-600 dark:text-rose-400'
                        : 'text-slate-800 dark:text-slate-200'
                  }`}
                >
                  {PERSIAN_WEEKDAYS[dayCell.weekdayIndex]}
                </span>
                <span className="text-[11px] text-slate-400 tabular-nums">
                  {formatJalaliDayMonth(dayCell.dateJ)}
                </span>
              </div>

              <div className="flex-1 space-y-2">
                {dayWorkouts.length === 0 ? (
                  <p className="py-4 text-center text-[11px] text-slate-400 dark:text-slate-500">
                    روز استراحت
                  </p>
                ) : (
                  dayWorkouts.map((w) => {
                    const done = w.completedDates.includes(dayCell.dateJ);
                    const isPulsing = pulsedSessionKey === `${w.id}:${dayCell.dateJ}`;
                    return (
                      <motion.button
                        key={w.id}
                        type="button"
                        whileHover={{ y: -2, scale: 1.02 }}
                        whileTap={{ scale: 0.95 }}
                        transition={SPRING_SNAPPY}
                        onClick={() => handleToggleSession(w, dayCell.dateJ, done)}
                        className={`flex w-full flex-col gap-1 rounded-lg border p-2.5 text-right transition-colors duration-300 ${
                          done
                            ? 'border-emerald-300 bg-emerald-50/75 dark:border-emerald-800 dark:bg-emerald-950/35'
                            : 'border-slate-200 bg-slate-50/60 hover:border-teal-500 dark:border-slate-800 dark:bg-slate-950/60'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-1.5">
                          <span
                            className={`text-xs font-semibold leading-snug transition-colors ${
                              done
                                ? 'text-emerald-800 line-through dark:text-emerald-300'
                                : 'text-slate-800 dark:text-slate-100'
                            }`}
                          >
                            {w.title}
                          </span>
                          <span
                            className={`relative mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded border transition-colors ${
                              done
                                ? 'border-emerald-600 bg-emerald-600 text-white'
                                : 'border-slate-300 bg-white dark:border-slate-600 dark:bg-slate-900'
                            }`}
                          >
                            {isPulsing && (
                              <span
                                aria-hidden="true"
                                className="check-ring-pulse pointer-events-none absolute inset-0 rounded border-2 border-emerald-500"
                              />
                            )}
                            <AnimatePresence initial={false}>
                              {done && (
                                <motion.span
                                  key="wk-chk"
                                  initial={{ scale: 0, rotate: -25 }}
                                  animate={{ scale: 1, rotate: 0 }}
                                  exit={{ scale: 0, opacity: 0 }}
                                  transition={SPRING_SNAPPY}
                                >
                                  <Check className="h-3 w-3" />
                                </motion.span>
                              )}
                            </AnimatePresence>
                          </span>
                        </div>
                        <div className="flex items-center gap-1.5 text-[11px] text-slate-500 tabular-nums dark:text-slate-400">
                          <span>{w.workoutType}</span>
                          <span aria-hidden="true">·</span>
                          <span>{toPersianDigits(w.durationMin)} دقیقه</span>
                        </div>
                        {w.preferredTime && (
                          <div className="flex items-center gap-1 text-[11px] text-slate-400 tabular-nums">
                            <Clock className="h-3 w-3" />
                            <span>{toPersianDigits(w.preferredTime)}</span>
                          </div>
                        )}
                      </motion.button>
                    );
                  })
                )}
              </div>
            </motion.div>
          );
        })}
      </motion.div>

      {/* All Defined Workout Programs Table */}
      <motion.div
        initial={{ opacity: 0, y: 14 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.34, delay: 0.14, ease: EASE_OUT_EXPO }}
        className="theme-surface rounded-xl border"
      >
        <div className="border-b border-black/5 px-5 py-3.5 dark:border-white/5">
          <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
            فهرست برنامه‌های تمرینی تعریف‌شده
          </h3>
        </div>
        <div className="divide-y divide-black/5 dark:divide-white/5">
          {workouts.map((w) => (
            <div
              key={w.id}
              className="flex flex-wrap items-center justify-between gap-4 px-5 py-3.5 text-sm transition-colors hover:bg-black/[0.015] dark:hover:bg-white/[0.02]"
            >
              <div>
                <div className="font-semibold text-slate-900 dark:text-slate-100">{w.title}</div>
                <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                  <span>{w.workoutType}</span>
                  <span aria-hidden="true">·</span>
                  <span className="tabular-nums">{toPersianDigits(w.durationMin)} دقیقه</span>
                  {w.preferredTime && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="tabular-nums">ساعت {toPersianDigits(w.preferredTime)}</span>
                    </>
                  )}
                  <span aria-hidden="true">·</span>
                  <span>
                    روزها: {w.weekdays.map((d) => PERSIAN_WEEKDAYS[d]).join('، ')}
                  </span>
                </div>
                {w.notes && <p className="mt-1 text-xs text-slate-400">{w.notes}</p>}
              </div>
              <motion.button
                type="button"
                whileHover={{ scale: 1.15 }}
                whileTap={{ scale: 0.85 }}
                transition={SPRING_SNAPPY}
                onClick={() => void onDeleteWorkout(w.id)}
                className="rounded-md p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/40 dark:hover:text-rose-400"
                title="حذف برنامه ورزشی"
              >
                <Trash2 className="h-4 w-4" />
              </motion.button>
            </div>
          ))}
          {workouts.length === 0 && (
            <p className="py-8 text-center text-xs text-slate-400">
              هنوز برنامه ورزشی ثبت نشده است.
            </p>
          )}
        </div>
      </motion.div>
    </div>
  );
}
