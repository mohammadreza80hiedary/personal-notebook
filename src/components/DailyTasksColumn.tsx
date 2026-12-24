import { useState, type FormEvent } from 'react';
import {
  ArrowLeftCircle,
  CalendarPlus,
  Check,
  Clock,
  Edit3,
  Plus,
  Star,
  Trash2,
  Users,
} from 'lucide-react';
import { AnimatePresence, motion } from 'framer-motion';
import type { Category, Priority, Task } from '../types';
import {
  addDaysJalali,
  diffDaysJalali,
  formatJalaliDayMonth,
  getTodayJalaliKey,
  toPersianDigits,
} from '../utils/jalali';
import { JalaliDatePicker } from './JalaliDatePicker';

interface DailyTasksColumnProps {
  selectedDateJ: string;
  tasks: Task[];
  categories: Category[];
  onCreateTask: (payload: {
    title: string;
    notes?: string;
    dueDateJ?: string | null;
    dueTime?: string | null;
    priority?: Priority;
    categoryId?: string | null;
    peopleTags?: string[];
  }) => Promise<void>;
  onUpdateTask: (
    id: string,
    patch: {
      title?: string;
      notes?: string;
      dueDateJ?: string | null;
      dueTime?: string | null;
      priority?: Priority;
      categoryId?: string | null;
      done?: boolean;
      completedAtJ?: string | null;
      peopleTags?: string[];
      isFocus?: boolean;
    }
  ) => Promise<void>;
  onDeleteTask: (id: string) => Promise<void>;
}

const PRIORITY_META: Record<Priority, { label: string; className: string }> = {
  high: { label: 'اولویت بالا', className: 'text-rose-500 dark:text-rose-400 font-semibold' },
  medium: { label: 'اولویت متوسط', className: 'text-amber-600 dark:text-amber-400 font-medium' },
  normal: { label: 'عادی', className: 'text-slate-500 dark:text-slate-400' },
};

export function DailyTasksColumn({
  selectedDateJ,
  tasks,
  categories,
  onCreateTask,
  onUpdateTask,
  onDeleteTask,
}: DailyTasksColumnProps) {
  const todayJ = getTodayJalaliKey();
  const isTodaySelected = selectedDateJ === todayJ;
  const catMap = new Map(categories.map((c) => [c.id, c]));

  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [newTitle, setNewTitle] = useState('');
  const [newPriority, setNewPriority] = useState<Priority>('normal');
  const [newCategoryId, setNewCategoryId] = useState<string>(categories[0]?.id ?? '');
  const [newTime, setNewTime] = useState('');
  const [newPeople, setNewPeople] = useState('');
  const [unscheduledMode, setUnscheduledMode] = useState(false);
  const [showAdvancedAdd, setShowAdvancedAdd] = useState(false);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editPriority, setEditPriority] = useState<Priority>('normal');
  const [editCategoryId, setEditCategoryId] = useState<string>('');
  const [editDateJ, setEditDateJ] = useState<string | null>(null);

  const filteredByCategory = tasks.filter((t) =>
    categoryFilter === 'all' ? true : t.categoryId === categoryFilter
  );

  const selectedDayActive = filteredByCategory
    .filter((t) => !t.done && t.dueDateJ === selectedDateJ)
    .sort((a, b) => {
      const pOrder = { high: 0, medium: 1, normal: 2 };
      return pOrder[a.priority] - pOrder[b.priority];
    });

  const completedForDay = filteredByCategory.filter(
    (t) => t.done && (t.completedAtJ === selectedDateJ || t.dueDateJ === selectedDateJ)
  );

  const overdueTasks = filteredByCategory
    .filter((t) => !t.done && t.dueDateJ !== null && t.dueDateJ < todayJ)
    .sort((a, b) => (a.dueDateJ ?? '').localeCompare(b.dueDateJ ?? ''));

  const backlogTasks = filteredByCategory.filter((t) => !t.done && t.dueDateJ === null);

  const handleAdd = async (e: FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim()) return;
    const peopleTags = newPeople
      .split(/[،,]/)
      .map((s) => s.trim())
      .filter(Boolean);

    await onCreateTask({
      title: newTitle.trim(),
      dueDateJ: unscheduledMode ? null : selectedDateJ,
      dueTime: newTime.trim() || null,
      priority: newPriority,
      categoryId: newCategoryId || null,
      peopleTags,
    });
    setNewTitle('');
    setNewTime('');
    setNewPeople('');
    setUnscheduledMode(false);
    setShowAdvancedAdd(false);
  };

  const startEditing = (t: Task) => {
    setEditingId(t.id);
    setEditTitle(t.title);
    setEditPriority(t.priority);
    setEditCategoryId(t.categoryId ?? '');
    setEditDateJ(t.dueDateJ);
  };

  const saveEdit = async (id: string) => {
    if (!editTitle.trim()) return;
    await onUpdateTask(id, {
      title: editTitle.trim(),
      priority: editPriority,
      categoryId: editCategoryId || null,
      dueDateJ: editDateJ,
    });
    setEditingId(null);
  };

  const handleToggleDone = async (t: Task) => {
    await onUpdateTask(t.id, {
      done: !t.done,
      completedAtJ: !t.done ? todayJ : null,
    });
  };

  const handlePostponeTomorrow = async (t: Task) => {
    const base = t.dueDateJ && t.dueDateJ >= todayJ ? t.dueDateJ : todayJ;
    await onUpdateTask(t.id, {
      dueDateJ: addDaysJalali(base, 1),
    });
  };

  const renderTaskRow = (t: Task, mode: 'active' | 'done' | 'overdue' | 'backlog') => {
    const cat = t.categoryId ? catMap.get(t.categoryId) : undefined;
    const isEditing = editingId === t.id;

    if (isEditing) {
      return (
        <motion.div
          key={t.id}
          layout
          initial={{ opacity: 0, scale: 0.98 }}
          animate={{ opacity: 1, scale: 1 }}
          className="theme-subtle my-1 space-y-2.5 rounded-lg border border-amber-500/50 p-3"
        >
          <input
            type="text"
            value={editTitle}
            onChange={(e) => setEditTitle(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && void saveEdit(t.id)}
            autoFocus
            className="w-full rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-sm text-slate-900 focus:border-amber-500 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
          />
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={editPriority}
              onChange={(e) => setEditPriority(e.target.value as Priority)}
              className="rounded-md border border-slate-200 bg-white px-2 py-1 text-xs text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
            >
              <option value="high">اولویت بالا</option>
              <option value="medium">اولویت متوسط</option>
              <option value="normal">عادی</option>
            </select>
            <select
              value={editCategoryId}
              onChange={(e) => setEditCategoryId(e.target.value)}
              className="rounded-md border border-slate-200 bg-white px-2 py-1 text-xs text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
            >
              <option value="">بدون دسته</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
            <div className="w-40">
              <JalaliDatePicker
                value={editDateJ}
                onChange={setEditDateJ}
                allowClear
                placeholder="بدون تاریخ"
              />
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setEditingId(null)}
              className="rounded-md px-2.5 py-1 text-xs text-slate-500 hover:text-slate-800 dark:text-slate-400"
            >
              انصراف
            </button>
            <button
              type="button"
              onClick={() => void saveEdit(t.id)}
              className="theme-accent-bg rounded-md px-3 py-1 text-xs font-medium"
            >
              ذخیره
            </button>
          </div>
        </motion.div>
      );
    }

    const daysLate =
      mode === 'overdue' && t.dueDateJ ? Math.abs(diffDaysJalali(t.dueDateJ, todayJ)) : 0;

    return (
      <motion.div
        key={t.id}
        layout
        initial={{ opacity: 0, y: 6 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, x: 14, transition: { duration: 0.16 } }}
        transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
        className="group flex items-start gap-2.5 border-b border-black/5 py-2.5 last:border-b-0 dark:border-white/5"
      >
        <button
          type="button"
          onClick={() => void handleToggleDone(t)}
          aria-label={t.done ? 'برگرداندن به انجام‌نشده' : 'علامت زدن به عنوان انجام‌شده'}
          className={`mt-0.5 flex h-4.5 w-4.5 shrink-0 items-center justify-center rounded border transition-transform active:scale-90 ${
            t.done
              ? 'border-emerald-600 bg-emerald-600 text-white'
              : 'border-slate-300 bg-transparent hover:border-amber-500 dark:border-slate-600'
          }`}
        >
          {t.done && <Check className="h-3 w-3" />}
        </button>

        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-2">
            <span
              className={`text-sm leading-snug ${
                t.done
                  ? 'text-slate-400 line-through dark:text-slate-500'
                  : 'font-medium text-slate-800 dark:text-slate-100'
              }`}
            >
              {t.title}
            </span>
          </div>

          <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500 dark:text-slate-400">
            {cat && (
              <span className="inline-flex items-center gap-1">
                <span
                  className="inline-block h-1.5 w-1.5 rounded-full"
                  style={{ backgroundColor: cat.color }}
                />
                <span>{cat.name}</span>
              </span>
            )}
            {cat && <span aria-hidden="true">·</span>}
            <span className={PRIORITY_META[t.priority].className}>
              {PRIORITY_META[t.priority].label}
            </span>
            {t.dueTime && (
              <>
                <span aria-hidden="true">·</span>
                <span className="inline-flex items-center gap-1 tabular-nums">
                  <Clock className="h-3 w-3" />
                  {toPersianDigits(t.dueTime)}
                </span>
              </>
            )}
            {mode === 'overdue' && t.dueDateJ && (
              <>
                <span aria-hidden="true">·</span>
                <span className="font-medium text-rose-500 tabular-nums dark:text-rose-400">
                  {toPersianDigits(daysLate)} روز تأخیر ({formatJalaliDayMonth(t.dueDateJ)})
                </span>
              </>
            )}
            {t.peopleTags.length > 0 && (
              <>
                <span aria-hidden="true">·</span>
                <span className="inline-flex items-center gap-1">
                  <Users className="h-3 w-3" />
                  {t.peopleTags.join('، ')}
                </span>
              </>
            )}
          </div>
        </div>

        <div className="flex items-center gap-0.5 opacity-80 transition-opacity group-hover:opacity-100 shrink-0">
          {!t.done && (
            <button
              type="button"
              onClick={() => void onUpdateTask(t.id, { isFocus: !t.isFocus })}
              title={t.isFocus ? 'برداشتن از ماموریت امروز' : 'تنظیم به عنوان ماموریت فعال امروز'}
              className={`rounded-md p-1 transition-colors ${
                t.isFocus
                  ? 'text-amber-500'
                  : 'text-slate-400 hover:bg-black/5 hover:text-amber-500 dark:hover:bg-white/10'
              }`}
            >
              <Star className={`h-3.5 w-3.5 ${t.isFocus ? 'fill-amber-500' : ''}`} />
            </button>
          )}
          {mode === 'active' && (
            <button
              type="button"
              onClick={() => void handlePostponeTomorrow(t)}
              title="انتقال به فردا (Postpone)"
              className="rounded-md p-1 text-slate-400 transition-colors hover:bg-black/5 hover:text-amber-600 dark:hover:bg-white/10 dark:hover:text-amber-400"
            >
              <ArrowLeftCircle className="h-3.5 w-3.5" />
            </button>
          )}
          {(mode === 'overdue' || mode === 'backlog') && (
            <button
              type="button"
              onClick={() => void onUpdateTask(t.id, { dueDateJ: selectedDateJ })}
              title={`انتقال به ${isTodaySelected ? 'امروز' : formatJalaliDayMonth(selectedDateJ)}`}
              className="rounded-md p-1 text-slate-400 transition-colors hover:bg-black/5 hover:text-amber-600 dark:hover:bg-white/10 dark:hover:text-amber-400"
            >
              <CalendarPlus className="h-3.5 w-3.5" />
            </button>
          )}
          <button
            type="button"
            onClick={() => startEditing(t)}
            title="ویرایش سریع"
            className="rounded-md p-1 text-slate-400 transition-colors hover:bg-black/5 hover:text-slate-700 dark:hover:bg-white/10 dark:hover:text-slate-200"
          >
            <Edit3 className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => void onDeleteTask(t.id)}
            title="حذف"
            className="rounded-md p-1 text-slate-400 transition-colors hover:bg-rose-500/10 hover:text-rose-500"
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>
        </div>
      </motion.div>
    );
  };

  return (
    <div className="theme-surface flex flex-col rounded-xl border">
      <div className="border-b border-black/5 px-5 py-4 dark:border-white/5">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
              {isTodaySelected
                ? 'کارهای امروز'
                : `کارهای ${formatJalaliDayMonth(selectedDateJ)}`}
            </h2>
            <p className="mt-0.5 text-xs text-slate-500 tabular-nums dark:text-slate-400">
              {toPersianDigits(selectedDayActive.length)} کار باقی‌مانده ·{' '}
              {toPersianDigits(completedForDay.length)} انجام‌شده
            </p>
          </div>
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-1">
          <button
            type="button"
            onClick={() => setCategoryFilter('all')}
            className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              categoryFilter === 'all'
                ? 'theme-accent-bg'
                : 'text-slate-600 hover:bg-black/5 dark:text-slate-400 dark:hover:bg-white/5'
            }`}
          >
            همه
          </button>
          {categories.map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => setCategoryFilter(cat.id)}
              className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                categoryFilter === cat.id
                  ? 'theme-accent-bg'
                  : 'text-slate-600 hover:bg-black/5 dark:text-slate-400 dark:hover:bg-white/5'
              }`}
            >
              <span
                className="h-1.5 w-1.5 rounded-full"
                style={{ backgroundColor: cat.color }}
              />
              <span>{cat.name}</span>
            </button>
          ))}
        </div>
      </div>

      {/* Quick Add Form */}
      <form
        onSubmit={(e) => void handleAdd(e)}
        className="border-b border-black/5 px-5 py-3.5 dark:border-white/5"
      >
        <div className="flex items-center gap-2">
          <input
            type="text"
            value={newTitle}
            onChange={(e) => setNewTitle(e.target.value)}
            placeholder="افزودن کار جدید (بدون نیاز به ساعت)..."
            className="theme-subtle flex-1 rounded-lg border border-slate-200/80 px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-amber-500 focus:outline-none dark:border-slate-700 dark:text-slate-100 dark:placeholder:text-slate-500"
          />
          <button
            type="submit"
            disabled={!newTitle.trim()}
            className="theme-accent-bg flex items-center gap-1 rounded-lg px-3.5 py-2 text-xs font-semibold transition-transform active:scale-95 disabled:opacity-40 whitespace-nowrap shrink-0"
          >
            <Plus className="h-4 w-4" />
            <span>افزودن</span>
          </button>
        </div>

        <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={newPriority}
              onChange={(e) => setNewPriority(e.target.value as Priority)}
              className="theme-subtle rounded-md border border-slate-200/80 px-2 py-1 text-xs text-slate-700 dark:border-slate-700 dark:text-slate-300"
            >
              <option value="normal">اولویت عادی</option>
              <option value="medium">اولویت متوسط</option>
              <option value="high">اولویت بالا</option>
            </select>
            <select
              value={newCategoryId}
              onChange={(e) => setNewCategoryId(e.target.value)}
              className="theme-subtle rounded-md border border-slate-200/80 px-2 py-1 text-xs text-slate-700 dark:border-slate-700 dark:text-slate-300"
            >
              <option value="">بدون دسته</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
            <label className="inline-flex cursor-pointer items-center gap-1.5 text-slate-500 dark:text-slate-400">
              <input
                type="checkbox"
                checked={unscheduledMode}
                onChange={(e) => setUnscheduledMode(e.target.checked)}
                className="rounded border-slate-300"
              />
              <span>بدون تاریخ (معلق)</span>
            </label>
          </div>
          <button
            type="button"
            onClick={() => setShowAdvancedAdd((v) => !v)}
            className="theme-accent-text text-xs hover:underline"
          >
            {showAdvancedAdd ? 'بستن جزئیات' : 'ساعت / افراد'}
          </button>
        </div>

        {showAdvancedAdd && (
          <div className="mt-2.5 grid grid-cols-2 gap-2">
            <input
              type="time"
              value={newTime}
              onChange={(e) => setNewTime(e.target.value)}
              className="theme-subtle rounded-md border border-slate-200/80 px-2.5 py-1.5 text-xs text-slate-700 dark:border-slate-700 dark:text-slate-200"
            />
            <input
              type="text"
              value={newPeople}
              onChange={(e) => setNewPeople(e.target.value)}
              placeholder="افراد مرتبط (مثلاً: سارا، تیم فنی)"
              className="theme-subtle rounded-md border border-slate-200/80 px-2.5 py-1.5 text-xs text-slate-700 placeholder:text-slate-400 dark:border-slate-700 dark:text-slate-200"
            />
          </div>
        )}
      </form>

      {/* Animated Task Lists */}
      <div className="divide-y divide-black/5 px-5 dark:divide-white/5">
        <div className="py-3">
          {selectedDayActive.length === 0 ? (
            <p className="py-4 text-center text-xs text-slate-400 dark:text-slate-500">
              برای این روز کار انجام‌نشده‌ای باقی نمانده است.
            </p>
          ) : (
            <AnimatePresence initial={false}>
              {selectedDayActive.map((t) => renderTaskRow(t, 'active'))}
            </AnimatePresence>
          )}
        </div>

        <div className="py-3.5">
          <div className="mb-1.5 flex items-center justify-between text-xs">
            <span className="font-semibold text-emerald-600 dark:text-emerald-400">
              کارهای انجام‌شده {isTodaySelected ? 'امروز' : 'این روز'}
            </span>
            <span className="text-slate-400 tabular-nums dark:text-slate-500">
              {toPersianDigits(completedForDay.length)} مورد
            </span>
          </div>
          {completedForDay.length === 0 ? (
            <p className="py-2 text-xs text-slate-400 dark:text-slate-500">
              با تیک زدن کارها، لیست پیشرفت امروز اینجا نمایش داده می‌شود.
            </p>
          ) : (
            <AnimatePresence initial={false}>
              {completedForDay.map((t) => renderTaskRow(t, 'done'))}
            </AnimatePresence>
          )}
        </div>

        <div className="py-3.5">
          <div className="mb-1.5 flex items-center justify-between text-xs">
            <span className="font-semibold text-rose-600 dark:text-rose-400">
              تأخیر خورده‌ها و معلق‌ها
            </span>
            <span className="text-slate-400 tabular-nums dark:text-slate-500">
              {toPersianDigits(overdueTasks.length + backlogTasks.length)} مورد
            </span>
          </div>

          {overdueTasks.length === 0 && backlogTasks.length === 0 ? (
            <p className="py-2 text-xs text-slate-400 dark:text-slate-500">
              کار عقب‌افتاده یا معلق وجود ندارد.
            </p>
          ) : (
            <AnimatePresence initial={false}>
              {overdueTasks.map((t) => renderTaskRow(t, 'overdue'))}
              {backlogTasks.map((t) => renderTaskRow(t, 'backlog'))}
            </AnimatePresence>
          )}
        </div>
      </div>
    </div>
  );
}
