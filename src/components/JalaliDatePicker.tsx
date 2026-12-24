import { useEffect, useRef, useState } from 'react';
import { Calendar as CalendarIcon, ChevronLeft, ChevronRight, X } from 'lucide-react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  buildJalaliMonthGrid,
  formatJalaliShort,
  getTodayJalaliKey,
  JALALI_MONTHS,
  parseJalaliKey,
  PERSIAN_WEEKDAYS_SHORT,
  toPersianDigits,
} from '../utils/jalali';
import { panelReveal } from '../utils/motion';

interface JalaliDatePickerProps {
  value: string | null;
  onChange: (val: string | null) => void;
  placeholder?: string;
  allowClear?: boolean;
  className?: string;
}

export function JalaliDatePicker({
  value,
  onChange,
  placeholder = 'انتخاب تاریخ شمسی',
  allowClear = false,
  className = '',
}: JalaliDatePickerProps) {
  const todayJ = getTodayJalaliKey();
  const initial = parseJalaliKey(value ?? todayJ) ?? parseJalaliKey(todayJ)!;
  const [open, setOpen] = useState(false);
  const [viewYear, setViewYear] = useState(initial.jy);
  const [viewMonth, setViewMonth] = useState(initial.jm);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (value) {
      const p = parseJalaliKey(value);
      if (p) {
        setViewYear(p.jy);
        setViewMonth(p.jm);
      }
    }
  }, [value]);

  useEffect(() => {
    if (!open) return;
    function handleOutside(e: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    }
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [open]);

  const cells = buildJalaliMonthGrid(viewYear, viewMonth, todayJ);

  const prevMonth = () => {
    if (viewMonth === 1) {
      setViewYear((y) => y - 1);
      setViewMonth(12);
    } else {
      setViewMonth((m) => m - 1);
    }
  };

  const nextMonth = () => {
    if (viewMonth === 12) {
      setViewYear((y) => y + 1);
      setViewMonth(1);
    } else {
      setViewMonth((m) => m + 1);
    }
  };

  return (
    <div ref={containerRef} className={`relative ${className}`}>
      <div className="flex items-center">
        <button
          type="button"
          onClick={() => setOpen((o) => !o)}
          className="theme-subtle flex w-full items-center justify-between gap-2 rounded-lg border border-slate-200/80 px-3 py-2 text-sm text-slate-800 transition-transform active:scale-[0.99] focus-visible:outline-2 focus-visible:outline-amber-500 dark:border-slate-700 dark:text-slate-100"
        >
          <span className="flex items-center gap-2 truncate">
            <CalendarIcon className="h-4 w-4 shrink-0 text-slate-400" />
            <span className={value ? 'tabular-nums' : 'text-slate-400 dark:text-slate-500'}>
              {value ? formatJalaliShort(value) : placeholder}
            </span>
          </span>
        </button>
        {allowClear && value && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onChange(null);
            }}
            title="حذف تاریخ"
            className="mr-1 rounded-md p-1.5 text-slate-400 hover:bg-black/5 hover:text-slate-700 dark:hover:bg-white/10 dark:hover:text-slate-200"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        )}
      </div>

      <AnimatePresence>
        {open && (
          <motion.div
            variants={panelReveal}
            initial="hidden"
            animate="visible"
            exit="exit"
            className="theme-surface absolute right-0 z-50 mt-1.5 w-72 origin-top-right rounded-xl border p-3 shadow-xl"
          >
            <div className="mb-2.5 flex items-center justify-between">
              <button
                type="button"
                onClick={prevMonth}
                className="rounded-md p-1 text-slate-500 hover:bg-black/5 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-white/10 dark:hover:text-slate-100"
                aria-label="ماه قبل"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
              <div className="text-sm font-semibold text-slate-900 tabular-nums dark:text-slate-100">
                {JALALI_MONTHS[viewMonth - 1]} {toPersianDigits(viewYear)}
              </div>
              <button
                type="button"
                onClick={nextMonth}
                className="rounded-md p-1 text-slate-500 hover:bg-black/5 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-white/10 dark:hover:text-slate-100"
                aria-label="ماه بعد"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
            </div>

            <div className="mb-1 grid grid-cols-7 gap-1 text-center text-xs font-medium text-slate-400">
              {PERSIAN_WEEKDAYS_SHORT.map((d, idx) => (
                <div key={d} className={idx === 6 ? 'text-rose-500 dark:text-rose-400' : ''}>
                  {d}
                </div>
              ))}
            </div>

            <div className="grid grid-cols-7 gap-1">
              {cells.map((cell) => {
                const isSelected = cell.dateJ === value;
                return (
                  <motion.button
                    key={cell.dateJ}
                    type="button"
                    whileHover={{ scale: 1.08 }}
                    whileTap={{ scale: 0.92 }}
                    onClick={() => {
                      onChange(cell.dateJ);
                      setOpen(false);
                    }}
                    className={`flex h-8 w-full items-center justify-center rounded-md text-xs tabular-nums transition-colors ${
                      isSelected
                        ? 'theme-accent-bg font-semibold'
                        : cell.isToday
                          ? 'border border-amber-500 font-semibold text-amber-600 dark:text-amber-400'
                          : !cell.isCurrentMonth
                            ? 'text-slate-300 hover:bg-black/5 dark:text-slate-600 dark:hover:bg-white/5'
                            : cell.isFriday
                              ? 'text-rose-500 hover:bg-rose-500/10 dark:text-rose-400'
                              : 'text-slate-700 hover:bg-black/5 dark:text-slate-200 dark:hover:bg-white/10'
                    }`}
                  >
                    {toPersianDigits(cell.jd)}
                  </motion.button>
                );
              })}
            </div>

            <div className="mt-2.5 flex items-center justify-between border-t border-black/5 pt-2 dark:border-white/5">
              <button
                type="button"
                onClick={() => {
                  onChange(todayJ);
                  setOpen(false);
                }}
                className="theme-accent-text text-xs font-medium hover:underline"
              >
                امروز
              </button>
              {allowClear && (
                <button
                  type="button"
                  onClick={() => {
                    onChange(null);
                    setOpen(false);
                  }}
                  className="text-xs text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-200"
                >
                  بدون تاریخ
                </button>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
