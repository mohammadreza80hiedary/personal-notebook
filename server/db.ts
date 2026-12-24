import Database from 'better-sqlite3';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import * as jalaali from 'jalaali-js';
import type {
  AppSettings,
  CanvasImage,
  Category,
  ClockMode,
  DayNote,
  Goal,
  GoalSubtask,
  Meeting,
  Routine,
  StickyNote,
  Task,
  ThemeId,
  Trip,
  TripItem,
  Workout,
  WorkspaceData,
} from '../src/types';

function resolveWritableDir(preferred: string, fallback: string): string {
  try {
    fs.mkdirSync(preferred, { recursive: true });
    fs.accessSync(preferred, fs.constants.R_OK | fs.constants.W_OK);
    return preferred;
  } catch (err) {
    if (preferred !== fallback) {
      const code = (err as NodeJS.ErrnoException)?.code || 'ERR';
      console.warn(
        `[storage] Path "${preferred}" is not writable (${code}); falling back to "${fallback}".`
      );
      fs.mkdirSync(fallback, { recursive: true });
      return fallback;
    }
    throw err;
  }
}

// Configurable persistent paths for Liara (/data and /data/uploads) with safe local fallback
const fallbackDataDir = path.join(process.cwd(), 'data');
const preferredDataDir = process.env.DATA_DIR ? path.resolve(process.env.DATA_DIR) : fallbackDataDir;
export const DATA_DIR = resolveWritableDir(preferredDataDir, fallbackDataDir);

const fallbackUploadDir = path.join(DATA_DIR, 'uploads');
const preferredUploadDir = process.env.UPLOAD_DIR
  ? path.resolve(process.env.UPLOAD_DIR)
  : fallbackUploadDir;
export const UPLOAD_DIR = resolveWritableDir(preferredUploadDir, fallbackUploadDir);

const DB_PATH = path.join(DATA_DIR, 'mohammadreza-planner.sqlite');
export const db = new Database(DB_PATH);

db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

// Initialize SQLite schema
db.exec(`
  CREATE TABLE IF NOT EXISTS settings (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS categories (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    color TEXT NOT NULL,
    is_default INTEGER NOT NULL DEFAULT 0,
    sort_order INTEGER NOT NULL DEFAULT 0
  );

  CREATE TABLE IF NOT EXISTS goals (
    id TEXT PRIMARY KEY,
    title TEXT NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    horizon TEXT NOT NULL CHECK(horizon IN ('6m', '1y', '1.5y')),
    deadline_j TEXT NOT NULL,
    category_id TEXT,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS goal_subtasks (
    id TEXT PRIMARY KEY,
    goal_id TEXT NOT NULL REFERENCES goals(id) ON DELETE CASCADE,
    title TEXT NOT NULL,
    done INTEGER NOT NULL DEFAULT 0,
    sort_order INTEGER NOT NULL DEFAULT 0
  );

  CREATE TABLE IF NOT EXISTS tasks (
    id TEXT PRIMARY KEY,
    title TEXT NOT NULL,
    notes TEXT NOT NULL DEFAULT '',
    due_date_j TEXT,
    due_time TEXT,
    priority TEXT NOT NULL DEFAULT 'normal' CHECK(priority IN ('high', 'medium', 'normal')),
    category_id TEXT,
    done INTEGER NOT NULL DEFAULT 0,
    completed_at_j TEXT,
    people_tags TEXT NOT NULL DEFAULT '[]',
    is_focus INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS day_notes (
    date_j TEXT PRIMARY KEY,
    content TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS routines (
    id TEXT PRIMARY KEY,
    title TEXT NOT NULL,
    time_hint TEXT NOT NULL DEFAULT '',
    category_id TEXT DEFAULT 'routine',
    sort_order INTEGER NOT NULL DEFAULT 0
  );

  CREATE TABLE IF NOT EXISTS routine_logs (
    routine_id TEXT NOT NULL REFERENCES routines(id) ON DELETE CASCADE,
    date_j TEXT NOT NULL,
    PRIMARY KEY (routine_id, date_j)
  );

  CREATE TABLE IF NOT EXISTS meetings (
    id TEXT PRIMARY KEY,
    title TEXT NOT NULL,
    date_j TEXT NOT NULL,
    time_str TEXT NOT NULL DEFAULT '',
    location TEXT NOT NULL DEFAULT '',
    people_tags TEXT NOT NULL DEFAULT '[]',
    notes TEXT NOT NULL DEFAULT '',
    done INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS trips (
    id TEXT PRIMARY KEY,
    title TEXT NOT NULL,
    destination TEXT NOT NULL,
    departure_date_j TEXT NOT NULL,
    prep_deadline_j TEXT NOT NULL,
    template_type TEXT NOT NULL DEFAULT 'custom',
    notes TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS trip_items (
    id TEXT PRIMARY KEY,
    trip_id TEXT NOT NULL REFERENCES trips(id) ON DELETE CASCADE,
    title TEXT NOT NULL,
    done INTEGER NOT NULL DEFAULT 0,
    sort_order INTEGER NOT NULL DEFAULT 0
  );

  CREATE TABLE IF NOT EXISTS workouts (
    id TEXT PRIMARY KEY,
    title TEXT NOT NULL,
    workout_type TEXT NOT NULL,
    duration_min INTEGER NOT NULL DEFAULT 45,
    weekdays TEXT NOT NULL DEFAULT '[]',
    preferred_time TEXT NOT NULL DEFAULT '',
    notes TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS workout_logs (
    workout_id TEXT NOT NULL REFERENCES workouts(id) ON DELETE CASCADE,
    date_j TEXT NOT NULL,
    PRIMARY KEY (workout_id, date_j)
  );

  CREATE TABLE IF NOT EXISTS sticky_notes (
    id TEXT PRIMARY KEY,
    content TEXT NOT NULL,
    color TEXT NOT NULL DEFAULT 'amber',
    pinned INTEGER NOT NULL DEFAULT 0,
    pos_x INTEGER NOT NULL DEFAULT 80,
    pos_y INTEGER NOT NULL DEFAULT 80,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS canvas_images (
    id TEXT PRIMARY KEY,
    filename TEXT NOT NULL,
    mime_type TEXT NOT NULL,
    caption TEXT NOT NULL DEFAULT '',
    pos_x INTEGER NOT NULL DEFAULT 120,
    pos_y INTEGER NOT NULL DEFAULT 120,
    width INTEGER NOT NULL DEFAULT 340,
    height INTEGER NOT NULL DEFAULT 240,
    pinned INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL
  );

  CREATE INDEX IF NOT EXISTS idx_tasks_due_date ON tasks(due_date_j);
  CREATE INDEX IF NOT EXISTS idx_tasks_done ON tasks(done);
  CREATE INDEX IF NOT EXISTS idx_meetings_date ON meetings(date_j);
`);

function pad2(n: number): string {
  return n < 10 ? `0${n}` : String(n);
}

function dateOffsetToJalali(deltaDays: number): string {
  const d = new Date();
  d.setDate(d.getDate() + deltaDays);
  const { jy, jm, jd } = jalaali.toJalaali(d.getFullYear(), d.getMonth() + 1, d.getDate());
  return `${jy}-${pad2(jm)}-${pad2(jd)}`;
}

// PIN hashing using scrypt with random salt
export function hashPin(pin: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(pin, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPinHash(pin: string, stored: string): boolean {
  const parts = stored.split(':');
  if (parts.length !== 2) return false;
  const [salt, keyHex] = parts;
  const derived = crypto.scryptSync(pin, salt, 64);
  const keyBuf = Buffer.from(keyHex, 'hex');
  if (derived.length !== keyBuf.length) return false;
  return crypto.timingSafeEqual(derived, keyBuf);
}

export function getSetting(key: string): string | null {
  const row = db.prepare('SELECT value FROM settings WHERE key = ?').get(key) as
    | { value: string }
    | undefined;
  return row ? row.value : null;
}

export function setSetting(key: string, value: string): void {
  db.prepare(
    'INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value'
  ).run(key, value);
}

export function normalizeTheme(raw: string | null): ThemeId {
  if (
    raw === 'desert-slate' ||
    raw === 'warm-parchment' ||
    raw === 'deep-ocean' ||
    raw === 'sage-stone'
  ) {
    return raw;
  }
  if (raw === 'dark') return 'desert-slate';
  if (raw === 'light') return 'sage-stone';
  return 'desert-slate';
}

export function normalizeClockMode(raw: string | null): ClockMode {
  if (raw === 'minute' || raw === 'second' || raw === 'eco') return raw;
  return 'minute';
}

// Seed default realistic Persian workspace data on first run only
function seedInitialData(): void {
  const existingCategories = db.prepare('SELECT COUNT(*) as c FROM categories').get() as {
    c: number;
  };
  if (existingCategories.c > 0) return;

  const nowIso = new Date().toISOString();
  const todayJ = dateOffsetToJalali(0);
  const yesterdayJ = dateOffsetToJalali(-1);
  const twoDaysAgoJ = dateOffsetToJalali(-2);
  const tomorrowJ = dateOffsetToJalali(1);
  const inThreeDaysJ = dateOffsetToJalali(3);
  const inFiveDaysJ = dateOffsetToJalali(5);
  const inEightDaysJ = dateOffsetToJalali(8);
  const inSixMonthsJ = dateOffsetToJalali(175);
  const inOneYearJ = dateOffsetToJalali(355);
  const inEighteenMonthsJ = dateOffsetToJalali(535);

  const tx = db.transaction(() => {
    setSetting('theme', 'desert-slate');
    setSetting('clock_mode', 'minute');
    setSetting('show_analytics', 'true');
    setSetting('notifications_enabled', 'true');
    setSetting('focus_custom_text', '');

    const insertCat = db.prepare(
      'INSERT INTO categories (id, name, color, is_default, sort_order) VALUES (?, ?, ?, ?, ?)'
    );
    const defaults: Array<[string, string, string, number, number]> = [
      ['study', 'درس و پژوهش', '#3B82F6', 1, 1],
      ['work', 'کار و پروژه', '#0D9488', 1, 2],
      ['fitness', 'ورزش', '#16A34A', 1, 3],
      ['finance', 'مالی', '#D97706', 1, 4],
      ['personal', 'شخصی', '#8B5CF6', 1, 5],
      ['routine', 'روتین', '#64748B', 1, 6],
    ];
    for (const row of defaults) insertCat.run(...row);

    const insertGoal = db.prepare(
      'INSERT INTO goals (id, title, description, horizon, deadline_j, category_id, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)'
    );
    const insertSubtask = db.prepare(
      'INSERT INTO goal_subtasks (id, goal_id, title, done, sort_order) VALUES (?, ?, ?, ?, ?)'
    );

    insertGoal.run(
      'goal-6m-1',
      'انتشار نسخه پایدار سامانه مدیریت دانش شخصی',
      'طراحی معماری تک‌کدبیس، پیاده‌سازی بوم یادداشت‌ها و استقرار پایدار روی لیارا',
      '6m',
      inSixMonthsJ,
      'work',
      nowIso
    );
    insertSubtask.run('gs-1', 'goal-6m-1', 'تدوین سند نیازمندی‌ها و نقشه راه فنی', 1, 1);
    insertSubtask.run('gs-2', 'goal-6m-1', 'طراحی پایگاه داده SQLite و بکاپ‌گیری JSON', 1, 2);
    insertSubtask.run('gs-3', 'goal-6m-1', 'تکمیل بوم بزرگ نوت‌بوک با قابلیت اسکرین‌شات', 0, 3);
    insertSubtask.run('gs-4', 'goal-6m-1', 'استقرار نهایی روی سرور لیارا با دیسک پایدار', 0, 4);

    insertGoal.run(
      'goal-1y-1',
      'تکمیل مقاله پژوهشی و کسب نمره آیلتس ۷.۵',
      'پیشبرد منظم مطالعه زبان انگلیسی و تحلیل داده‌های پژوهشی تا پایان سال پیش‌رو',
      '1y',
      inOneYearJ,
      'study',
      nowIso
    );
    insertSubtask.run('gs-5', 'goal-1y-1', 'مرور ۲۰ مقاله مرجع و خلاصه‌نویسی روی بوم', 1, 1);
    insertSubtask.run('gs-6', 'goal-1y-1', 'نگارش پیش‌نویس فصل روش‌شناسی', 0, 2);
    insertSubtask.run('gs-7', 'goal-1y-1', 'شرکت در ۴ آزمون آزمایشی کامل آیلتس', 0, 3);

    insertGoal.run(
      'goal-18m-1',
      'ساخت صندوق پس‌انداز ۱۸ ماهه و استقلال مالی پروژه',
      'مدیریت جریان نقدی ماهانه و ایجاد ذخیره امن برای سرمایه‌گذاری شخصی',
      '1.5y',
      inEighteenMonthsJ,
      'finance',
      nowIso
    );
    insertSubtask.run('gs-8', 'goal-18m-1', 'تنظیم بودجه ماهانه و ثبت هزینه‌های ثابت', 1, 1);
    insertSubtask.run('gs-9', 'goal-18m-1', 'رسیدن به ۵۰ درصد هدف ذخیره اضطراری', 0, 2);
    insertSubtask.run('gs-10', 'goal-18m-1', 'تنوع‌بخشی سبد پس‌انداز بلندمدت', 0, 3);

    const insertTask = db.prepare(`
      INSERT INTO tasks (id, title, notes, due_date_j, due_time, priority, category_id, done, completed_at_j, people_tags, is_focus, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    insertTask.run(
      'task-1',
      'بازبینی معماری بوم نوت‌بوک و جمع‌بندی تغییرات نسخه جدید',
      'تست پیست مستقیم اسکرین‌شات و بررسی ذخیره روی دیسک پایدار',
      todayJ,
      null,
      'high',
      'work',
      0,
      null,
      JSON.stringify(['تیم فنی', 'سارا']),
      1,
      nowIso
    );
    insertTask.run(
      'task-2',
      'مطالعه فصل چهارم کتاب طراحی سیستم‌های داده‌محور',
      'یادداشت‌برداری نکات کلیدی درباره همگام‌سازی و کش محلی',
      todayJ,
      null,
      'medium',
      'study',
      0,
      null,
      JSON.stringify([]),
      0,
      nowIso
    );
    insertTask.run(
      'task-3',
      'تسویه قبوض ماهانه و بررسی گزارش هزینه‌های هفته',
      '',
      todayJ,
      null,
      'normal',
      'finance',
      0,
      null,
      JSON.stringify([]),
      0,
      nowIso
    );
    insertTask.run(
      'task-4',
      'ارسال پیش‌نویس فایل ارائه برای هماهنگی اولیه',
      'فایل PDF با اصلاحات تایپوگرافی ارسال شد',
      todayJ,
      null,
      'medium',
      'work',
      1,
      todayJ,
      JSON.stringify(['امیر']),
      0,
      nowIso
    );
    insertTask.run(
      'task-5',
      'تمدید اشتراک دامنه و بررسی بکاپ ماهانه سرور',
      'نیاز به بررسی پنل کاربری قبل از سررسید',
      yesterdayJ,
      null,
      'high',
      'finance',
      0,
      null,
      JSON.stringify([]),
      0,
      nowIso
    );
    insertTask.run(
      'task-6',
      'مرتب‌سازی پوشه مقالات دانلود شده و دسته‌بندی منابع',
      'بدون ددلاین مشخص — هر زمان فرصت خالی بود',
      null,
      null,
      'normal',
      'study',
      0,
      null,
      JSON.stringify([]),
      0,
      nowIso
    );
    insertTask.run(
      'task-7',
      'خرید هدیه تولد و هماهنگی شام خانوادگی',
      '',
      tomorrowJ,
      null,
      'normal',
      'personal',
      0,
      null,
      JSON.stringify(['خانواده']),
      0,
      nowIso
    );
    insertTask.run(
      'task-8',
      'تحویل گزارش پیشرفت فاز دوم پژوهش',
      '',
      inThreeDaysJ,
      '14:00',
      'high',
      'study',
      0,
      null,
      JSON.stringify(['دکتر رضایی']),
      0,
      nowIso
    );
    insertTask.run(
      'task-9',
      'تست واحد تبدیل تاریخ شمسی و سال کبیسه',
      'تمام تست‌ها با موفقیت پاس شد',
      twoDaysAgoJ,
      null,
      'medium',
      'work',
      1,
      twoDaysAgoJ,
      JSON.stringify(['تیم فنی']),
      0,
      nowIso
    );

    db.prepare('INSERT INTO day_notes (date_j, content, updated_at) VALUES (?, ?, ?)').run(
      todayJ,
      'تمرکز اصلی امروز روی تکمیل بازبینی معماری و تست استقرار لیارا است. عصر ۴۵ دقیقه تمرین ورزشی.',
      nowIso
    );

    const insertRoutine = db.prepare(
      'INSERT INTO routines (id, title, time_hint, category_id, sort_order) VALUES (?, ?, ?, ?, ?)'
    );
    insertRoutine.run('rt-1', 'رسیدگی و غذادهی به حیوان خانگی', 'صبح و شب', 'routine', 1);
    insertRoutine.run('rt-2', 'آبیاری گلدان‌های اتاق و بالکن', 'صبح', 'routine', 2);
    insertRoutine.run('rt-3', 'مصرف ویتامین و نوشیدن آب کافی', 'طول روز', 'personal', 3);
    insertRoutine.run('rt-4', 'مرتب‌سازی ۱۰ دقیقه‌ای میز کار در پایان روز', 'شب', 'routine', 4);
    db.prepare('INSERT INTO routine_logs (routine_id, date_j) VALUES (?, ?)').run('rt-1', todayJ);

    const insertMeeting = db.prepare(`
      INSERT INTO meetings (id, title, date_j, time_str, location, people_tags, notes, done, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    insertMeeting.run(
      'mt-1',
      'جلسه هم‌اندیشی طراحی نسخه جدید',
      todayJ,
      '16:30',
      'اتاق جلسه آنلاین',
      JSON.stringify(['سارا', 'تیم فنی']),
      'بررسی بازخورد روی تقویم شمسی و بوم نوت‌بوک',
      0,
      nowIso
    );
    insertMeeting.run(
      'mt-2',
      'هماهنگی منابع و ساختار فصل سوم پژوهش',
      inThreeDaysJ,
      '11:00',
      'دفتر دانشکده',
      JSON.stringify(['دکتر رضایی']),
      'ارسال نمودارهای اولیه قبل از جلسه',
      0,
      nowIso
    );

    const insertTrip = db.prepare(`
      INSERT INTO trips (id, title, destination, departure_date_j, prep_deadline_j, template_type, notes, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `);
    const insertTripItem = db.prepare(
      'INSERT INTO trip_items (id, trip_id, title, done, sort_order) VALUES (?, ?, ?, ?, ?)'
    );

    insertTrip.run(
      'trip-1',
      'سفر کاری و همایش تخصصی',
      'شیراز',
      inEightDaysJ,
      inFiveDaysJ,
      'work',
      'رزرو هتل نزدیک محل همایش انجام شده است.',
      nowIso
    );
    insertTripItem.run('ti-1', 'trip-1', 'تایید بلیط رفت و برگشت و کارت شناسایی', 1, 1);
    insertTripItem.run('ti-2', 'trip-1', 'لپ‌تاپ، شارژر، پاوربانک و تبدیل HDMI', 1, 2);
    insertTripItem.run('ti-3', 'trip-1', 'آماده‌سازی نسخه آفلاین اسلایدهای ارائه', 0, 3);
    insertTripItem.run('ti-4', 'trip-1', 'بستن لباس رسمی و لوازم شخصی', 0, 4);

    const insertWorkout = db.prepare(`
      INSERT INTO workouts (id, title, workout_type, duration_min, weekdays, preferred_time, notes, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `);
    insertWorkout.run(
      'wk-1',
      'تمرین قدرتی بالاتنه و هسته مرکزی',
      'بدنسازی',
      50,
      JSON.stringify([0, 2, 4]),
      '18:30',
      'گرم کردن ۱۰ دقیقه‌ای قبل از شروع وزنه‌ها',
      nowIso
    );
    insertWorkout.run(
      'wk-2',
      'دویدن هوازی سبک در پارک',
      'دویدن',
      35,
      JSON.stringify([1, 3]),
      '07:30',
      'ریتم تنفس آرام و کشش پایانی',
      nowIso
    );
    insertWorkout.run(
      'wk-3',
      'حرکات کششی و ریکاوری هفتگی',
      'یوگا و کششی',
      30,
      JSON.stringify([5]),
      '10:00',
      'تمرکز بر انعطاف‌پذیری کمر و شانه‌ها',
      nowIso
    );
    db.prepare('INSERT INTO workout_logs (workout_id, date_j) VALUES (?, ?)').run(
      'wk-1',
      yesterdayJ
    );

    const insertSticky = db.prepare(`
      INSERT INTO sticky_notes (id, content, color, pinned, pos_x, pos_y, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `);
    insertSticky.run(
      'sn-1',
      'ایده برای مقاله: مقایسه عملکرد ذخیره‌سازی محلی SQLite با کش مرورگر در ابزارهای برنامه‌ریزی شخصی',
      'amber',
      1,
      120,
      100,
      nowIso
    );
    insertSticky.run(
      'sn-2',
      'نکته بوم بزرگ: می‌توانید در هر نقطه از این بوم اسکرین‌شات را با Ctrl+V پیست کنید یا عکس بکشید و رها کنید!',
      'sage',
      1,
      440,
      120,
      nowIso
    );
    insertSticky.run(
      'sn-3',
      'لیست کتاب‌های پیشنهادی:\n۱. عادت‌های اتمی\n۲. کار عمیق\n۳. طراحی سیستم‌های داده‌محور',
      'sky',
      0,
      780,
      260,
      nowIso
    );
    insertSticky.run(
      'sn-4',
      'یادآوری ماهانه: گرفتن بکاپ JSON از تنظیمات و ذخیره نسخه پشتیبان در پایان هر ماه شمسی',
      'violet',
      0,
      260,
      420,
      nowIso
    );
  });

  tx();
}

seedInitialData();

function safeJsonParse<T>(raw: string, fallback: T): T {
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function getFullWorkspaceData(): WorkspaceData {
  const settings: AppSettings = {
    theme: normalizeTheme(getSetting('theme')),
    clockMode: normalizeClockMode(getSetting('clock_mode')),
    showAnalytics: getSetting('show_analytics') !== 'false',
    notificationsEnabled: getSetting('notifications_enabled') !== 'false',
    focusCustomText: getSetting('focus_custom_text') ?? '',
  };

  const catRows = db
    .prepare('SELECT id, name, color, is_default, sort_order FROM categories ORDER BY sort_order ASC, name ASC')
    .all() as Array<{
    id: string;
    name: string;
    color: string;
    is_default: number;
    sort_order: number;
  }>;
  const categories: Category[] = catRows.map((r) => ({
    id: r.id,
    name: r.name,
    color: r.color,
    isDefault: Boolean(r.is_default),
    sortOrder: r.sort_order,
  }));

  const goalRows = db
    .prepare('SELECT * FROM goals ORDER BY deadline_j ASC, created_at ASC')
    .all() as Array<{
    id: string;
    title: string;
    description: string;
    horizon: '6m' | '1y' | '1.5y';
    deadline_j: string;
    category_id: string | null;
    created_at: string;
  }>;
  const subRows = db
    .prepare('SELECT * FROM goal_subtasks ORDER BY sort_order ASC, id ASC')
    .all() as Array<{
    id: string;
    goal_id: string;
    title: string;
    done: number;
    sort_order: number;
  }>;
  const subtasksByGoal = new Map<string, GoalSubtask[]>();
  for (const s of subRows) {
    const arr = subtasksByGoal.get(s.goal_id) ?? [];
    arr.push({
      id: s.id,
      goalId: s.goal_id,
      title: s.title,
      done: Boolean(s.done),
      sortOrder: s.sort_order,
    });
    subtasksByGoal.set(s.goal_id, arr);
  }
  const goals: Goal[] = goalRows.map((g) => ({
    id: g.id,
    title: g.title,
    description: g.description,
    horizon: g.horizon,
    deadlineJ: g.deadline_j,
    categoryId: g.category_id,
    createdAt: g.created_at,
    subtasks: subtasksByGoal.get(g.id) ?? [],
  }));

  const taskRows = db
    .prepare('SELECT * FROM tasks ORDER BY done ASC, is_focus DESC, created_at DESC')
    .all() as Array<{
    id: string;
    title: string;
    notes: string;
    due_date_j: string | null;
    due_time: string | null;
    priority: 'high' | 'medium' | 'normal';
    category_id: string | null;
    done: number;
    completed_at_j: string | null;
    people_tags: string;
    is_focus: number;
    created_at: string;
  }>;
  const tasks: Task[] = taskRows.map((t) => ({
    id: t.id,
    title: t.title,
    notes: t.notes,
    dueDateJ: t.due_date_j,
    dueTime: t.due_time,
    priority: t.priority,
    categoryId: t.category_id,
    done: Boolean(t.done),
    completedAtJ: t.completed_at_j,
    peopleTags: safeJsonParse<string[]>(t.people_tags, []),
    isFocus: Boolean(t.is_focus),
    createdAt: t.created_at,
  }));

  const dayNoteRows = db.prepare('SELECT * FROM day_notes').all() as Array<{
    date_j: string;
    content: string;
    updated_at: string;
  }>;
  const dayNotes: Record<string, DayNote> = {};
  for (const dn of dayNoteRows) {
    dayNotes[dn.date_j] = {
      dateJ: dn.date_j,
      content: dn.content,
      updatedAt: dn.updated_at,
    };
  }

  const routineRows = db
    .prepare('SELECT * FROM routines ORDER BY sort_order ASC, id ASC')
    .all() as Array<{
    id: string;
    title: string;
    time_hint: string;
    category_id: string | null;
    sort_order: number;
  }>;
  const routineLogRows = db.prepare('SELECT routine_id, date_j FROM routine_logs').all() as Array<{
    routine_id: string;
    date_j: string;
  }>;
  const routineLogsMap = new Map<string, string[]>();
  for (const rl of routineLogRows) {
    const arr = routineLogsMap.get(rl.routine_id) ?? [];
    arr.push(rl.date_j);
    routineLogsMap.set(rl.routine_id, arr);
  }
  const routines: Routine[] = routineRows.map((r) => ({
    id: r.id,
    title: r.title,
    timeHint: r.time_hint,
    categoryId: r.category_id,
    sortOrder: r.sort_order,
    completedDates: routineLogsMap.get(r.id) ?? [],
  }));

  const meetingRows = db
    .prepare('SELECT * FROM meetings ORDER BY done ASC, date_j ASC, time_str ASC')
    .all() as Array<{
    id: string;
    title: string;
    date_j: string;
    time_str: string;
    location: string;
    people_tags: string;
    notes: string;
    done: number;
    created_at: string;
  }>;
  const meetings: Meeting[] = meetingRows.map((m) => ({
    id: m.id,
    title: m.title,
    dateJ: m.date_j,
    timeStr: m.time_str,
    location: m.location,
    peopleTags: safeJsonParse<string[]>(m.people_tags, []),
    notes: m.notes,
    done: Boolean(m.done),
    createdAt: m.created_at,
  }));

  const tripRows = db
    .prepare('SELECT * FROM trips ORDER BY departure_date_j ASC')
    .all() as Array<{
    id: string;
    title: string;
    destination: string;
    departure_date_j: string;
    prep_deadline_j: string;
    template_type: string;
    notes: string;
    created_at: string;
  }>;
  const tripItemRows = db
    .prepare('SELECT * FROM trip_items ORDER BY sort_order ASC, id ASC')
    .all() as Array<{
    id: string;
    trip_id: string;
    title: string;
    done: number;
    sort_order: number;
  }>;
  const tripItemsMap = new Map<string, TripItem[]>();
  for (const ti of tripItemRows) {
    const arr = tripItemsMap.get(ti.trip_id) ?? [];
    arr.push({
      id: ti.id,
      tripId: ti.trip_id,
      title: ti.title,
      done: Boolean(ti.done),
      sortOrder: ti.sort_order,
    });
    tripItemsMap.set(ti.trip_id, arr);
  }
  const trips: Trip[] = tripRows.map((tr) => ({
    id: tr.id,
    title: tr.title,
    destination: tr.destination,
    departureDateJ: tr.departure_date_j,
    prepDeadlineJ: tr.prep_deadline_j,
    templateType: tr.template_type,
    notes: tr.notes,
    createdAt: tr.created_at,
    items: tripItemsMap.get(tr.id) ?? [],
  }));

  const workoutRows = db
    .prepare('SELECT * FROM workouts ORDER BY created_at ASC')
    .all() as Array<{
    id: string;
    title: string;
    workout_type: string;
    duration_min: number;
    weekdays: string;
    preferred_time: string;
    notes: string;
    created_at: string;
  }>;
  const workoutLogRows = db.prepare('SELECT workout_id, date_j FROM workout_logs').all() as Array<{
    workout_id: string;
    date_j: string;
  }>;
  const workoutLogsMap = new Map<string, string[]>();
  for (const wl of workoutLogRows) {
    const arr = workoutLogsMap.get(wl.workout_id) ?? [];
    arr.push(wl.date_j);
    workoutLogsMap.set(wl.workout_id, arr);
  }
  const workouts: Workout[] = workoutRows.map((w) => ({
    id: w.id,
    title: w.title,
    workoutType: w.workout_type,
    durationMin: w.duration_min,
    weekdays: safeJsonParse<number[]>(w.weekdays, []),
    preferredTime: w.preferred_time,
    notes: w.notes,
    createdAt: w.created_at,
    completedDates: workoutLogsMap.get(w.id) ?? [],
  }));

  const stickyRows = db
    .prepare('SELECT * FROM sticky_notes ORDER BY pinned DESC, created_at DESC')
    .all() as Array<{
    id: string;
    content: string;
    color: StickyNote['color'];
    pinned: number;
    pos_x: number;
    pos_y: number;
    created_at: string;
  }>;
  const stickyNotes: StickyNote[] = stickyRows.map((sn) => ({
    id: sn.id,
    content: sn.content,
    color: sn.color,
    pinned: Boolean(sn.pinned),
    posX: sn.pos_x,
    posY: sn.pos_y,
    createdAt: sn.created_at,
  }));

  const imageRows = db
    .prepare('SELECT * FROM canvas_images ORDER BY pinned DESC, created_at DESC')
    .all() as Array<{
    id: string;
    filename: string;
    mime_type: string;
    caption: string;
    pos_x: number;
    pos_y: number;
    width: number;
    height: number;
    pinned: number;
    created_at: string;
  }>;
  const canvasImages: CanvasImage[] = imageRows.map((img) => ({
    id: img.id,
    filename: img.filename,
    mimeType: img.mime_type,
    caption: img.caption,
    posX: img.pos_x,
    posY: img.pos_y,
    width: img.width,
    height: img.height,
    pinned: Boolean(img.pinned),
    createdAt: img.created_at,
  }));

  return {
    settings,
    categories,
    goals,
    tasks,
    dayNotes,
    routines,
    meetings,
    trips,
    workouts,
    stickyNotes,
    canvasImages,
  };
}

export function replaceWorkspaceData(data: WorkspaceData): void {
  const tx = db.transaction(() => {
    db.prepare('DELETE FROM goal_subtasks').run();
    db.prepare('DELETE FROM goals').run();
    db.prepare('DELETE FROM tasks').run();
    db.prepare('DELETE FROM day_notes').run();
    db.prepare('DELETE FROM routine_logs').run();
    db.prepare('DELETE FROM routines').run();
    db.prepare('DELETE FROM meetings').run();
    db.prepare('DELETE FROM trip_items').run();
    db.prepare('DELETE FROM trips').run();
    db.prepare('DELETE FROM workout_logs').run();
    db.prepare('DELETE FROM workouts').run();
    db.prepare('DELETE FROM sticky_notes').run();
    db.prepare('DELETE FROM canvas_images').run();
    db.prepare('DELETE FROM categories').run();

    if (data.settings) {
      setSetting('theme', normalizeTheme(data.settings.theme));
      setSetting('clock_mode', normalizeClockMode(data.settings.clockMode));
      setSetting('show_analytics', data.settings.showAnalytics === false ? 'false' : 'true');
      setSetting('notifications_enabled', data.settings.notificationsEnabled ? 'true' : 'false');
      setSetting('focus_custom_text', String(data.settings.focusCustomText ?? '').slice(0, 300));
    }

    const insertCat = db.prepare(
      'INSERT INTO categories (id, name, color, is_default, sort_order) VALUES (?, ?, ?, ?, ?)'
    );
    for (const c of data.categories ?? []) {
      insertCat.run(
        String(c.id),
        String(c.name).slice(0, 60),
        /^#[0-9A-Fa-f]{6}$/.test(c.color) ? c.color : '#64748B',
        c.isDefault ? 1 : 0,
        Number(c.sortOrder) || 0
      );
    }

    const insertGoal = db.prepare(
      'INSERT INTO goals (id, title, description, horizon, deadline_j, category_id, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)'
    );
    const insertSub = db.prepare(
      'INSERT INTO goal_subtasks (id, goal_id, title, done, sort_order) VALUES (?, ?, ?, ?, ?)'
    );
    for (const g of data.goals ?? []) {
      const horizon = g.horizon === '6m' || g.horizon === '1y' || g.horizon === '1.5y' ? g.horizon : '6m';
      insertGoal.run(
        String(g.id),
        String(g.title).slice(0, 200),
        String(g.description ?? '').slice(0, 1000),
        horizon,
        String(g.deadlineJ),
        g.categoryId ?? null,
        g.createdAt || new Date().toISOString()
      );
      for (const s of g.subtasks ?? []) {
        insertSub.run(String(s.id), String(g.id), String(s.title).slice(0, 200), s.done ? 1 : 0, Number(s.sortOrder) || 0);
      }
    }

    const insertTask = db.prepare(`
      INSERT INTO tasks (id, title, notes, due_date_j, due_time, priority, category_id, done, completed_at_j, people_tags, is_focus, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    for (const t of data.tasks ?? []) {
      const priority = t.priority === 'high' || t.priority === 'medium' ? t.priority : 'normal';
      insertTask.run(
        String(t.id),
        String(t.title).slice(0, 250),
        String(t.notes ?? '').slice(0, 2000),
        t.dueDateJ ?? null,
        t.dueTime ?? null,
        priority,
        t.categoryId ?? null,
        t.done ? 1 : 0,
        t.completedAtJ ?? null,
        JSON.stringify(Array.isArray(t.peopleTags) ? t.peopleTags.map(String) : []),
        t.isFocus ? 1 : 0,
        t.createdAt || new Date().toISOString()
      );
    }

    const insertDayNote = db.prepare(
      'INSERT INTO day_notes (date_j, content, updated_at) VALUES (?, ?, ?)'
    );
    for (const dn of Object.values(data.dayNotes ?? {})) {
      insertDayNote.run(String(dn.dateJ), String(dn.content ?? ''), dn.updatedAt || new Date().toISOString());
    }

    const insertRoutine = db.prepare(
      'INSERT INTO routines (id, title, time_hint, category_id, sort_order) VALUES (?, ?, ?, ?, ?)'
    );
    const insertRoutineLog = db.prepare(
      'INSERT OR IGNORE INTO routine_logs (routine_id, date_j) VALUES (?, ?)'
    );
    for (const r of data.routines ?? []) {
      insertRoutine.run(String(r.id), String(r.title).slice(0, 150), String(r.timeHint ?? ''), r.categoryId ?? 'routine', Number(r.sortOrder) || 0);
      for (const d of r.completedDates ?? []) {
        insertRoutineLog.run(String(r.id), String(d));
      }
    }

    const insertMeeting = db.prepare(`
      INSERT INTO meetings (id, title, date_j, time_str, location, people_tags, notes, done, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    for (const m of data.meetings ?? []) {
      insertMeeting.run(
        String(m.id),
        String(m.title).slice(0, 200),
        String(m.dateJ),
        String(m.timeStr ?? ''),
        String(m.location ?? ''),
        JSON.stringify(Array.isArray(m.peopleTags) ? m.peopleTags.map(String) : []),
        String(m.notes ?? ''),
        m.done ? 1 : 0,
        m.createdAt || new Date().toISOString()
      );
    }

    const insertTrip = db.prepare(`
      INSERT INTO trips (id, title, destination, departure_date_j, prep_deadline_j, template_type, notes, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `);
    const insertTripItem = db.prepare(
      'INSERT INTO trip_items (id, trip_id, title, done, sort_order) VALUES (?, ?, ?, ?, ?)'
    );
    for (const tr of data.trips ?? []) {
      insertTrip.run(
        String(tr.id),
        String(tr.title).slice(0, 200),
        String(tr.destination ?? '').slice(0, 150),
        String(tr.departureDateJ),
        String(tr.prepDeadlineJ),
        String(tr.templateType ?? 'custom'),
        String(tr.notes ?? ''),
        tr.createdAt || new Date().toISOString()
      );
      for (const item of tr.items ?? []) {
        insertTripItem.run(String(item.id), String(tr.id), String(item.title).slice(0, 200), item.done ? 1 : 0, Number(item.sortOrder) || 0);
      }
    }

    const insertWorkout = db.prepare(`
      INSERT INTO workouts (id, title, workout_type, duration_min, weekdays, preferred_time, notes, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `);
    const insertWorkoutLog = db.prepare(
      'INSERT OR IGNORE INTO workout_logs (workout_id, date_j) VALUES (?, ?)'
    );
    for (const w of data.workouts ?? []) {
      insertWorkout.run(
        String(w.id),
        String(w.title).slice(0, 180),
        String(w.workoutType ?? 'عمومی').slice(0, 80),
        Math.max(5, Math.min(600, Number(w.durationMin) || 45)),
        JSON.stringify(Array.isArray(w.weekdays) ? w.weekdays.map(Number).filter((n) => n >= 0 && n <= 6) : []),
        String(w.preferredTime ?? ''),
        String(w.notes ?? ''),
        w.createdAt || new Date().toISOString()
      );
      for (const d of w.completedDates ?? []) {
        insertWorkoutLog.run(String(w.id), String(d));
      }
    }

    const insertSticky = db.prepare(`
      INSERT INTO sticky_notes (id, content, color, pinned, pos_x, pos_y, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `);
    const validColors = new Set(['amber', 'sage', 'sky', 'rose', 'violet', 'slate']);
    for (const sn of data.stickyNotes ?? []) {
      insertSticky.run(
        String(sn.id),
        String(sn.content ?? '').slice(0, 1500),
        validColors.has(sn.color) ? sn.color : 'amber',
        sn.pinned ? 1 : 0,
        Math.max(0, Math.min(4000, Math.round(Number(sn.posX) || 80))),
        Math.max(0, Math.min(3000, Math.round(Number(sn.posY) || 80))),
        sn.createdAt || new Date().toISOString()
      );
    }

    const insertImage = db.prepare(`
      INSERT INTO canvas_images (id, filename, mime_type, caption, pos_x, pos_y, width, height, pinned, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    const safeFileRe = /^img-[a-f0-9]{16}\.(png|jpg|jpeg|webp|gif)$/;
    for (const img of data.canvasImages ?? []) {
      if (!safeFileRe.test(String(img.filename))) continue;
      insertImage.run(
        String(img.id),
        String(img.filename),
        String(img.mimeType || 'image/png').slice(0, 40),
        String(img.caption ?? '').slice(0, 240),
        Math.max(0, Math.min(4000, Math.round(Number(img.posX) || 120))),
        Math.max(0, Math.min(3000, Math.round(Number(img.posY) || 120))),
        Math.max(140, Math.min(1400, Math.round(Number(img.width) || 340))),
        Math.max(100, Math.min(1200, Math.round(Number(img.height) || 240))),
        img.pinned ? 1 : 0,
        img.createdAt || new Date().toISOString()
      );
    }
  });

  tx();
}
