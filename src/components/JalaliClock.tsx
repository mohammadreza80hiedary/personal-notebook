import { useEffect, useState } from 'react';
import type { ClockMode } from '../types';
import {
  dateToJalaliKey,
  formatJalaliFull,
  pad2,
  toPersianDigits,
} from '../utils/jalali';

interface JalaliClockProps {
  mode: ClockMode;
}

function formatTimeString(d: Date, mode: ClockMode): string {
  const h = pad2(d.getHours());
  const m = pad2(d.getMinutes());
  if (mode === 'second') {
    const s = pad2(d.getSeconds());
    return toPersianDigits(`${h}:${m}:${s}`);
  }
  if (mode === 'eco') {
    return `ساعت ${toPersianDigits(h)}`;
  }
  return toPersianDigits(`${h}:${m}`);
}

export function JalaliClock({ mode }: JalaliClockProps) {
  const [now, setNow] = useState<Date>(() => new Date());

  useEffect(() => {
    setNow(new Date());

    if (mode === 'second') {
      const id = window.setInterval(() => setNow(new Date()), 1000);
      return () => window.clearInterval(id);
    }

    // Align next tick precisely to minute or hour boundary (zero server calls, ultra low CPU)
    let timerId: number | undefined;

    const scheduleNext = () => {
      const current = new Date();
      let delayMs: number;
      if (mode === 'eco') {
        const msPastHour =
          current.getMinutes() * 60_000 +
          current.getSeconds() * 1000 +
          current.getMilliseconds();
        delayMs = 3_600_000 - msPastHour + 50;
      } else {
        const msPastMinute = current.getSeconds() * 1000 + current.getMilliseconds();
        delayMs = 60_000 - msPastMinute + 50;
      }

      timerId = window.setTimeout(() => {
        setNow(new Date());
        scheduleNext();
      }, delayMs);
    };

    scheduleNext();

    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        setNow(new Date());
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      if (timerId !== undefined) window.clearTimeout(timerId);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [mode]);

  const jalaliDateText = formatJalaliFull(dateToJalaliKey(now));
  const timeText = formatTimeString(now, mode);

  return (
    <div
      className="flex items-center gap-2 text-xs text-slate-500 tabular-nums whitespace-nowrap dark:text-slate-400"
      title={
        mode === 'minute'
          ? 'به‌روزرسانی خودکار هر دقیقه (کلاینتی)'
          : mode === 'second'
            ? 'نمایش دقیق با ثانیه (کلاینتی)'
            : 'حالت کم‌مصرف تغییر ساعت (کلاینتی)'
      }
    >
      <span>{jalaliDateText}</span>
      <span aria-hidden="true">—</span>
      <span className="font-semibold text-slate-800 dark:text-slate-200">{timeText}</span>
    </div>
  );
}
