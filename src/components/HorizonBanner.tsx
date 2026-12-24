import { useState } from 'react';
import { Check, ChevronLeft, Crosshair, Edit3, Target } from 'lucide-react';
import { motion } from 'framer-motion';
import type { Category, Goal, Task } from '../types';
import {
  diffDaysJalali,
  formatJalaliShort,
  getTodayJalaliKey,
  toPersianDigits,
} from '../utils/jalali';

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

  return (
    <section className="space-y-4">
      {/* Focus Strip — ماموریت فعال امروز با افکت ظریف نور/موج */}
      <motion.div
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.26, ease: [0.16, 1, 0.3, 1] }}
        className="theme-surface relative overflow-hidden rounded-xl border px-5 py-3.5"
      >
        {/* Subtle GPU-accelerated light wave */}
        <div
          aria-hidden="true"
          className="focus-wave-sheen pointer-events-none absolute inset-y-0 left-0 w-1/2"
        />

        <div className="relative z-10 flex flex-wrap items-center justify-between gap-4">
          <div className="flex min-w-0 flex-1 items-center gap-3">
            <div className="theme-accent-soft flex h-8 w-8 shrink-0 items-center justify-center rounded-lg">
              <Crosshair className="h-4 w-4" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                <span className="theme-accent-text font-semibold">ماموریت فعال امروز</span>
                {focusTask && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>متصل به تسک ستاره‌دار</span>
                  </>
                )}
              </div>
              {editingFocus ? (
                <div className="mt-1 flex items-center gap-2">
                  <input
                    type="text"
                    value={draftFocus}
                    onChange={(e) => setDraftFocus(e.target.value)}
                    onKeyDown={(e) => e.key === 'Enter' && handleSaveFocus()}
                    placeholder="مهم‌ترین کاری که امروز باید به سرانجام برسد..."
                    autoFocus
                    className="theme-subtle w-full max-w-xl rounded-md border border-slate-300 px-2.5 py-1 text-sm text-slate-900 focus:border-amber-500 focus:outline-none dark:border-slate-700 dark:text-slate-100"
                  />
                  <button
                    type="button"
                    onClick={handleSaveFocus}
                    className="theme-accent-bg rounded-md px-3 py-1 text-xs font-medium whitespace-nowrap shrink-0"
                  >
                    ذخیره
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditingFocus(false)}
                    className="rounded-md px-2 py-1 text-xs text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200 whitespace-nowrap shrink-0"
                  >
                    انصراف
                  </button>
                </div>
              ) : (
                <p className="mt-0.5 truncate text-sm font-semibold text-slate-900 dark:text-slate-100">
                  {focusTask
                    ? focusTask.title
                    : focusCustomText ||
                      'هنوز ماموریت اصلی امروز مشخص نشده — یک تسک را ستاره‌دار کنید یا متن دلخواه بنویسید.'}
                </p>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {focusTask && (
              <button
                type="button"
                onClick={() => onToggleFocusTask(focusTask)}
                className={`flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition-transform active:scale-95 whitespace-nowrap shrink-0 ${
                  focusTask.done
                    ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                    : 'theme-subtle border-slate-300/60 text-slate-700 hover:border-amber-500 dark:border-slate-700 dark:text-slate-200'
                }`}
              >
                <Check className="h-3.5 w-3.5" />
                <span>{focusTask.done ? 'انجام شد' : 'تکمیل ماموریت'}</span>
              </button>
            )}
            {!focusTask && !editingFocus && (
              <button
                type="button"
                onClick={() => {
                  setDraftFocus(focusCustomText);
                  setEditingFocus(true);
                }}
                className="flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-600 transition-colors hover:bg-black/5 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-white/5 whitespace-nowrap shrink-0"
              >
                <Edit3 className="h-3.5 w-3.5" />
                <span>ویرایش متن</span>
              </button>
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
          <button
            type="button"
            onClick={onOpenGoalsTab}
            className="theme-accent-text flex items-center gap-1 text-xs font-medium transition-opacity hover:opacity-80 whitespace-nowrap shrink-0"
          >
            <span>مدیریت همه اهداف</span>
            <ChevronLeft className="h-3.5 w-3.5" />
          </button>
        </div>

        {topGoals.length === 0 ? (
          <div className="theme-surface flex items-center justify-between rounded-xl border border-dashed px-5 py-4 text-sm text-slate-500 dark:text-slate-400">
            <span>هنوز هدف بلندمدتی ثبت نشده است.</span>
            <button
              type="button"
              onClick={onOpenGoalsTab}
              className="theme-accent-bg rounded-lg px-3 py-1.5 text-xs font-medium whitespace-nowrap shrink-0"
            >
              افزودن اولین هدف
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
            {topGoals.map((goal, idx) => {
              const total = goal.subtasks.length;
              const doneCount = goal.subtasks.filter((s) => s.done).length;
              const progress = total > 0 ? Math.round((doneCount / total) * 100) : 0;
              const daysLeft = diffDaysJalali(todayJ, goal.deadlineJ);
              const cat = goal.categoryId ? catMap.get(goal.categoryId) : undefined;

              return (
                <motion.div
                  key={goal.id}
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{
                    duration: 0.28,
                    delay: idx * 0.05,
                    ease: [0.16, 1, 0.3, 1],
                  }}
                  whileHover={{ y: -2 }}
                  className="theme-surface flex flex-col justify-between rounded-xl border p-4 transition-colors"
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
                        {goal.subtasks.slice(0, 3).map((st) => (
                          <li key={st.id} className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => onToggleSubtask(st.id, !st.done)}
                              aria-label={st.title}
                              style={
                                st.done
                                  ? { backgroundColor: 'var(--accent)', borderColor: 'var(--accent)' }
                                  : undefined
                              }
                              className={`flex h-4 w-4 shrink-0 items-center justify-center rounded border transition-transform active:scale-90 ${
                                st.done
                                  ? 'text-white'
                                  : 'border-slate-300 bg-transparent dark:border-slate-600'
                              }`}
                            >
                              {st.done && <Check className="h-3 w-3" />}
                            </button>
                            <span
                              className={`truncate text-xs ${
                                st.done
                                  ? 'text-slate-400 line-through dark:text-slate-500'
                                  : 'text-slate-700 dark:text-slate-300'
                              }`}
                            >
                              {st.title}
                            </span>
                          </li>
                        ))}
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
                      <span className="font-semibold text-slate-900 dark:text-slate-100">
                        {toPersianDigits(progress)}٪
                      </span>
                    </div>
                    <div className="theme-subtle h-1.5 w-full overflow-hidden rounded-full">
                      <motion.div
                        initial={false}
                        animate={{ scaleX: progress / 100 }}
                        transition={{ type: 'spring', stiffness: 220, damping: 26 }}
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
          </div>
        )}
      </div>
    </section>
  );
}
