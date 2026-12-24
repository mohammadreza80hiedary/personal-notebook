import { useState, type FormEvent } from 'react';
import { Check, Plus, Target, Trash2 } from 'lucide-react';
import { AnimatePresence, motion } from 'framer-motion';
import type { Category, Goal, GoalHorizon } from '../types';
import {
  addDaysJalali,
  diffDaysJalali,
  formatJalaliShort,
  getTodayJalaliKey,
  toPersianDigits,
} from '../utils/jalali';
import {
  SPRING_GENTLE,
  SPRING_SNAPPY,
  panelReveal,
  staggerContainer,
  staggerItem,
} from '../utils/motion';
import { JalaliDatePicker } from './JalaliDatePicker';

interface GoalsViewProps {
  goals: Goal[];
  categories: Category[];
  onCreateGoal: (payload: {
    title: string;
    description: string;
    horizon: GoalHorizon;
    deadlineJ: string;
    categoryId: string | null;
    subtasks: string[];
  }) => Promise<void>;
  onDeleteGoal: (id: string) => Promise<void>;
  onAddSubtask: (goalId: string, title: string) => Promise<void>;
  onToggleSubtask: (subtaskId: string, done: boolean) => Promise<void>;
  onDeleteSubtask: (subtaskId: string) => Promise<void>;
}

const HORIZON_OPTIONS: Array<{ value: GoalHorizon; label: string; defaultDays: number }> = [
  { value: '6m', label: '۶ ماهه', defaultDays: 180 },
  { value: '1y', label: '۱ ساله', defaultDays: 365 },
  { value: '1.5y', label: '۱.۵ ساله', defaultDays: 545 },
];

export function GoalsView({
  goals,
  categories,
  onCreateGoal,
  onDeleteGoal,
  onAddSubtask,
  onToggleSubtask,
  onDeleteSubtask,
}: GoalsViewProps) {
  const todayJ = getTodayJalaliKey();
  const catMap = new Map(categories.map((c) => [c.id, c]));

  const [horizonFilter, setHorizonFilter] = useState<'all' | GoalHorizon>('all');
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [pulsedSubtaskId, setPulsedSubtaskId] = useState<string | null>(null);

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [horizon, setHorizon] = useState<GoalHorizon>('6m');
  const [deadlineJ, setDeadlineJ] = useState<string>(addDaysJalali(todayJ, 180));
  const [categoryId, setCategoryId] = useState<string>(categories[0]?.id ?? '');
  const [initialSubtasksText, setInitialSubtasksText] = useState('');

  const [subtaskDrafts, setSubtaskDrafts] = useState<Record<string, string>>({});

  const filteredGoals = goals.filter((g) =>
    horizonFilter === 'all' ? true : g.horizon === horizonFilter
  );

  const handleHorizonChange = (h: GoalHorizon) => {
    setHorizon(h);
    const opt = HORIZON_OPTIONS.find((o) => o.value === h);
    if (opt) setDeadlineJ(addDaysJalali(todayJ, opt.defaultDays));
  };

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !deadlineJ) return;
    const subtasks = initialSubtasksText
      .split('\n')
      .map((s) => s.trim())
      .filter(Boolean);

    await onCreateGoal({
      title: title.trim(),
      description: description.trim(),
      horizon,
      deadlineJ,
      categoryId: categoryId || null,
      subtasks,
    });

    setTitle('');
    setDescription('');
    setInitialSubtasksText('');
    setShowCreateForm(false);
  };

  const handleAddSubtask = async (goalId: string) => {
    const val = (subtaskDrafts[goalId] ?? '').trim();
    if (!val) return;
    await onAddSubtask(goalId, val);
    setSubtaskDrafts((prev) => ({ ...prev, [goalId]: '' }));
  };

  const handleToggleSubtaskClick = (subtaskId: string, currentlyDone: boolean) => {
    if (!currentlyDone) {
      setPulsedSubtaskId(subtaskId);
      window.setTimeout(() => {
        setPulsedSubtaskId((prev) => (prev === subtaskId ? null : prev));
      }, 560);
    }
    void onToggleSubtask(subtaskId, !currentlyDone);
  };

  return (
    <div className="space-y-6">
      {/* Header & Filter Bar */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1 dark:bg-slate-800/80">
          {([
            { value: 'all' as const, label: `همه افق‌ها (${toPersianDigits(goals.length)})` },
            ...HORIZON_OPTIONS.map((opt) => ({ value: opt.value, label: opt.label })),
          ]).map((tab) => {
            const active = horizonFilter === tab.value;
            return (
              <button
                key={tab.value}
                type="button"
                onClick={() => setHorizonFilter(tab.value)}
                className={`relative z-10 rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  active
                    ? 'text-slate-900 dark:text-slate-100'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="goals-horizon-filter-pill"
                    transition={SPRING_SNAPPY}
                    className="absolute inset-0 -z-10 rounded-md bg-white shadow-xs dark:bg-slate-900"
                  />
                )}
                {tab.label}
              </button>
            );
          })}
        </div>

        <motion.button
          type="button"
          whileHover={{ scale: 1.03, y: -1 }}
          whileTap={{ scale: 0.94 }}
          transition={SPRING_SNAPPY}
          onClick={() => setShowCreateForm((v) => !v)}
          className="theme-accent-bg flex items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-semibold whitespace-nowrap shrink-0"
        >
          <Plus className="h-4 w-4" />
          <span>{showCreateForm ? 'بستن فرم' : 'تعریف هدف بلندمدت جدید'}</span>
        </motion.button>
      </div>

      {/* Create Goal Form */}
      <AnimatePresence>
        {showCreateForm && (
          <motion.form
            variants={panelReveal}
            initial="hidden"
            animate="visible"
            exit="exit"
            onSubmit={(e) => void handleCreate(e)}
            className="theme-surface space-y-4 rounded-xl border p-6"
          >
            <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
              ثبت هدف بلندمدت جدید
            </h3>
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <div>
                <label className="mb-1.5 block text-xs font-medium text-slate-600 dark:text-slate-400">
                  عنوان هدف
                </label>
                <input
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="مثلاً: انتشار مقاله علمی یا راه‌اندازی کسب‌وکار مستقل"
                  className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 focus:border-teal-600 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-slate-600 dark:text-slate-400">
                    بازه زمانی (افق)
                  </label>
                  <select
                    value={horizon}
                    onChange={(e) => handleHorizonChange(e.target.value as GoalHorizon)}
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  >
                    {HORIZON_OPTIONS.map((o) => (
                      <option key={o.value} value={o.value}>
                        افق {o.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-slate-600 dark:text-slate-400">
                    دسته‌بندی
                  </label>
                  <select
                    value={categoryId}
                    onChange={(e) => setCategoryId(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  >
                    <option value="">بدون دسته</option>
                    {categories.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-medium text-slate-600 dark:text-slate-400">
                  تاریخ ددلاین شمسی
                </label>
                <JalaliDatePicker
                  value={deadlineJ}
                  onChange={(val) => val && setDeadlineJ(val)}
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-medium text-slate-600 dark:text-slate-400">
                  توضیحات کوتاه
                </label>
                <input
                  type="text"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="معیار موفقیت یا جزئیات مهم این هدف..."
                  className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 focus:border-teal-600 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
              </div>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-600 dark:text-slate-400">
                زیرتسک‌های اولیه (هر خط یک زیرتسک — نوار پیشرفت خودکار محاسبه می‌شود)
              </label>
              <textarea
                rows={3}
                value={initialSubtasksText}
                onChange={(e) => setInitialSubtasksText(e.target.value)}
                placeholder={'گام اول...\nگام دوم...\nگام سوم...'}
                className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 focus:border-teal-600 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
            </div>

            <div className="flex justify-end gap-2">
              <motion.button
                type="button"
                whileTap={{ scale: 0.94 }}
                onClick={() => setShowCreateForm(false)}
                className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-medium text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
              >
                انصراف
              </motion.button>
              <motion.button
                type="submit"
                whileHover={{ scale: 1.03 }}
                whileTap={{ scale: 0.94 }}
                transition={SPRING_SNAPPY}
                className="theme-accent-bg rounded-lg px-4 py-2 text-xs font-semibold"
              >
                ذخیره هدف
              </motion.button>
            </div>
          </motion.form>
        )}
      </AnimatePresence>

      {/* Goals Grid with Staggered Entrance */}
      {filteredGoals.length === 0 ? (
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          className="theme-surface rounded-xl border border-dashed py-14 text-center"
        >
          <Target className="mx-auto mb-3 h-8 w-8 text-slate-300 dark:text-slate-600" />
          <p className="text-sm font-medium text-slate-600 dark:text-slate-300">
            هدفی در این بازه ثبت نشده است.
          </p>
        </motion.div>
      ) : (
        <motion.div
          key={horizonFilter}
          variants={staggerContainer}
          initial="hidden"
          animate="visible"
          className="grid grid-cols-1 gap-5 lg:grid-cols-2"
        >
          {filteredGoals.map((goal) => {
            const total = goal.subtasks.length;
            const doneCount = goal.subtasks.filter((s) => s.done).length;
            const progress = total > 0 ? Math.round((doneCount / total) * 100) : 0;
            const daysLeft = diffDaysJalali(todayJ, goal.deadlineJ);
            const cat = goal.categoryId ? catMap.get(goal.categoryId) : undefined;
            const horizonLabel =
              HORIZON_OPTIONS.find((o) => o.value === goal.horizon)?.label ?? goal.horizon;

            return (
              <motion.div
                key={goal.id}
                layout
                variants={staggerItem}
                whileHover={{ y: -4, transition: SPRING_SNAPPY }}
                className="theme-surface flex flex-col justify-between rounded-xl border p-5 shadow-xs transition-shadow hover:shadow-md"
              >
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                        <span className="theme-accent-text font-semibold">
                          افق {horizonLabel}
                        </span>
                        {cat && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="inline-flex items-center gap-1">
                              <span
                                className="h-2 w-2 rounded-full"
                                style={{ backgroundColor: cat.color }}
                              />
                              {cat.name}
                            </span>
                          </>
                        )}
                        <span aria-hidden="true">·</span>
                        <span className="tabular-nums">
                          ددلاین: {formatJalaliShort(goal.deadlineJ)}
                        </span>
                      </div>
                      <h3 className="mt-1.5 text-base font-bold text-slate-900 dark:text-slate-100">
                        {goal.title}
                      </h3>
                      {goal.description && (
                        <p className="mt-1 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                          {goal.description}
                        </p>
                      )}
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <span
                        className={`text-xs font-semibold tabular-nums ${
                          daysLeft < 0
                            ? 'text-rose-600 dark:text-rose-400'
                            : daysLeft <= 30
                              ? 'text-amber-600 dark:text-amber-400'
                              : 'text-slate-600 dark:text-slate-300'
                        }`}
                      >
                        {daysLeft < 0
                          ? `${toPersianDigits(Math.abs(daysLeft))} روز گذشته`
                          : `${toPersianDigits(daysLeft)} روز مانده`}
                      </span>
                      <motion.button
                        type="button"
                        whileHover={{ scale: 1.15 }}
                        whileTap={{ scale: 0.85 }}
                        transition={SPRING_SNAPPY}
                        onClick={() => void onDeleteGoal(goal.id)}
                        title="حذف هدف"
                        className="rounded-md p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/40 dark:hover:text-rose-400"
                      >
                        <Trash2 className="h-4 w-4" />
                      </motion.button>
                    </div>
                  </div>

                  {/* Smooth Spring Progress */}
                  <div className="mt-4">
                    <div className="mb-1.5 flex items-center justify-between text-xs tabular-nums">
                      <span className="text-slate-500 dark:text-slate-400">
                        پیشرفت ({toPersianDigits(doneCount)} از {toPersianDigits(total)} زیرتسک)
                      </span>
                      <motion.span
                        key={progress}
                        initial={{ scale: 1.2, opacity: 0.7 }}
                        animate={{ scale: 1, opacity: 1 }}
                        transition={SPRING_SNAPPY}
                        className="font-bold text-slate-900 dark:text-slate-100"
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

                  {/* Subtasks */}
                  <div className="mt-4 border-t border-black/5 pt-3 dark:border-white/5">
                    <ul className="space-y-2">
                      {goal.subtasks.map((st) => {
                        const isPulsing = pulsedSubtaskId === st.id;
                        return (
                          <li
                            key={st.id}
                            className="group flex items-center justify-between gap-2 text-sm"
                          >
                            <button
                              type="button"
                              onClick={() => handleToggleSubtaskClick(st.id, st.done)}
                              className="flex min-w-0 flex-1 items-center gap-2.5 text-right"
                            >
                              <motion.span
                                whileHover={{ scale: 1.15 }}
                                whileTap={{ scale: 0.84 }}
                                transition={SPRING_SNAPPY}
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
                                    : 'border-slate-300 bg-white dark:border-slate-600 dark:bg-slate-950'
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
                                      key="goal-st-chk"
                                      initial={{ scale: 0, rotate: -25 }}
                                      animate={{ scale: 1, rotate: 0 }}
                                      exit={{ scale: 0, opacity: 0 }}
                                      transition={SPRING_SNAPPY}
                                    >
                                      <Check className="h-3 w-3" />
                                    </motion.span>
                                  )}
                                </AnimatePresence>
                              </motion.span>
                              <motion.span
                                animate={{ opacity: st.done ? 0.55 : 1 }}
                                transition={{ duration: 0.22 }}
                                className={
                                  st.done
                                    ? 'text-slate-400 line-through dark:text-slate-500'
                                    : 'text-slate-800 dark:text-slate-200'
                                }
                              >
                                {st.title}
                              </motion.span>
                            </button>
                            <motion.button
                              type="button"
                              whileHover={{ scale: 1.15 }}
                              whileTap={{ scale: 0.85 }}
                              transition={SPRING_SNAPPY}
                              onClick={() => void onDeleteSubtask(st.id)}
                              className="rounded p-1 text-slate-400 opacity-0 transition-opacity hover:text-rose-600 group-hover:opacity-100 dark:hover:text-rose-400"
                              title="حذف زیرتسک"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </motion.button>
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                </div>

                {/* Add Subtask Input */}
                <div className="mt-4 flex items-center gap-2 border-t border-black/5 pt-3 dark:border-white/5">
                  <input
                    type="text"
                    value={subtaskDrafts[goal.id] ?? ''}
                    onChange={(e) =>
                      setSubtaskDrafts((prev) => ({ ...prev, [goal.id]: e.target.value }))
                    }
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        void handleAddSubtask(goal.id);
                      }
                    }}
                    placeholder="افزودن زیرتسک جدید..."
                    className="theme-subtle flex-1 rounded-lg border border-slate-200/80 px-3 py-1.5 text-xs text-slate-900 focus:border-teal-600 focus:outline-none dark:border-slate-700 dark:text-slate-100"
                  />
                  <motion.button
                    type="button"
                    whileHover={{ scale: 1.04 }}
                    whileTap={{ scale: 0.94 }}
                    transition={SPRING_SNAPPY}
                    onClick={() => void handleAddSubtask(goal.id)}
                    className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
                  >
                    افزودن
                  </motion.button>
                </div>
              </motion.div>
            );
          })}
        </motion.div>
      )}
    </div>
  );
}
