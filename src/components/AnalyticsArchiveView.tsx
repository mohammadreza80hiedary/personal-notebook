import { useState } from 'react';
import { Archive, BarChart3, RotateCcw, Search, Trash2 } from 'lucide-react';
import { motion } from 'framer-motion';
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
import {
  EASE_OUT_EXPO,
  SPRING_GENTLE,
  SPRING_SNAPPY,
  staggerContainer,
  staggerItem,
} from '../utils/motion';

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

  const weekPlanned = tasks.filter((t) => inRange(t.dueDateJ, weekRange.startJ, weekRange.endJ));
  const weekDone = weekPlanned.filter((t) => t.done).length;
  const weekPct = weekPlanned.length > 0 ? Math.round((weekDone / weekPlanned.length) * 100) : 0;

  const monthPlanned = tasks.filter((t) => inRange(t.dueDateJ, monthRange.startJ, monthRange.endJ));
  const monthDone = monthPlanned.filter((t) => t.done).length;
  const monthPct = monthPlanned.length > 0 ? Math.round((monthDone / monthPlanned.length) * 100) : 0;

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
    .sort((a, b) =>
      (b.completedAtJ ?? b.dueDateJ ?? '').localeCompare(a.completedAtJ ?? a.dueDateJ ?? '')
    );

  return (
    <div className="space-y-6">
      {/* Planned vs Completed Summary */}
      <motion.section
        variants={staggerContainer}
        initial="hidden"
        animate="visible"
        className="grid grid-cols-1 gap-4 md:grid-cols-2"
      >
        <motion.div
          variants={staggerItem}
          whileHover={{ y: -3, transition: SPRING_SNAPPY }}
          className="theme-surface rounded-xl border p-5 shadow-xs transition-shadow hover:shadow-md"
        >
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <BarChart3 className="theme-accent-text h-4 w-4" />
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
            <span className="theme-accent-text text-xl font-bold tabular-nums">
              {toPersianDigits(weekPct)}٪
            </span>
          </div>

          <div className="theme-subtle mt-3 h-2 w-full overflow-hidden rounded-full">
            <motion.div
              initial={{ scaleX: 0 }}
              animate={{ scaleX: weekPct / 100 }}
              transition={SPRING_GENTLE}
              style={{ backgroundColor: 'var(--accent)', transformOrigin: 'right center' }}
              className="h-full w-full rounded-full"
            />
          </div>
        </motion.div>

        <motion.div
          variants={staggerItem}
          whileHover={{ y: -3, transition: SPRING_SNAPPY }}
          className="theme-surface rounded-xl border p-5 shadow-xs transition-shadow hover:shadow-md"
        >
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <BarChart3 className="theme-accent-text h-4 w-4" />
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
            <span className="theme-accent-text text-xl font-bold tabular-nums">
              {toPersianDigits(monthPct)}٪
            </span>
          </div>

          <div className="theme-subtle mt-3 h-2 w-full overflow-hidden rounded-full">
            <motion.div
              initial={{ scaleX: 0 }}
              animate={{ scaleX: monthPct / 100 }}
              transition={{ ...SPRING_GENTLE, delay: 0.08 }}
              style={{ backgroundColor: 'var(--accent)', transformOrigin: 'right center' }}
              className="h-full w-full rounded-full"
            />
          </div>
        </motion.div>
      </motion.section>

      {/* Category Breakdown */}
      {categoryStats.length > 0 && (
        <motion.section
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.32, delay: 0.08, ease: EASE_OUT_EXPO }}
          className="theme-surface rounded-xl border p-5"
        >
          <h3 className="mb-4 text-sm font-bold text-slate-900 dark:text-slate-100">
            تفکیک پیشرفت ماهانه بر اساس دسته‌بندی
          </h3>
          <motion.div
            variants={staggerContainer}
            initial="hidden"
            animate="visible"
            className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3"
          >
            {categoryStats.map(({ cat, planned, done, pct }) => (
              <motion.div key={cat.id} variants={staggerItem} className="space-y-1.5">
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
                <div className="theme-subtle h-1.5 w-full overflow-hidden rounded-full">
                  <motion.div
                    initial={{ scaleX: 0 }}
                    animate={{ scaleX: pct / 100 }}
                    transition={SPRING_GENTLE}
                    className="h-full w-full rounded-full"
                    style={{ backgroundColor: cat.color, transformOrigin: 'right center' }}
                  />
                </div>
              </motion.div>
            ))}
          </motion.div>
        </motion.section>
      )}

      {/* Searchable Completed Tasks Archive */}
      <motion.section
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.34, delay: 0.14, ease: EASE_OUT_EXPO }}
        className="theme-surface rounded-xl border"
      >
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-black/5 px-5 py-4 dark:border-white/5">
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
                className="theme-subtle w-64 rounded-lg border border-slate-200/80 py-1.5 pr-8 pl-3 text-xs text-slate-900 focus:border-teal-600 focus:outline-none dark:border-slate-700 dark:text-slate-100"
              />
            </div>

            <select
              value={archiveCategory}
              onChange={(e) => setArchiveCategory(e.target.value)}
              className="theme-subtle rounded-lg border border-slate-200/80 px-2.5 py-1.5 text-xs text-slate-700 dark:border-slate-700 dark:text-slate-200"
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
                <tr className="border-b border-black/5 text-xs text-slate-500 dark:border-white/5 dark:text-slate-400">
                  <th className="px-5 py-3 font-medium">عنوان کار</th>
                  <th className="px-4 py-3 font-medium">دسته‌بندی</th>
                  <th className="px-4 py-3 font-medium">تاریخ تکمیل</th>
                  <th className="px-5 py-3 text-left font-medium">عملیات</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-black/5 dark:divide-white/5">
                {completedTasks.map((t) => {
                  const cat = t.categoryId ? catMap.get(t.categoryId) : undefined;
                  return (
                    <tr
                      key={t.id}
                      className="transition-colors hover:bg-black/[0.02] dark:hover:bg-white/[0.03]"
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
                          <motion.button
                            type="button"
                            whileHover={{ scale: 1.15 }}
                            whileTap={{ scale: 0.85 }}
                            transition={SPRING_SNAPPY}
                            onClick={() => void onRestoreTask(t.id)}
                            title="بازگردانی به لیست فعال"
                            className="rounded-md p-1.5 text-slate-400 hover:bg-black/5 hover:text-teal-700 dark:hover:bg-white/10 dark:hover:text-teal-400"
                          >
                            <RotateCcw className="h-3.5 w-3.5" />
                          </motion.button>
                          <motion.button
                            type="button"
                            whileHover={{ scale: 1.15 }}
                            whileTap={{ scale: 0.85 }}
                            transition={SPRING_SNAPPY}
                            onClick={() => void onDeleteTask(t.id)}
                            title="حذف دائم"
                            className="rounded-md p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/40 dark:hover:text-rose-400"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </motion.button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      </motion.section>
    </div>
  );
}
