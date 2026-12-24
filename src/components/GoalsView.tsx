import { useState, type FormEvent } from 'react';
import { Check, Plus, Target, Trash2 } from 'lucide-react';
import type { Category, Goal, GoalHorizon } from '../types';
import {
  addDaysJalali,
  diffDaysJalali,
  formatJalaliShort,
  getTodayJalaliKey,
  toPersianDigits,
} from '../utils/jalali';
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

  // Create form state
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [horizon, setHorizon] = useState<GoalHorizon>('6m');
  const [deadlineJ, setDeadlineJ] = useState<string>(addDaysJalali(todayJ, 180));
  const [categoryId, setCategoryId] = useState<string>(categories[0]?.id ?? '');
  const [initialSubtasksText, setInitialSubtasksText] = useState('');

  // Per-goal new subtask input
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

  return (
    <div className="space-y-6">
      {/* Header & Filter Bar */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1 dark:bg-slate-800/80">
          <button
            type="button"
            onClick={() => setHorizonFilter('all')}
            className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              horizonFilter === 'all'
                ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-900 dark:text-slate-100'
                : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
            }`}
          >
            همه افق‌ها ({toPersianDigits(goals.length)})
          </button>
          {HORIZON_OPTIONS.map((opt) => (
            <button
              key={opt.value}
              type="button"
              onClick={() => setHorizonFilter(opt.value)}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                horizonFilter === opt.value
                  ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-900 dark:text-slate-100'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={() => setShowCreateForm((v) => !v)}
          className="flex items-center gap-1.5 rounded-lg bg-teal-600 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-teal-700 whitespace-nowrap shrink-0"
        >
          <Plus className="h-4 w-4" />
          <span>{showCreateForm ? 'بستن فرم' : 'تعریف هدف بلندمدت جدید'}</span>
        </button>
      </div>

      {/* Create Goal Form */}
      {showCreateForm && (
        <form
          onSubmit={(e) => void handleCreate(e)}
          className="space-y-4 rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900"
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
            <button
              type="button"
              onClick={() => setShowCreateForm(false)}
              className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-medium text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              انصراف
            </button>
            <button
              type="submit"
              className="rounded-lg bg-teal-600 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-700"
            >
              ذخیره هدف
            </button>
          </div>
        </form>
      )}

      {/* Goals Grid */}
      {filteredGoals.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-300 bg-white py-14 text-center dark:border-slate-700 dark:bg-slate-900">
          <Target className="mx-auto mb-3 h-8 w-8 text-slate-300 dark:text-slate-600" />
          <p className="text-sm font-medium text-slate-600 dark:text-slate-300">
            هدفی در این بازه ثبت نشده است.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
          {filteredGoals.map((goal) => {
            const total = goal.subtasks.length;
            const doneCount = goal.subtasks.filter((s) => s.done).length;
            const progress = total > 0 ? Math.round((doneCount / total) * 100) : 0;
            const daysLeft = diffDaysJalali(todayJ, goal.deadlineJ);
            const cat = goal.categoryId ? catMap.get(goal.categoryId) : undefined;
            const horizonLabel =
              HORIZON_OPTIONS.find((o) => o.value === goal.horizon)?.label ?? goal.horizon;

            return (
              <div
                key={goal.id}
                className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900"
              >
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                        <span className="font-semibold text-teal-700 dark:text-teal-400">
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
                      <button
                        type="button"
                        onClick={() => void onDeleteGoal(goal.id)}
                        title="حذف هدف"
                        className="rounded-md p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/40 dark:hover:text-rose-400"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>

                  {/* Progress */}
                  <div className="mt-4">
                    <div className="mb-1.5 flex items-center justify-between text-xs tabular-nums">
                      <span className="text-slate-500 dark:text-slate-400">
                        پیشرفت ({toPersianDigits(doneCount)} از {toPersianDigits(total)} زیرتسک)
                      </span>
                      <span className="font-bold text-slate-900 dark:text-slate-100">
                        {toPersianDigits(progress)}٪
                      </span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                      <div
                        className="h-full rounded-full bg-teal-600 transition-all duration-300 dark:bg-teal-500"
                        style={{ width: `${progress}%` }}
                      />
                    </div>
                  </div>

                  {/* Subtasks */}
                  <div className="mt-4 border-t border-slate-100 pt-3 dark:border-slate-800">
                    <ul className="space-y-2">
                      {goal.subtasks.map((st) => (
                        <li
                          key={st.id}
                          className="group flex items-center justify-between gap-2 text-sm"
                        >
                          <button
                            type="button"
                            onClick={() => void onToggleSubtask(st.id, !st.done)}
                            className="flex min-w-0 flex-1 items-center gap-2.5 text-right"
                          >
                            <span
                              className={`flex h-4.5 w-4.5 shrink-0 items-center justify-center rounded border transition-colors ${
                                st.done
                                  ? 'border-teal-600 bg-teal-600 text-white'
                                  : 'border-slate-300 bg-white dark:border-slate-600 dark:bg-slate-950'
                              }`}
                            >
                              {st.done && <Check className="h-3 w-3" />}
                            </span>
                            <span
                              className={
                                st.done
                                  ? 'text-slate-400 line-through dark:text-slate-500'
                                  : 'text-slate-800 dark:text-slate-200'
                              }
                            >
                              {st.title}
                            </span>
                          </button>
                          <button
                            type="button"
                            onClick={() => void onDeleteSubtask(st.id)}
                            className="rounded p-1 text-slate-400 opacity-0 hover:text-rose-600 group-hover:opacity-100 dark:hover:text-rose-400"
                            title="حذف زیرتسک"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>

                {/* Add Subtask Input */}
                <div className="mt-4 flex items-center gap-2 border-t border-slate-100 pt-3 dark:border-slate-800">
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
                    className="flex-1 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs text-slate-900 focus:border-teal-600 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  />
                  <button
                    type="button"
                    onClick={() => void handleAddSubtask(goal.id)}
                    className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
                  >
                    افزودن
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
