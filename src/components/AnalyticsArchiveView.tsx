import { useState } from 'react';
import { Archive, BarChart3, RotateCcw, Search, Trash2 } from 'lucide-react';
import type { Category, Task } from '../types';
import {
  formatJalaliShort,
  getJalaliMonthRange,
  getJalaliWeekRange,
  getTodayJalaliKey,
  JALALI_MONTHS,
  parseJalaliKey,
  toPersianDigits,
} from '../utils/jalali';

interface AnalyticsArchiveViewProps {
  tasks: Task[];
  categories: Category[];
  onRestoreTask: (id: string) => Promise<void>;
  onDeleteTask: (id: string) => Promise<void>;
}

export function AnalyticsArchiveView({
  tasks,
  categories,
  onRestoreTask,
  onDeleteTask,
}: AnalyticsArchiveViewProps) {
  const todayJ = getTodayJalaliKey();
  const parsedToday = parseJalaliKey(todayJ)!;
  const weekRange = getJalaliWeekRange(todayJ);
  const monthRange = getJalaliMonthRange(todayJ);
  const catMap = new Map(categories.map((c) => [c.id, c]));

  const [searchQuery, setSearchQuery] = useState('');
  const [archiveCategory, setArchiveCategory] = useState<string>('all');

  const inRange = (d: string | null, start: string, end: string) =>
    d !== null && d >= start && d <= end;

  // Week planned vs completed
  const weekPlanned = tasks.filter((t) => inRange(t.dueDateJ, weekRange.startJ, weekRange.endJ));
  const weekDone = weekPlanned.filter((t) => t.done).length;
  const weekPct = weekPlanned.length > 0 ? Math.round((weekDone / weekPlanned.length) * 100) : 0;

  // Month planned vs completed
  const monthPlanned = tasks.filter((t) => inRange(t.dueDateJ, monthRange.startJ, monthRange.endJ));
  const monthDone = monthPlanned.filter((t) => t.done).length;
  const monthPct = monthPlanned.length > 0 ? Math.round((monthDone / monthPlanned.length) * 100) : 0;

  // Category breakdown for current month
  const categoryStats = categories
    .map((cat) => {
      const catTasks = monthPlanned.filter((t) => t.categoryId === cat.id);
      const doneCount = catTasks.filter((t) => t.done).length;
      return {
        cat,
        planned: catTasks.length,
        done: doneCount,
        pct: catTasks.length > 0 ? Math.round((doneCount / catTasks.length) * 100) : 0,
      };
    })
    .filter((s) => s.planned > 0);

  // Archive: all completed tasks sorted by completion date desc
  const completedTasks = tasks
    .filter((t) => t.done)
    .filter((t) => (archiveCategory === 'all' ? true : t.categoryId === archiveCategory))
    .filter((t) => {
      if (!searchQuery.trim()) return true;
      const q = searchQuery.trim().toLowerCase();
      return (
        t.title.toLowerCase().includes(q) ||
        t.notes.toLowerCase().includes(q) ||
        t.peopleTags.some((p) => p.toLowerCase().includes(q))
      );
    })
    .sort((a, b) => (b.completedAtJ ?? b.dueDateJ ?? '').localeCompare(a.completedAtJ ?? a.dueDateJ ?? ''));

  return (
    <div className="space-y-6">
      {/* Planned vs Completed Summary */}
      <section className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <BarChart3 className="h-4 w-4 text-teal-600 dark:text-teal-400" />
              <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                عملکرد هفته جاری
              </h2>
            </div>
            <span className="text-xs text-slate-400 tabular-nums">
              {formatJalaliShort(weekRange.startJ)} تا {formatJalaliShort(weekRange.endJ)}
            </span>
          </div>

          <div className="mt-4 flex items-end justify-between">
            <div>
              <div className="text-2xl font-bold text-slate-900 tabular-nums dark:text-slate-100">
                {toPersianDigits(weekDone)}{' '}
                <span className="text-sm font-normal text-slate-400">
                  از {toPersianDigits(weekPlanned.length)} کار برنامه‌ریزی‌شده
                </span>
              </div>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                نسبت کارهای تکمیل‌شده به کارهای برنامه‌ریزی‌شده در این هفته
              </p>
            </div>
            <span className="text-xl font-bold text-teal-700 tabular-nums dark:text-teal-400">
              {toPersianDigits(weekPct)}٪
            </span>
          </div>

          <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
            <div
              className="h-full rounded-full bg-teal-600 transition-all dark:bg-teal-500"
              style={{ width: `${weekPct}%` }}
            />
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <BarChart3 className="h-4 w-4 text-teal-600 dark:text-teal-400" />
              <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                عملکرد ماه {JALALI_MONTHS[parsedToday.jm - 1]} {toPersianDigits(parsedToday.jy)}
              </h2>
            </div>
            <span className="text-xs text-slate-400 tabular-nums">نمای ماهانه</span>
          </div>

          <div className="mt-4 flex items-end justify-between">
            <div>
              <div className="text-2xl font-bold text-slate-900 tabular-nums dark:text-slate-100">
                {toPersianDigits(monthDone)}{' '}
                <span className="text-sm font-normal text-slate-400">
                  از {toPersianDigits(monthPlanned.length)} کار برنامه‌ریزی‌شده
                </span>
              </div>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                خلاصه پیشرفت کلی در ماه شمسی جاری
              </p>
            </div>
            <span className="text-xl font-bold text-teal-700 tabular-nums dark:text-teal-400">
              {toPersianDigits(monthPct)}٪
            </span>
          </div>

          <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
            <div
              className="h-full rounded-full bg-teal-600 transition-all dark:bg-teal-500"
              style={{ width: `${monthPct}%` }}
            />
          </div>
        </div>
      </section>

      {/* Category Breakdown */}
      {categoryStats.length > 0 && (
        <section className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <h3 className="mb-4 text-sm font-bold text-slate-900 dark:text-slate-100">
            تفکیک پیشرفت ماهانه بر اساس دسته‌بندی
          </h3>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {categoryStats.map(({ cat, planned, done, pct }) => (
              <div key={cat.id} className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="flex items-center gap-1.5 font-medium text-slate-800 dark:text-slate-200">
                    <span
                      className="h-2 w-2 rounded-full"
                      style={{ backgroundColor: cat.color }}
                    />
                    {cat.name}
                  </span>
                  <span className="text-slate-500 tabular-nums dark:text-slate-400">
                    {toPersianDigits(done)} / {toPersianDigits(planned)} ({toPersianDigits(pct)}٪)
                  </span>
                </div>
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                  <div
                    className="h-full rounded-full transition-all"
                    style={{ width: `${pct}%`, backgroundColor: cat.color }}
                  />
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Searchable Completed Tasks Archive */}
      <section className="rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-5 py-4 dark:border-slate-800">
          <div className="flex items-center gap-2">
            <Archive className="h-4.5 w-4.5 text-slate-500 dark:text-slate-400" />
            <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
              بایگانی کارهای انجام‌شده
            </h3>
            <span className="text-xs text-slate-400 tabular-nums">
              {toPersianDigits(completedTasks.length)} مورد
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="pointer-events-none absolute top-1/2 right-3 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="جستجو در عنوان، یادداشت یا افراد..."
                className="w-64 rounded-lg border border-slate-200 bg-slate-50 py-1.5 pr-8 pl-3 text-xs text-slate-900 focus:border-teal-600 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
            </div>

            <select
              value={archiveCategory}
              onChange={(e) => setArchiveCategory(e.target.value)}
              className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-700 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
            >
              <option value="all">همه دسته‌ها</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="overflow-x-auto">
          {completedTasks.length === 0 ? (
            <p className="py-12 text-center text-xs text-slate-400 dark:text-slate-500">
              مورد تکمیل‌شده‌ای مطابق فیلتر جستجو یافت نشد.
            </p>
          ) : (
            <table className="w-full text-right text-sm">
              <thead>
                <tr className="border-b border-slate-100 text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400">
                  <th className="px-5 py-3 font-medium">عنوان کار</th>
                  <th className="px-4 py-3 font-medium">دسته‌بندی</th>
                  <th className="px-4 py-3 font-medium">تاریخ تکمیل</th>
                  <th className="px-5 py-3 text-left font-medium">عملیات</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                {completedTasks.map((t) => {
                  const cat = t.categoryId ? catMap.get(t.categoryId) : undefined;
                  return (
                    <tr
                      key={t.id}
                      className="transition-colors hover:bg-slate-50/70 dark:hover:bg-slate-800/40"
                    >
                      <td className="px-5 py-3">
                        <div className="font-medium text-slate-800 dark:text-slate-200">
                          {t.title}
                        </div>
                        {t.notes && (
                          <div className="mt-0.5 text-xs text-slate-400 line-clamp-1">
                            {t.notes}
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-600 dark:text-slate-300">
                        {cat ? (
                          <span className="inline-flex items-center gap-1.5">
                            <span
                              className="h-2 w-2 rounded-full"
                              style={{ backgroundColor: cat.color }}
                            />
                            {cat.name}
                          </span>
                        ) : (
                          <span className="text-slate-400">—</span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-500 tabular-nums dark:text-slate-400">
                        {t.completedAtJ
                          ? formatJalaliShort(t.completedAtJ)
                          : t.dueDateJ
                            ? formatJalaliShort(t.dueDateJ)
                            : '—'}
                      </td>
                      <td className="px-5 py-3 text-left">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => void onRestoreTask(t.id)}
                            title="بازگردانی به لیست فعال"
                            className="rounded-md p-1.5 text-slate-400 hover:bg-slate-100 hover:text-teal-700 dark:hover:bg-slate-800 dark:hover:text-teal-400"
                          >
                            <RotateCcw className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => void onDeleteTask(t.id)}
                            title="حذف دائم"
                            className="rounded-md p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/40 dark:hover:text-rose-400"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      </section>
    </div>
  );
}
