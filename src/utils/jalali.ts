import * as jalaali from 'jalaali-js';

export const JALALI_MONTHS = [
  'فروردین',
  'اردیبهشت',
  'خرداد',
  'تیر',
  'مرداد',
  'شهریور',
  'مهر',
  'آبان',
  'آذر',
  'دی',
  'بهمن',
  'اسفند',
] as const;

// Week starts on Saturday (0 = شنبه, 6 = جمعه)
export const PERSIAN_WEEKDAYS = [
  'شنبه',
  'یکشنبه',
  'دوشنبه',
  'سه‌شنبه',
  'چهارشنبه',
  'پنج‌شنبه',
  'جمعه',
] as const;

export const PERSIAN_WEEKDAYS_SHORT = ['ش', 'ی', 'د', 'س', 'چ', 'پ', 'ج'] as const;

const PERSIAN_DIGITS = ['۰', '۱', '۲', '۳', '۴', '۵', '۶', '۷', '۸', '۹'];

export function toPersianDigits(input: string | number): string {
  return String(input).replace(/\d/g, (d) => PERSIAN_DIGITS[Number(d)] ?? d);
}

export function toEnglishDigits(input: string): string {
  return input
    .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06f0))
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660));
}

export function pad2(n: number): string {
  return n < 10 ? `0${n}` : String(n);
}

export function formatJalaliKey(jy: number, jm: number, jd: number): string {
  return `${jy}-${pad2(jm)}-${pad2(jd)}`;
}

export function parseJalaliKey(dateJ: string): { jy: number; jm: number; jd: number } | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateJ);
  if (!match) return null;
  const jy = Number(match[1]);
  const jm = Number(match[2]);
  const jd = Number(match[3]);
  if (!jalaali.isValidJalaaliDate(jy, jm, jd)) return null;
  return { jy, jm, jd };
}

export function dateToJalaliKey(date: Date): string {
  const { jy, jm, jd } = jalaali.toJalaali(date.getFullYear(), date.getMonth() + 1, date.getDate());
  return formatJalaliKey(jy, jm, jd);
}

export function jalaliKeyToDate(dateJ: string): Date {
  const parsed = parseJalaliKey(dateJ);
  if (!parsed) return new Date();
  const { gy, gm, gd } = jalaali.toGregorian(parsed.jy, parsed.jm, parsed.jd);
  return new Date(gy, gm - 1, gd, 12, 0, 0, 0);
}

export function getTodayJalaliKey(): string {
  return dateToJalaliKey(new Date());
}

/**
 * Returns 0 for Saturday (شنبه) up to 6 for Friday (جمعه)
 */
export function getPersianWeekdayIndex(dateJ: string): number {
  const d = jalaliKeyToDate(dateJ);
  // JS getDay(): 0 = Sun, 1 = Mon, ..., 6 = Sat
  // We want: 0 = Sat, 1 = Sun, ..., 6 = Fri
  return (d.getDay() + 1) % 7;
}

export function isFridayJalali(dateJ: string): boolean {
  return getPersianWeekdayIndex(dateJ) === 6;
}

export function addDaysJalali(dateJ: string, deltaDays: number): string {
  const d = jalaliKeyToDate(dateJ);
  d.setDate(d.getDate() + deltaDays);
  return dateToJalaliKey(d);
}

export function diffDaysJalali(fromDateJ: string, toDateJ: string): number {
  const d1 = jalaliKeyToDate(fromDateJ);
  const d2 = jalaliKeyToDate(toDateJ);
  const msPerDay = 24 * 60 * 60 * 1000;
  return Math.round((d2.getTime() - d1.getTime()) / msPerDay);
}

export function getJalaliMonthLength(jy: number, jm: number): number {
  return jalaali.jalaaliMonthLength(jy, jm);
}

export function isLeapJalaliYear(jy: number): boolean {
  return jalaali.isLeapJalaaliYear(jy);
}

export function formatJalaliFull(dateJ: string): string {
  const parsed = parseJalaliKey(dateJ);
  if (!parsed) return dateJ;
  const weekday = PERSIAN_WEEKDAYS[getPersianWeekdayIndex(dateJ)];
  const monthName = JALALI_MONTHS[parsed.jm - 1];
  return `${weekday}، ${toPersianDigits(parsed.jd)} ${monthName} ${toPersianDigits(parsed.jy)}`;
}

export function formatJalaliShort(dateJ: string): string {
  const parsed = parseJalaliKey(dateJ);
  if (!parsed) return dateJ;
  const monthName = JALALI_MONTHS[parsed.jm - 1];
  return `${toPersianDigits(parsed.jd)} ${monthName} ${toPersianDigits(parsed.jy)}`;
}

export function formatJalaliDayMonth(dateJ: string): string {
  const parsed = parseJalaliKey(dateJ);
  if (!parsed) return dateJ;
  const monthName = JALALI_MONTHS[parsed.jm - 1];
  return `${toPersianDigits(parsed.jd)} ${monthName}`;
}

export function formatJalaliNumeric(dateJ: string): string {
  const parsed = parseJalaliKey(dateJ);
  if (!parsed) return dateJ;
  return toPersianDigits(`${parsed.jy}/${pad2(parsed.jm)}/${pad2(parsed.jd)}`);
}

export interface CalendarCell {
  dateJ: string;
  jy: number;
  jm: number;
  jd: number;
  isCurrentMonth: boolean;
  isToday: boolean;
  isFriday: boolean;
  weekdayIndex: number;
}

/**
 * Generates a 35- or 42-cell month grid starting on Saturday (شنبه)
 */
export function buildJalaliMonthGrid(jy: number, jm: number, todayJ: string): CalendarCell[] {
  const firstDayKey = formatJalaliKey(jy, jm, 1);
  const startOffset = getPersianWeekdayIndex(firstDayKey); // 0..6
  const daysInMonth = getJalaliMonthLength(jy, jm);

  const prevMonth = jm === 1 ? { jy: jy - 1, jm: 12 } : { jy, jm: jm - 1 };
  const prevMonthDays = getJalaliMonthLength(prevMonth.jy, prevMonth.jm);

  const nextMonth = jm === 12 ? { jy: jy + 1, jm: 1 } : { jy, jm: jm + 1 };

  const totalCells = startOffset + daysInMonth > 35 ? 42 : 35;
  const cells: CalendarCell[] = [];

  for (let i = 0; i < totalCells; i++) {
    let cellJy = jy;
    let cellJm = jm;
    let cellJd = 1;
    let isCurrentMonth = true;

    if (i < startOffset) {
      cellJy = prevMonth.jy;
      cellJm = prevMonth.jm;
      cellJd = prevMonthDays - (startOffset - 1 - i);
      isCurrentMonth = false;
    } else if (i >= startOffset + daysInMonth) {
      cellJy = nextMonth.jy;
      cellJm = nextMonth.jm;
      cellJd = i - (startOffset + daysInMonth) + 1;
      isCurrentMonth = false;
    } else {
      cellJd = i - startOffset + 1;
    }

    const dateJ = formatJalaliKey(cellJy, cellJm, cellJd);
    const weekdayIndex = i % 7;
    cells.push({
      dateJ,
      jy: cellJy,
      jm: cellJm,
      jd: cellJd,
      isCurrentMonth,
      isToday: dateJ === todayJ,
      isFriday: weekdayIndex === 6,
      weekdayIndex,
    });
  }

  return cells;
}

/**
 * Generates the 7 days of the Jalali week containing anchorDateJ (Saturday..Friday)
 */
export function buildJalaliWeek(anchorDateJ: string, todayJ: string): CalendarCell[] {
  const weekdayIdx = getPersianWeekdayIndex(anchorDateJ);
  const saturdayKey = addDaysJalali(anchorDateJ, -weekdayIdx);
  const cells: CalendarCell[] = [];

  for (let i = 0; i < 7; i++) {
    const dateJ = addDaysJalali(saturdayKey, i);
    const parsed = parseJalaliKey(dateJ)!;
    cells.push({
      dateJ,
      jy: parsed.jy,
      jm: parsed.jm,
      jd: parsed.jd,
      isCurrentMonth: true,
      isToday: dateJ === todayJ,
      isFriday: i === 6,
      weekdayIndex: i,
    });
  }
  return cells;
}

export function getJalaliWeekRange(anchorDateJ: string): { startJ: string; endJ: string } {
  const weekdayIdx = getPersianWeekdayIndex(anchorDateJ);
  const startJ = addDaysJalali(anchorDateJ, -weekdayIdx);
  const endJ = addDaysJalali(startJ, 6);
  return { startJ, endJ };
}

export function getJalaliMonthRange(anchorDateJ: string): { startJ: string; endJ: string } {
  const parsed = parseJalaliKey(anchorDateJ) ?? parseJalaliKey(getTodayJalaliKey())!;
  const days = getJalaliMonthLength(parsed.jy, parsed.jm);
  return {
    startJ: formatJalaliKey(parsed.jy, parsed.jm, 1),
    endJ: formatJalaliKey(parsed.jy, parsed.jm, days),
  };
}
