import { useState, type FormEvent } from 'react';
import { Check, Plus, RefreshCw, Trash2 } from 'lucide-react';
import { AnimatePresence, motion } from 'framer-motion';
import type { Routine } from '../types';
import { getTodayJalaliKey, toPersianDigits } from '../utils/jalali';
import {
  EASE_OUT_EXPO,
  SPRING_SNAPPY,
  panelReveal,
  staggerContainer,
  staggerItem,
} from '../utils/motion';

interface MicroRoutinesPanelProps {
  routines: Routine[];
  onCreateRoutine: (title: string, timeHint: string) => Promise<void>;
  onToggleRoutine: (id: string, dateJ: string) => Promise<void>;
  onDeleteRoutine: (id: string) => Promise<void>;
}

export function MicroRoutinesPanel({
  routines,
  onCreateRoutine,
  onToggleRoutine,
  onDeleteRoutine,
}: MicroRoutinesPanelProps) {
  const todayJ = getTodayJalaliKey();
  const [adding, setAdding] = useState(false);
  const [title, setTitle] = useState('');
  const [timeHint, setTimeHint] = useState('');
  const [pulsedRoutineId, setPulsedRoutineId] = useState<string | null>(null);

  const completedTodayCount = routines.filter((r) => r.completedDates.includes(todayJ)).length;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    await onCreateRoutine(title.trim(), timeHint.trim());
    setTitle('');
    setTimeHint('');
    setAdding(false);
  };

  const handleToggle = (rt: Routine, doneToday: boolean) => {
    if (!doneToday) {
      setPulsedRoutineId(rt.id);
      window.setTimeout(() => {
        setPulsedRoutineId((prev) => (prev === rt.id ? null : prev));
      }, 560);
    }
    void onToggleRoutine(rt.id, todayJ);
  };

  return (
    <motion.section
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.36, delay: 0.16, ease: EASE_OUT_EXPO }}
      className="theme-surface rounded-xl border p-5"
    >
      <div className="mb-3.5 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <RefreshCw className="h-4 w-4 text-slate-500 dark:text-slate-400" />
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                روتین‌های کوچک و روزمره
              </h2>
              <span className="text-xs text-slate-400 tabular-nums dark:text-slate-500">
                {toPersianDigits(completedTodayCount)} از {toPersianDigits(routines.length)} امروز
              </span>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              جدا از پروژه‌های اصلی؛ هر روز صبح ریست می‌شوند و برچسب تأخیر نمی‌گیرند.
            </p>
          </div>
        </div>

        <motion.button
          type="button"
          whileHover={{ scale: 1.04, y: -1 }}
          whileTap={{ scale: 0.94 }}
          transition={SPRING_SNAPPY}
          onClick={() => setAdding((v) => !v)}
          className="flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
        >
          <Plus className="h-3.5 w-3.5" />
          <span>روتین جدید</span>
        </motion.button>
      </div>

      <AnimatePresence>
        {adding && (
          <motion.form
            variants={panelReveal}
            initial="hidden"
            animate="visible"
            exit="exit"
            onSubmit={(e) => void handleSubmit(e)}
            className="mb-4 flex flex-wrap items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 p-3 dark:border-slate-700 dark:bg-slate-950"
          >
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="مثلاً: رسیدگی به حیوان خانگی یا آبیاری گل‌ها..."
              autoFocus
              className="min-w-[200px] flex-1 rounded-md border border-slate-200 bg-white px-3 py-1.5 text-sm text-slate-900 focus:border-teal-600 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
            />
            <input
              type="text"
              value={timeHint}
              onChange={(e) => setTimeHint(e.target.value)}
              placeholder="زمان تقریبی (مثلاً صبح)"
              className="w-36 rounded-md border border-slate-200 bg-white px-3 py-1.5 text-sm text-slate-900 focus:border-teal-600 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
            />
            <motion.button
              type="submit"
              whileHover={{ scale: 1.04 }}
              whileTap={{ scale: 0.94 }}
              transition={SPRING_SNAPPY}
              disabled={!title.trim()}
              className="theme-accent-bg rounded-md px-3.5 py-1.5 text-xs font-semibold disabled:opacity-40 whitespace-nowrap shrink-0"
            >
              ثبت
            </motion.button>
          </motion.form>
        )}
      </AnimatePresence>

      {routines.length === 0 ? (
        <p className="py-3 text-center text-xs text-slate-400 dark:text-slate-500">
          هنوز روتین روزانه‌ای ثبت نشده است.
        </p>
      ) : (
        <motion.div
          variants={staggerContainer}
          initial="hidden"
          animate="visible"
          className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4"
        >
          {routines.map((rt) => {
            const doneToday = rt.completedDates.includes(todayJ);
            const isPulsing = pulsedRoutineId === rt.id;

            return (
              <motion.div
                key={rt.id}
                layout
                variants={staggerItem}
                whileHover={{ y: -3, scale: 1.015, transition: SPRING_SNAPPY }}
                whileTap={{ scale: 0.97, transition: SPRING_SNAPPY }}
                className={`group flex items-center justify-between gap-2 rounded-lg border px-3 py-2.5 transition-colors duration-300 ${
                  doneToday
                    ? 'border-emerald-200 bg-emerald-50/55 dark:border-emerald-900/50 dark:bg-emerald-950/25'
                    : 'border-slate-200 bg-slate-50/40 hover:border-slate-300 dark:border-slate-800 dark:bg-slate-950/40 dark:hover:border-slate-700'
                }`}
              >
                <button
                  type="button"
                  onClick={() => handleToggle(rt, doneToday)}
                  className="flex min-w-0 flex-1 items-center gap-2.5 text-right"
                >
                  <span
                    className={`relative flex h-4.5 w-4.5 shrink-0 items-center justify-center rounded-md border transition-colors duration-200 ${
                      doneToday
                        ? 'border-emerald-600 bg-emerald-600 text-white'
                        : 'border-slate-300 bg-white dark:border-slate-600 dark:bg-slate-900'
                    }`}
                  >
                    {isPulsing && (
                      <span
                        aria-hidden="true"
                        className="check-ring-pulse pointer-events-none absolute inset-0 rounded-md border-2 border-emerald-500"
                      />
                    )}
                    <AnimatePresence initial={false}>
                      {doneToday && (
                        <motion.span
                          key="rt-check"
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
                  <div className="min-w-0">
                    <motion.div
                      animate={{ opacity: doneToday ? 0.6 : 1 }}
                      transition={{ duration: 0.22 }}
                      className={`truncate text-xs font-medium transition-colors duration-200 ${
                        doneToday
                          ? 'text-slate-500 line-through dark:text-slate-400'
                          : 'text-slate-800 dark:text-slate-200'
                      }`}
                    >
                      {rt.title}
                    </motion.div>
                    {rt.timeHint && (
                      <div className="text-[11px] text-slate-400 dark:text-slate-500">
                        {rt.timeHint}
                      </div>
                    )}
                  </div>
                </button>
                <motion.button
                  type="button"
                  whileHover={{ scale: 1.15 }}
                  whileTap={{ scale: 0.85 }}
                  transition={SPRING_SNAPPY}
                  onClick={() => void onDeleteRoutine(rt.id)}
                  title="حذف روتین"
                  className="rounded p-1 text-slate-400 opacity-0 transition-opacity hover:text-rose-600 group-hover:opacity-100 dark:hover:text-rose-400"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </motion.button>
              </motion.div>
            );
          })}
        </motion.div>
      )}
    </motion.section>
  );
}
