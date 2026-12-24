import { useState } from 'react';
import { Check, ChevronLeft, Crosshair, Edit3, Target } from 'lucide-react';
import { AnimatePresence, motion } from 'framer-motion';
import type { Category, Goal, Task } from '../types';
import {
  diffDaysJalali,
  formatJalaliShort,
  getTodayJalaliKey,
  toPersianDigits,
} from '../utils/jalali';
import {
  EASE_OUT_EXPO,
  SPRING_GENTLE,
  SPRING_SNAPPY,
  panelReveal,
  staggerContainer,
  staggerItem,
} from '../utils/motion';

interface HorizonBannerProps {
  goals: Goal[];
  categories: Category[];
  focusTask: Task | undefined;
  focusCustomText: string;
  onToggleSubtask: (subtaskId: string, done: boolean) => void;
  onToggleFocusTask: (task: Task) => void;
  onSaveFocusCustomText: (text: string) => void;
  onOpenGoalsTab: () => void;
}

const HORIZON_LABELS: Record<Goal['horizon'], string> = {
  '6m': 'افق ۶ ماهه',
  '1y': 'افق ۱ ساله',
  '1.5y': 'افق ۱.۵ ساله',
};

export function HorizonBanner({
  goals,
  categories,
  focusTask,
  focusCustomText,
  onToggleSubtask,
  onToggleFocusTask,
  onSaveFocusCustomText,
  onOpenGoalsTab,
}: HorizonBannerProps) {
  const todayJ = getTodayJalaliKey();
  const [editingFocus, setEditingFocus] = useState(false);
  const [draftFocus, setDraftFocus] = useState(focusCustomText);
  const [pulsedSubtaskId, setPulsedSubtaskId] = useState<string | null>(null);
  const [focusPulsed, setFocusPulsed] = useState(false);

  const catMap = new Map(categories.map((c) => [c.id, c]));

  const orderedGoals = [...goals].sort((a, b) => {
    const order = { '6m': 1, '1y': 2, '1.5y': 3 };
    return order[a.horizon] - order[b.horizon] || a.deadlineJ.localeCompare(b.deadlineJ);
  });
  const topGoals = orderedGoals.slice(0, 3);

  const handleSaveFocus = () => {
    onSaveFocusCustomText(draftFocus.trim());
    setEditingFocus(false);
  };

  const handleSubtaskClick = (subtaskId: string, currentlyDone: boolean) => {
    if (!currentlyDone) {
      setPulsedSubtaskId(subtaskId);
      window.setTimeout(() => {
        setPulsedSubtaskId((prev) => (prev === subtaskId ? null : prev));
      }, 560);
    }
    onToggleSubtask(subtaskId, !currentlyDone);
  };

  const handleFocusTaskClick = (task: Task) => {
    if (!task.done) {
      setFocusPulsed(true);
      window.setTimeout(() => setFocusPulsed(false), 560);
    }
    onToggleFocusTask(task);
  };

  return (
    <section className="space-y-4">
      {/* Focus Strip — ماموریت فعال امروز با نور محیطی ملایم و موج چشم‌نواز */}
      <motion.div
        initial={{ opacity: 0, y: 12, scale: 0.99 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.36, ease: EASE_OUT_EXPO }}
        whileHover={{ y: -2, transition: SPRING_SNAPPY }}
        className="theme-surface relative overflow-hidden rounded-xl border px-5 py-3.5"
      >
        {/* Ambient breathing edge glow */}
        <div
          aria-hidden="true"
          className="focus-glow-ring pointer-events-none absolute inset-0 rounded-xl"
        />
        {/* GPU-accelerated diagonal light wave */}
        <div
          aria-hidden="true"
          className="focus-wave-sheen pointer-events-none absolute inset-y-0 left-0 w-3/5"
        />

        <div className="relative z-10 flex flex-wrap items-center justify-between gap-4">
          <div className="flex min-w-0 flex-1 items-center gap-3">
            <motion.div
              animate={{ scale: [1, 1.08, 1] }}
              transition={{ duration: 3.6, repeat: Infinity, ease: 'easeInOut' }}
              className="theme-accent-soft flex h-9 w-9 shrink-0 items-center justify-center rounded-lg"
            >
              <Crosshair className="h-4.5 w-4.5" />
            </motion.div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                <span className="relative flex h-2 w-2 shrink-0 items-center justify-center">
                  <motion.span
                    animate={{ scale: [1, 1.9, 1], opacity: [0.7, 0, 0.7] }}
                    transition={{ duration: 2.6, repeat: Infinity, ease: 'easeInOut' }}
                    className="absolute inline-flex h-full w-full rounded-full"
                    style={{ backgroundColor: 'var(--accent)' }}
                  />
                  <span
                    className="relative inline-flex h-1.5 w-1.5 rounded-full"
                    style={{ backgroundColor: 'var(--accent)' }}
                  />
                </span>
                <span className="theme-accent-text font-semibold">ماموریت فعال امروز</span>
                {focusTask && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>متصل به تسک ستاره‌دار</span>
                  </>
                )}
              </div>

              <AnimatePresence mode="wait">
                {editingFocus ? (
                  <motion.div
                    key="focus-edit"
                    variants={panelReveal}
                    initial="hidden"
                    animate="visible"
                    exit="exit"
                    className="mt-1.5 flex items-center gap-2"
                  >
                    <input
                      type="text"
                      value={draftFocus}
                      onChange={(e) => setDraftFocus(e.target.value)}
                      onKeyDown={(e) => e.key === 'Enter' && handleSaveFocus()}
                      placeholder="مهم‌ترین کاری که امروز باید به سرانجام برسد..."
                      autoFocus
                      className="theme-subtle w-full max-w-xl rounded-md border border-slate-300 px-2.5 py-1 text-sm text-slate-900 focus:border-amber-500 focus:outline-none dark:border-slate-700 dark:text-slate-100"
                    />
                    <motion.button
                      type="button"
                      whileHover={{ scale: 1.03 }}
                      whileTap={{ scale: 0.94 }}
                      transition={SPRING_SNAPPY}
                      onClick={handleSaveFocus}
                      className="theme-accent-bg rounded-md px-3 py-1 text-xs font-medium whitespace-nowrap shrink-0"
                    >
                      ذخیره
                    </motion.button>
                    <motion.button
                      type="button"
                      whileTap={{ scale: 0.94 }}
                      onClick={() => setEditingFocus(false)}
                      className="rounded-md px-2 py-1 text-xs text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200 whitespace-nowrap shrink-0"
                    >
                      انصراف
                    </motion.button>
                  </motion.div>
                ) : (
                  <motion.p
                    key={`focus-text-${focusTask?.id ?? 'custom'}-${focusTask?.done ? '1' : '0'}`}
                    initial={{ opacity: 0, y: 4 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -4 }}
                    transition={{ duration: 0.22 }}
                    className={`mt-0.5 truncate text-sm font-semibold transition-colors duration-300 ${
                      focusTask?.done
                        ? 'text-emerald-600 line-through dark:text-emerald-400'
                        : 'text-slate-900 dark:text-slate-100'
                    }`}
                  >
                    {focusTask
                      ? focusTask.title
                      : focusCustomText ||
                        'هنوز ماموریت اصلی امروز مشخص نشده — یک تسک را ستاره‌دار کنید یا متن دلخواه بنویسید.'}
                  </motion.p>
                )}
              </AnimatePresence>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {focusTask && (
              <motion.button
                type="button"
                whileHover={{ scale: 1.04, y: -1 }}
                whileTap={{ scale: 0.93 }}
                transition={SPRING_SNAPPY}
                onClick={() => handleFocusTaskClick(focusTask)}
                className={`relative flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors duration-300 whitespace-nowrap shrink-0 ${
                  focusTask.done
                    ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                    : 'theme-subtle border-slate-300/60 text-slate-700 hover:border-amber-500 dark:border-slate-700 dark:text-slate-200'
                }`}
              >
                {focusPulsed && (
                  <span
                    aria-hidden="true"
                    className="check-ring-pulse pointer-events-none absolute inset-0 rounded-lg border-2 border-emerald-500"
                  />
                )}
                <motion.span
                  key={focusTask.done ? 'done' : 'todo'}
                  initial={{ scale: 0.5, rotate: -25 }}
                  animate={{ scale: 1, rotate: 0 }}
                  transition={SPRING_SNAPPY}
                >
                  <Check className="h-3.5 w-3.5" />
                </motion.span>
                <span>{focusTask.done ? 'انجام شد' : 'تکمیل ماموریت'}</span>
              </motion.button>
            )}
            {!focusTask && !editingFocus && (
              <motion.button
                type="button"
                whileHover={{ scale: 1.04, y: -1 }}
                whileTap={{ scale: 0.94 }}
                transition={SPRING_SNAPPY}
                onClick={() => {
                  setDraftFocus(focusCustomText);
                  setEditingFocus(true);
                }}
                className="flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-600 transition-colors hover:bg-black/5 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-white/5 whitespace-nowrap shrink-0"
              >
                <Edit3 className="h-3.5 w-3.5" />
                <span>ویرایش متن</span>
              </motion.button>
            )}
          </div>
        </div>
      </motion.div>

      {/* Long-Term Horizon Bar — اهداف بلندمدت تا ۱.۵ سال آینده */}
      <div>
        <div className="mb-2.5 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Target className="h-4 w-4 text-slate-500 dark:text-slate-400" />
            <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">
              افق بلندمدت (۶ ماهه تا ۱.۵ ساله)
            </h2>
            <span className="text-xs text-slate-400 tabular-nums dark:text-slate-500">
              {toPersianDigits(goals.length)} هدف فعال
            </span>
          </div>
          <motion.button
            type="button"
            whileHover={{ x: -2 }}
            whileTap={{ scale: 0.95 }}
            transition={SPRING_SNAPPY}
            onClick={onOpenGoalsTab}
            className="theme-accent-text flex items-center gap-1 text-xs font-medium transition-opacity hover:opacity-80 whitespace-nowrap shrink-0"
          >
            <span>مدیریت همه اهداف</span>
            <ChevronLeft className="h-3.5 w-3.5" />
          </motion.button>
        </div>

        {topGoals.length === 0 ? (
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            className="theme-surface flex items-center justify-between rounded-xl border border-dashed px-5 py-4 text-sm text-slate-500 dark:text-slate-400"
          >
            <span>هنوز هدف بلندمدتی ثبت نشده است.</span>
            <motion.button
              type="button"
              whileHover={{ scale: 1.04 }}
              whileTap={{ scale: 0.94 }}
              transition={SPRING_SNAPPY}
              onClick={onOpenGoalsTab}
              className="theme-accent-bg rounded-lg px-3 py-1.5 text-xs font-medium whitespace-nowrap shrink-0"
            >
              افزودن اولین هدف
            </motion.button>
          </motion.div>
        ) : (
          <motion.div
            variants={staggerContainer}
            initial="hidden"
            animate="visible"
            className="grid grid-cols-1 gap-4 lg:grid-cols-3"
          >
            {topGoals.map((goal) => {
              const total = goal.subtasks.length;
              const doneCount = goal.subtasks.filter((s) => s.done).length;
              const progress = total > 0 ? Math.round((doneCount / total) * 100) : 0;
              const daysLeft = diffDaysJalali(todayJ, goal.deadlineJ);
              const cat = goal.categoryId ? catMap.get(goal.categoryId) : undefined;

              return (
                <motion.div
                  key={goal.id}
                  variants={staggerItem}
                  whileHover={{ y: -4, scale: 1.01, transition: SPRING_SNAPPY }}
                  whileTap={{ scale: 0.99, transition: SPRING_SNAPPY }}
                  className="theme-surface flex flex-col justify-between rounded-xl border p-4 shadow-xs transition-shadow hover:shadow-md"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
                      <div className="flex items-center gap-1.5 truncate">
                        {cat && (
                          <span
                            className="inline-block h-2 w-2 shrink-0 rounded-full"
                            style={{ backgroundColor: cat.color }}
                          />
                        )}
                        <span className="font-medium text-slate-700 dark:text-slate-300">
                          {HORIZON_LABELS[goal.horizon]}
                        </span>
                        {cat && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="truncate">{cat.name}</span>
                          </>
                        )}
                      </div>
                      <span
                        className={`shrink-0 font-medium tabular-nums ${
                          daysLeft < 0
                            ? 'text-rose-500 dark:text-rose-400'
                            : daysLeft <= 30
                              ? 'text-amber-600 dark:text-amber-400'
                              : 'text-slate-500 dark:text-slate-400'
                        }`}
                      >
                        {daysLeft < 0
                          ? `${toPersianDigits(Math.abs(daysLeft))} روز گذشته`
                          : daysLeft === 0
                            ? 'ددلاین امروز'
                            : `${toPersianDigits(daysLeft)} روز مانده`}
                      </span>
                    </div>

                    <h3 className="mt-1.5 line-clamp-1 text-sm font-bold text-slate-900 dark:text-slate-100">
                      {goal.title}
                    </h3>

                    <div className="mt-1 text-xs text-slate-400 tabular-nums dark:text-slate-500">
                      ددلاین: {formatJalaliShort(goal.deadlineJ)}
                    </div>

                    {goal.subtasks.length > 0 && (
                      <ul className="mt-3 space-y-1.5 border-t border-black/5 pt-2.5 dark:border-white/5">
                        {goal.subtasks.slice(0, 3).map((st) => {
                          const isPulsing = pulsedSubtaskId === st.id;
                          return (
                            <li key={st.id} className="flex items-center gap-2">
                              <motion.button
                                type="button"
                                whileHover={{ scale: 1.12 }}
                                whileTap={{ scale: 0.84 }}
                                transition={SPRING_SNAPPY}
                                onClick={() => handleSubtaskClick(st.id, st.done)}
                                aria-label={st.title}
                                style={
                                  st.done
                                    ? {
                                        backgroundColor: 'var(--accent)',
                                        borderColor: 'var(--accent)',
                                      }
                                    : undefined
                                }
                                className={`relative flex h-4.5 w-4.5 shrink-0 items-center justify-center rounded border transition-colors duration-200 ${
                                  st.done
                                    ? 'text-white'
                                    : 'border-slate-300 bg-transparent hover:border-amber-500 dark:border-slate-600'
                                }`}
                              >
                                {isPulsing && (
                                  <span
                                    aria-hidden="true"
                                    className="check-ring-pulse pointer-events-none absolute inset-0 rounded border-2"
                                    style={{ borderColor: 'var(--accent)' }}
                                  />
                                )}
                                <AnimatePresence initial={false}>
                                  {st.done && (
                                    <motion.span
                                      key="check"
                                      initial={{ scale: 0, rotate: -25 }}
                                      animate={{ scale: 1, rotate: 0 }}
                                      exit={{ scale: 0, opacity: 0 }}
                                      transition={SPRING_SNAPPY}
                                    >
                                      <Check className="h-3 w-3" />
                                    </motion.span>
                                  )}
                                </AnimatePresence>
                              </motion.button>
                              <motion.span
                                animate={{
                                  opacity: st.done ? 0.55 : 1,
                                  x: st.done ? -2 : 0,
                                }}
                                transition={{ duration: 0.22 }}
                                className={`truncate text-xs transition-colors duration-200 ${
                                  st.done
                                    ? 'text-slate-400 line-through dark:text-slate-500'
                                    : 'text-slate-700 dark:text-slate-300'
                                }`}
                              >
                                {st.title}
                              </motion.span>
                            </li>
                          );
                        })}
                        {goal.subtasks.length > 3 && (
                          <li className="text-[11px] text-slate-400 tabular-nums dark:text-slate-500">
                            + {toPersianDigits(goal.subtasks.length - 3)} زیرتسک دیگر
                          </li>
                        )}
                      </ul>
                    )}
                  </div>

                  {/* Smooth spring progress bar */}
                  <div className="mt-3.5 pt-1">
                    <div className="mb-1 flex items-center justify-between text-xs tabular-nums">
                      <span className="text-slate-500 dark:text-slate-400">
                        {toPersianDigits(doneCount)} از {toPersianDigits(total)} زیرتسک
                      </span>
                      <motion.span
                        key={progress}
                        initial={{ scale: 1.18, opacity: 0.7 }}
                        animate={{ scale: 1, opacity: 1 }}
                        transition={SPRING_SNAPPY}
                        className="font-semibold text-slate-900 dark:text-slate-100"
                      >
                        {toPersianDigits(progress)}٪
                      </motion.span>
                    </div>
                    <div className="theme-subtle h-2 w-full overflow-hidden rounded-full">
                      <motion.div
                        initial={{ scaleX: 0 }}
                        animate={{ scaleX: progress / 100 }}
                        transition={SPRING_GENTLE}
                        style={{
                          backgroundColor: 'var(--accent)',
                          transformOrigin: 'right center',
                        }}
                        className="h-full w-full rounded-full"
                      />
                    </div>
                  </div>
                </motion.div>
              );
            })}
          </motion.div>
        )}
      </div>
    </section>
  );
}
