import 'dotenv/config';
import crypto from 'crypto';
import express, { type NextFunction, type Request, type Response } from 'express';
import fs from 'fs';
import multer from 'multer';
import path from 'path';
import { createServer as createViteServer } from 'vite';
import {
  db,
  getFullWorkspaceData,
  getSetting,
  hashPin,
  normalizeClockMode,
  normalizeTheme,
  replaceWorkspaceData,
  setSetting,
  UPLOAD_DIR,
  verifyPinHash,
} from './server/db';

const rawPort = Number(process.env.PORT);
const nginxPort = Number(process.env.NGINX_PORT);
const defaultAppPort = Number(process.env.DEFAULT_APP_PORT) || 3000;
const PORT = rawPort && rawPort !== nginxPort ? rawPort : defaultAppPort;
const SESSION_TTL_MS = 12 * 60 * 60 * 1000; // 12 hours
const MAX_UPLOAD_BYTES = 8 * 1024 * 1024; // 8 MB

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_UPLOAD_BYTES },
});

// In-memory session store (Bearer tokens issued on PIN login/setup)
const activeSessions = new Map<string, number>();
const authAttempts = new Map<string, { count: number; resetAt: number }>();

function checkRateLimit(ip: string): boolean {
  const now = Date.now();
  const entry = authAttempts.get(ip);
  if (!entry || now > entry.resetAt) {
    authAttempts.set(ip, { count: 1, resetAt: now + 60_000 });
    return true;
  }
  if (entry.count >= 8) {
    return false;
  }
  entry.count += 1;
  return true;
}

function issueSessionToken(): string {
  const token = crypto.randomBytes(32).toString('hex');
  activeSessions.set(token, Date.now() + SESSION_TTL_MS);
  return token;
}

function verifyBearerSession(req: Request, res: Response, next: NextFunction): void {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'احراز هویت الزامی است.' });
    return;
  }
  const token = authHeader.slice(7).trim();
  const expiresAt = activeSessions.get(token);
  if (!expiresAt || Date.now() > expiresAt) {
    activeSessions.delete(token);
    res.status(401).json({ error: 'نشست شما منقضی شده است. لطفاً مجدداً پین‌کد را وارد کنید.' });
    return;
  }
  activeSessions.set(token, Date.now() + SESSION_TTL_MS);
  next();
}

function getEnvPinOverride(): string | null {
  const envPin = process.env.APP_PIN?.trim();
  return envPin && isValidPinFormat(envPin) ? envPin : null;
}

function isValidPinFormat(pin: unknown): pin is string {
  return typeof pin === 'string' && /^\d{4,8}$/.test(pin);
}

function makeId(prefix: string): string {
  return `${prefix}-${crypto.randomBytes(6).toString('hex')}`;
}

function isValidHexColor(val: unknown): val is string {
  return typeof val === 'string' && /^#[0-9A-Fa-f]{6}$/.test(val);
}

function isValidJalaliDate(val: unknown): val is string {
  return typeof val === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(val);
}

// Strict magic-byte image sniffing (blocks SVG/HTML/scripts completely)
function sniffImageFormat(buf: Buffer): { ext: string; mime: string } | null {
  if (buf.length < 12) return null;
  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buf[0] === 0x89 &&
    buf[1] === 0x50 &&
    buf[2] === 0x4e &&
    buf[3] === 0x47 &&
    buf[4] === 0x0d &&
    buf[5] === 0x0a &&
    buf[6] === 0x1a &&
    buf[7] === 0x0a
  ) {
    return { ext: 'png', mime: 'image/png' };
  }
  // JPEG: FF D8 FF
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    return { ext: 'jpg', mime: 'image/jpeg' };
  }
  // GIF: GIF87a / GIF89a
  if (
    buf[0] === 0x47 &&
    buf[1] === 0x49 &&
    buf[2] === 0x46 &&
    buf[3] === 0x38 &&
    (buf[4] === 0x37 || buf[4] === 0x39) &&
    buf[5] === 0x61
  ) {
    return { ext: 'gif', mime: 'image/gif' };
  }
  // WEBP: RIFF....WEBP
  if (
    buf.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buf.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return { ext: 'webp', mime: 'image/webp' };
  }
  return null;
}

const SAFE_UPLOAD_FILENAME = /^img-[a-f0-9]{16}\.(png|jpg|jpeg|webp|gif)$/;

function resolveSafeUploadPath(filename: string): string | null {
  if (!SAFE_UPLOAD_FILENAME.test(filename)) return null;
  const resolved = path.resolve(UPLOAD_DIR, filename);
  if (!resolved.startsWith(UPLOAD_DIR + path.sep)) return null;
  return resolved;
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '5mb' }));

  // Healthcheck for Liara
  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  // --- Auth & PIN Lock Endpoints ---
  app.get('/api/auth/status', (_req, res) => {
    const envPin = getEnvPinOverride();
    const savedHash = getSetting('pin_hash');
    res.json({
      isPinConfigured: Boolean(envPin || savedHash),
      isEnvManaged: Boolean(envPin),
    });
  });

  app.post('/api/auth/setup', (req, res) => {
    const ip = req.ip || 'local';
    if (!checkRateLimit(ip)) {
      res.status(429).json({ error: 'تعداد تلاش بیش از حد مجاز است. یک دقیقه دیگر تلاش کنید.' });
      return;
    }

    const envPin = getEnvPinOverride();
    const savedHash = getSetting('pin_hash');
    if (envPin || savedHash) {
      res.status(409).json({ error: 'پین‌کد قبلاً تنظیم شده است.' });
      return;
    }

    const { pin } = req.body ?? {};
    if (!isValidPinFormat(pin)) {
      res.status(400).json({ error: 'پین‌کد باید بین ۴ تا ۸ رقم عددی باشد.' });
      return;
    }

    setSetting('pin_hash', hashPin(pin));
    const token = issueSessionToken();
    res.json({ token });
  });

  app.post('/api/auth/login', (req, res) => {
    const ip = req.ip || 'local';
    if (!checkRateLimit(ip)) {
      res.status(429).json({ error: 'تعداد تلاش بیش از حد مجاز است. یک دقیقه دیگر تلاش کنید.' });
      return;
    }

    const { pin } = req.body ?? {};
    if (typeof pin !== 'string' || !pin) {
      res.status(400).json({ error: 'پین‌کد نامعتبر است.' });
      return;
    }

    const envPin = getEnvPinOverride();
    let valid = false;

    if (envPin) {
      const a = Buffer.from(pin);
      const b = Buffer.from(envPin);
      valid = a.length === b.length && crypto.timingSafeEqual(a, b);
    } else {
      const savedHash = getSetting('pin_hash');
      if (!savedHash) {
        res.status(400).json({ error: 'هنوز پین‌کدی تعریف نشده است.' });
        return;
      }
      valid = verifyPinHash(pin, savedHash);
    }

    if (!valid) {
      res.status(401).json({ error: 'پین‌کد وارد شده نادرست است.' });
      return;
    }

    authAttempts.delete(ip);
    const token = issueSessionToken();
    res.json({ token });
  });

  app.post('/api/auth/logout', verifyBearerSession, (req, res) => {
    const token = (req.headers.authorization || '').slice(7).trim();
    activeSessions.delete(token);
    res.json({ ok: true });
  });

  app.post('/api/auth/change-pin', verifyBearerSession, (req, res) => {
    const envPin = getEnvPinOverride();
    if (envPin) {
      res.status(400).json({
        error: 'پین‌کد از طریق متغیر محیطی APP_PIN مدیریت می‌شود و از تنظیمات قابل تغییر نیست.',
      });
      return;
    }

    const { currentPin, newPin } = req.body ?? {};
    if (!isValidPinFormat(newPin)) {
      res.status(400).json({ error: 'پین‌کد جدید باید بین ۴ تا ۸ رقم عددی باشد.' });
      return;
    }
    const savedHash = getSetting('pin_hash');
    if (!savedHash || typeof currentPin !== 'string' || !verifyPinHash(currentPin, savedHash)) {
      res.status(401).json({ error: 'پین‌کد فعلی نادرست است.' });
      return;
    }

    setSetting('pin_hash', hashPin(newPin));
    res.json({ ok: true });
  });

  // --- Protected Workspace API ---
  const api = express.Router();
  api.use(verifyBearerSession);

  api.get('/workspace', (_req, res) => {
    res.json(getFullWorkspaceData());
  });

  api.patch('/settings', (req, res) => {
    const { theme, clockMode, showAnalytics, notificationsEnabled, focusCustomText } =
      req.body ?? {};
    if (typeof theme === 'string') {
      setSetting('theme', normalizeTheme(theme));
    }
    if (typeof clockMode === 'string') {
      setSetting('clock_mode', normalizeClockMode(clockMode));
    }
    if (typeof showAnalytics === 'boolean') {
      setSetting('show_analytics', showAnalytics ? 'true' : 'false');
    }
    if (typeof notificationsEnabled === 'boolean') {
      setSetting('notifications_enabled', notificationsEnabled ? 'true' : 'false');
    }
    if (typeof focusCustomText === 'string') {
      setSetting('focus_custom_text', focusCustomText.slice(0, 300));
    }
    res.json(getFullWorkspaceData().settings);
  });

  // Categories
  api.post('/categories', (req, res) => {
    const { name, color } = req.body ?? {};
    if (typeof name !== 'string' || !name.trim()) {
      res.status(400).json({ error: 'نام دسته‌بندی الزامی است.' });
      return;
    }
    const id = makeId('cat');
    const safeColor = isValidHexColor(color) ? color : '#0D9488';
    const maxOrder = (
      db.prepare('SELECT COALESCE(MAX(sort_order), 0) as m FROM categories').get() as { m: number }
    ).m;
    db.prepare(
      'INSERT INTO categories (id, name, color, is_default, sort_order) VALUES (?, ?, ?, 0, ?)'
    ).run(id, name.trim().slice(0, 60), safeColor, maxOrder + 1);
    res.status(201).json({
      id,
      name: name.trim().slice(0, 60),
      color: safeColor,
      isDefault: false,
      sortOrder: maxOrder + 1,
    });
  });

  api.patch('/categories/:id', (req, res) => {
    const { id } = req.params;
    const { name, color } = req.body ?? {};
    const existing = db.prepare('SELECT * FROM categories WHERE id = ?').get(id);
    if (!existing) {
      res.status(404).json({ error: 'دسته‌بندی یافت نشد.' });
      return;
    }
    if (typeof name === 'string' && name.trim()) {
      db.prepare('UPDATE categories SET name = ? WHERE id = ?').run(name.trim().slice(0, 60), id);
    }
    if (isValidHexColor(color)) {
      db.prepare('UPDATE categories SET color = ? WHERE id = ?').run(color, id);
    }
    res.json({ ok: true });
  });

  api.delete('/categories/:id', (req, res) => {
    const { id } = req.params;
    db.prepare('UPDATE tasks SET category_id = NULL WHERE category_id = ?').run(id);
    db.prepare('UPDATE goals SET category_id = NULL WHERE category_id = ?').run(id);
    db.prepare('DELETE FROM categories WHERE id = ?').run(id);
    res.json({ ok: true });
  });

  // Goals & Subtasks
  api.post('/goals', (req, res) => {
    const { title, description, horizon, deadlineJ, categoryId, subtasks } = req.body ?? {};
    if (typeof title !== 'string' || !title.trim() || !isValidJalaliDate(deadlineJ)) {
      res.status(400).json({ error: 'عنوان هدف و تاریخ ددلاین شمسی الزامی است.' });
      return;
    }
    const safeHorizon = horizon === '6m' || horizon === '1y' || horizon === '1.5y' ? horizon : '6m';
    const id = makeId('goal');
    const nowIso = new Date().toISOString();

    const tx = db.transaction(() => {
      db.prepare(
        'INSERT INTO goals (id, title, description, horizon, deadline_j, category_id, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)'
      ).run(
        id,
        title.trim().slice(0, 200),
        typeof description === 'string' ? description.trim().slice(0, 1000) : '',
        safeHorizon,
        deadlineJ,
        typeof categoryId === 'string' && categoryId ? categoryId : null,
        nowIso
      );

      if (Array.isArray(subtasks)) {
        const insSub = db.prepare(
          'INSERT INTO goal_subtasks (id, goal_id, title, done, sort_order) VALUES (?, ?, ?, 0, ?)'
        );
        subtasks.forEach((st, idx) => {
          if (typeof st === 'string' && st.trim()) {
            insSub.run(makeId('gs'), id, st.trim().slice(0, 200), idx + 1);
          }
        });
      }
    });
    tx();
    res.status(201).json({ id });
  });

  api.patch('/goals/:id', (req, res) => {
    const { id } = req.params;
    const { title, description, horizon, deadlineJ, categoryId } = req.body ?? {};
    const existing = db.prepare('SELECT id FROM goals WHERE id = ?').get(id);
    if (!existing) {
      res.status(404).json({ error: 'هدف یافت نشد.' });
      return;
    }
    if (typeof title === 'string' && title.trim()) {
      db.prepare('UPDATE goals SET title = ? WHERE id = ?').run(title.trim().slice(0, 200), id);
    }
    if (typeof description === 'string') {
      db.prepare('UPDATE goals SET description = ? WHERE id = ?').run(description.trim().slice(0, 1000), id);
    }
    if (horizon === '6m' || horizon === '1y' || horizon === '1.5y') {
      db.prepare('UPDATE goals SET horizon = ? WHERE id = ?').run(horizon, id);
    }
    if (isValidJalaliDate(deadlineJ)) {
      db.prepare('UPDATE goals SET deadline_j = ? WHERE id = ?').run(deadlineJ, id);
    }
    if (categoryId === null || typeof categoryId === 'string') {
      db.prepare('UPDATE goals SET category_id = ? WHERE id = ?').run(categoryId || null, id);
    }
    res.json({ ok: true });
  });

  api.delete('/goals/:id', (req, res) => {
    db.prepare('DELETE FROM goals WHERE id = ?').run(req.params.id);
    res.json({ ok: true });
  });

  api.post('/goals/:goalId/subtasks', (req, res) => {
    const { goalId } = req.params;
    const { title } = req.body ?? {};
    if (typeof title !== 'string' || !title.trim()) {
      res.status(400).json({ error: 'عنوان زیرتسک الزامی است.' });
      return;
    }
    const maxOrder = (
      db
        .prepare('SELECT COALESCE(MAX(sort_order), 0) as m FROM goal_subtasks WHERE goal_id = ?')
        .get(goalId) as { m: number }
    ).m;
    const id = makeId('gs');
    db.prepare(
      'INSERT INTO goal_subtasks (id, goal_id, title, done, sort_order) VALUES (?, ?, ?, 0, ?)'
    ).run(id, goalId, title.trim().slice(0, 200), maxOrder + 1);
    res.status(201).json({ id });
  });

  api.patch('/subtasks/:id', (req, res) => {
    const { id } = req.params;
    const { done, title } = req.body ?? {};
    if (typeof done === 'boolean') {
      db.prepare('UPDATE goal_subtasks SET done = ? WHERE id = ?').run(done ? 1 : 0, id);
    }
    if (typeof title === 'string' && title.trim()) {
      db.prepare('UPDATE goal_subtasks SET title = ? WHERE id = ?').run(title.trim().slice(0, 200), id);
    }
    res.json({ ok: true });
  });

  api.delete('/subtasks/:id', (req, res) => {
    db.prepare('DELETE FROM goal_subtasks WHERE id = ?').run(req.params.id);
    res.json({ ok: true });
  });

  // Tasks
  api.post('/tasks', (req, res) => {
    const { title, notes, dueDateJ, dueTime, priority, categoryId, peopleTags, isFocus } =
      req.body ?? {};
    if (typeof title !== 'string' || !title.trim()) {
      res.status(400).json({ error: 'عنوان کار الزامی است.' });
      return;
    }
    const id = makeId('task');
    const safePriority = priority === 'high' || priority === 'medium' ? priority : 'normal';
    const safeDueDate = isValidJalaliDate(dueDateJ) ? dueDateJ : null;
    const safeDueTime = typeof dueTime === 'string' && /^\d{2}:\d{2}$/.test(dueTime) ? dueTime : null;
    const safePeople = Array.isArray(peopleTags)
      ? peopleTags.map((p) => String(p).trim()).filter(Boolean).slice(0, 12)
      : [];

    const tx = db.transaction(() => {
      if (isFocus) {
        db.prepare('UPDATE tasks SET is_focus = 0').run();
      }
      db.prepare(`
        INSERT INTO tasks (id, title, notes, due_date_j, due_time, priority, category_id, done, completed_at_j, people_tags, is_focus, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, 0, NULL, ?, ?, ?)
      `).run(
        id,
        title.trim().slice(0, 250),
        typeof notes === 'string' ? notes.trim().slice(0, 2000) : '',
        safeDueDate,
        safeDueTime,
        safePriority,
        typeof categoryId === 'string' && categoryId ? categoryId : null,
        JSON.stringify(safePeople),
        isFocus ? 1 : 0,
        new Date().toISOString()
      );
    });
    tx();
    res.status(201).json({ id });
  });

  api.patch('/tasks/:id', (req, res) => {
    const { id } = req.params;
    const existing = db.prepare('SELECT id FROM tasks WHERE id = ?').get(id);
    if (!existing) {
      res.status(404).json({ error: 'کار مورد نظر یافت نشد.' });
      return;
    }

    const {
      title,
      notes,
      dueDateJ,
      dueTime,
      priority,
      categoryId,
      done,
      completedAtJ,
      peopleTags,
      isFocus,
    } = req.body ?? {};

    const tx = db.transaction(() => {
      if (typeof title === 'string' && title.trim()) {
        db.prepare('UPDATE tasks SET title = ? WHERE id = ?').run(title.trim().slice(0, 250), id);
      }
      if (typeof notes === 'string') {
        db.prepare('UPDATE tasks SET notes = ? WHERE id = ?').run(notes.trim().slice(0, 2000), id);
      }
      if (dueDateJ === null) {
        db.prepare('UPDATE tasks SET due_date_j = NULL WHERE id = ?').run(id);
      } else if (isValidJalaliDate(dueDateJ)) {
        db.prepare('UPDATE tasks SET due_date_j = ? WHERE id = ?').run(dueDateJ, id);
      }
      if (dueTime === null || dueTime === '') {
        db.prepare('UPDATE tasks SET due_time = NULL WHERE id = ?').run(id);
      } else if (typeof dueTime === 'string' && /^\d{2}:\d{2}$/.test(dueTime)) {
        db.prepare('UPDATE tasks SET due_time = ? WHERE id = ?').run(dueTime, id);
      }
      if (priority === 'high' || priority === 'medium' || priority === 'normal') {
        db.prepare('UPDATE tasks SET priority = ? WHERE id = ?').run(priority, id);
      }
      if (categoryId === null || typeof categoryId === 'string') {
        db.prepare('UPDATE tasks SET category_id = ? WHERE id = ?').run(categoryId || null, id);
      }
      if (typeof done === 'boolean') {
        db.prepare('UPDATE tasks SET done = ?, completed_at_j = ? WHERE id = ?').run(
          done ? 1 : 0,
          done && isValidJalaliDate(completedAtJ) ? completedAtJ : null,
          id
        );
      }
      if (Array.isArray(peopleTags)) {
        const safePeople = peopleTags.map((p) => String(p).trim()).filter(Boolean).slice(0, 12);
        db.prepare('UPDATE tasks SET people_tags = ? WHERE id = ?').run(
          JSON.stringify(safePeople),
          id
        );
      }
      if (typeof isFocus === 'boolean') {
        if (isFocus) {
          db.prepare('UPDATE tasks SET is_focus = 0').run();
        }
        db.prepare('UPDATE tasks SET is_focus = ? WHERE id = ?').run(isFocus ? 1 : 0, id);
      }
    });
    tx();
    res.json({ ok: true });
  });

  api.delete('/tasks/:id', (req, res) => {
    db.prepare('DELETE FROM tasks WHERE id = ?').run(req.params.id);
    res.json({ ok: true });
  });

  // Day Notes
  api.put('/day-notes/:dateJ', (req, res) => {
    const { dateJ } = req.params;
    if (!isValidJalaliDate(dateJ)) {
      res.status(400).json({ error: 'تاریخ نامعتبر است.' });
      return;
    }
    const content = typeof req.body?.content === 'string' ? req.body.content.slice(0, 4000) : '';
    const updatedAt = new Date().toISOString();
    db.prepare(`
      INSERT INTO day_notes (date_j, content, updated_at) VALUES (?, ?, ?)
      ON CONFLICT(date_j) DO UPDATE SET content = excluded.content, updated_at = excluded.updated_at
    `).run(dateJ, content, updatedAt);
    res.json({ dateJ, content, updatedAt });
  });

  // Routines
  api.post('/routines', (req, res) => {
    const { title, timeHint, categoryId } = req.body ?? {};
    if (typeof title !== 'string' || !title.trim()) {
      res.status(400).json({ error: 'عنوان روتین الزامی است.' });
      return;
    }
    const id = makeId('rt');
    const maxOrder = (
      db.prepare('SELECT COALESCE(MAX(sort_order), 0) as m FROM routines').get() as { m: number }
    ).m;
    db.prepare(
      'INSERT INTO routines (id, title, time_hint, category_id, sort_order) VALUES (?, ?, ?, ?, ?)'
    ).run(
      id,
      title.trim().slice(0, 150),
      typeof timeHint === 'string' ? timeHint.trim().slice(0, 50) : '',
      typeof categoryId === 'string' && categoryId ? categoryId : 'routine',
      maxOrder + 1
    );
    res.status(201).json({ id });
  });

  api.post('/routines/:id/toggle', (req, res) => {
    const { id } = req.params;
    const { dateJ } = req.body ?? {};
    if (!isValidJalaliDate(dateJ)) {
      res.status(400).json({ error: 'تاریخ نامعتبر است.' });
      return;
    }
    const existing = db
      .prepare('SELECT 1 FROM routine_logs WHERE routine_id = ? AND date_j = ?')
      .get(id, dateJ);
    if (existing) {
      db.prepare('DELETE FROM routine_logs WHERE routine_id = ? AND date_j = ?').run(id, dateJ);
      res.json({ completed: false });
    } else {
      db.prepare('INSERT INTO routine_logs (routine_id, date_j) VALUES (?, ?)').run(id, dateJ);
      res.json({ completed: true });
    }
  });

  api.delete('/routines/:id', (req, res) => {
    db.prepare('DELETE FROM routines WHERE id = ?').run(req.params.id);
    res.json({ ok: true });
  });

  // Meetings
  api.post('/meetings', (req, res) => {
    const { title, dateJ, timeStr, location, peopleTags, notes } = req.body ?? {};
    if (typeof title !== 'string' || !title.trim() || !isValidJalaliDate(dateJ)) {
      res.status(400).json({ error: 'عنوان جلسه و تاریخ شمسی الزامی است.' });
      return;
    }
    const id = makeId('mt');
    const safePeople = Array.isArray(peopleTags)
      ? peopleTags.map((p) => String(p).trim()).filter(Boolean).slice(0, 15)
      : [];
    db.prepare(`
      INSERT INTO meetings (id, title, date_j, time_str, location, people_tags, notes, done, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?)
    `).run(
      id,
      title.trim().slice(0, 200),
      dateJ,
      typeof timeStr === 'string' ? timeStr.trim().slice(0, 20) : '',
      typeof location === 'string' ? location.trim().slice(0, 120) : '',
      JSON.stringify(safePeople),
      typeof notes === 'string' ? notes.trim().slice(0, 1500) : '',
      new Date().toISOString()
    );
    res.status(201).json({ id });
  });

  api.patch('/meetings/:id', (req, res) => {
    const { id } = req.params;
    const { title, dateJ, timeStr, location, peopleTags, notes, done } = req.body ?? {};
    if (typeof title === 'string' && title.trim()) {
      db.prepare('UPDATE meetings SET title = ? WHERE id = ?').run(title.trim().slice(0, 200), id);
    }
    if (isValidJalaliDate(dateJ)) {
      db.prepare('UPDATE meetings SET date_j = ? WHERE id = ?').run(dateJ, id);
    }
    if (typeof timeStr === 'string') {
      db.prepare('UPDATE meetings SET time_str = ? WHERE id = ?').run(timeStr.trim().slice(0, 20), id);
    }
    if (typeof location === 'string') {
      db.prepare('UPDATE meetings SET location = ? WHERE id = ?').run(location.trim().slice(0, 120), id);
    }
    if (Array.isArray(peopleTags)) {
      const safePeople = peopleTags.map((p) => String(p).trim()).filter(Boolean).slice(0, 15);
      db.prepare('UPDATE meetings SET people_tags = ? WHERE id = ?').run(
        JSON.stringify(safePeople),
        id
      );
    }
    if (typeof notes === 'string') {
      db.prepare('UPDATE meetings SET notes = ? WHERE id = ?').run(notes.trim().slice(0, 1500), id);
    }
    if (typeof done === 'boolean') {
      db.prepare('UPDATE meetings SET done = ? WHERE id = ?').run(done ? 1 : 0, id);
    }
    res.json({ ok: true });
  });

  api.delete('/meetings/:id', (req, res) => {
    db.prepare('DELETE FROM meetings WHERE id = ?').run(req.params.id);
    res.json({ ok: true });
  });

  // Trips & Checklist Items
  api.post('/trips', (req, res) => {
    const { title, destination, departureDateJ, prepDeadlineJ, templateType, notes, items } =
      req.body ?? {};
    if (
      typeof title !== 'string' ||
      !title.trim() ||
      !isValidJalaliDate(departureDateJ) ||
      !isValidJalaliDate(prepDeadlineJ)
    ) {
      res.status(400).json({ error: 'اطلاعات سفر و تاریخ‌های شمسی الزامی است.' });
      return;
    }
    const id = makeId('trip');
    const tx = db.transaction(() => {
      db.prepare(`
        INSERT INTO trips (id, title, destination, departure_date_j, prep_deadline_j, template_type, notes, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        id,
        title.trim().slice(0, 200),
        typeof destination === 'string' ? destination.trim().slice(0, 150) : '',
        departureDateJ,
        prepDeadlineJ,
        typeof templateType === 'string' ? templateType.slice(0, 40) : 'custom',
        typeof notes === 'string' ? notes.trim().slice(0, 1000) : '',
        new Date().toISOString()
      );
      if (Array.isArray(items)) {
        const insItem = db.prepare(
          'INSERT INTO trip_items (id, trip_id, title, done, sort_order) VALUES (?, ?, ?, 0, ?)'
        );
        items.forEach((it, idx) => {
          if (typeof it === 'string' && it.trim()) {
            insItem.run(makeId('ti'), id, it.trim().slice(0, 200), idx + 1);
          }
        });
      }
    });
    tx();
    res.status(201).json({ id });
  });

  api.delete('/trips/:id', (req, res) => {
    db.prepare('DELETE FROM trips WHERE id = ?').run(req.params.id);
    res.json({ ok: true });
  });

  api.post('/trips/:tripId/items', (req, res) => {
    const { tripId } = req.params;
    const { title } = req.body ?? {};
    if (typeof title !== 'string' || !title.trim()) {
      res.status(400).json({ error: 'عنوان آیتم چک‌لیست الزامی است.' });
      return;
    }
    const maxOrder = (
      db
        .prepare('SELECT COALESCE(MAX(sort_order), 0) as m FROM trip_items WHERE trip_id = ?')
        .get(tripId) as { m: number }
    ).m;
    const id = makeId('ti');
    db.prepare(
      'INSERT INTO trip_items (id, trip_id, title, done, sort_order) VALUES (?, ?, ?, 0, ?)'
    ).run(id, tripId, title.trim().slice(0, 200), maxOrder + 1);
    res.status(201).json({ id });
  });

  api.patch('/trip-items/:id', (req, res) => {
    const { id } = req.params;
    const { done } = req.body ?? {};
    if (typeof done === 'boolean') {
      db.prepare('UPDATE trip_items SET done = ? WHERE id = ?').run(done ? 1 : 0, id);
    }
    res.json({ ok: true });
  });

  api.delete('/trip-items/:id', (req, res) => {
    db.prepare('DELETE FROM trip_items WHERE id = ?').run(req.params.id);
    res.json({ ok: true });
  });

  // Workouts
  api.post('/workouts', (req, res) => {
    const { title, workoutType, durationMin, weekdays, preferredTime, notes } = req.body ?? {};
    if (typeof title !== 'string' || !title.trim()) {
      res.status(400).json({ error: 'عنوان برنامه ورزشی الزامی است.' });
      return;
    }
    const id = makeId('wk');
    const safeWeekdays = Array.isArray(weekdays)
      ? Array.from(new Set(weekdays.map(Number).filter((n) => Number.isInteger(n) && n >= 0 && n <= 6)))
      : [];
    db.prepare(`
      INSERT INTO workouts (id, title, workout_type, duration_min, weekdays, preferred_time, notes, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      id,
      title.trim().slice(0, 180),
      typeof workoutType === 'string' && workoutType.trim() ? workoutType.trim().slice(0, 60) : 'عمومی',
      Math.max(5, Math.min(600, Number(durationMin) || 45)),
      JSON.stringify(safeWeekdays),
      typeof preferredTime === 'string' ? preferredTime.trim().slice(0, 20) : '',
      typeof notes === 'string' ? notes.trim().slice(0, 800) : '',
      new Date().toISOString()
    );
    res.status(201).json({ id });
  });

  api.post('/workouts/:id/toggle', (req, res) => {
    const { id } = req.params;
    const { dateJ } = req.body ?? {};
    if (!isValidJalaliDate(dateJ)) {
      res.status(400).json({ error: 'تاریخ نامعتبر است.' });
      return;
    }
    const existing = db
      .prepare('SELECT 1 FROM workout_logs WHERE workout_id = ? AND date_j = ?')
      .get(id, dateJ);
    if (existing) {
      db.prepare('DELETE FROM workout_logs WHERE workout_id = ? AND date_j = ?').run(id, dateJ);
      res.json({ completed: false });
    } else {
      db.prepare('INSERT INTO workout_logs (workout_id, date_j) VALUES (?, ?)').run(id, dateJ);
      res.json({ completed: true });
    }
  });

  api.delete('/workouts/:id', (req, res) => {
    db.prepare('DELETE FROM workouts WHERE id = ?').run(req.params.id);
    res.json({ ok: true });
  });

  // Sticky Notes (Infinite Canvas coordinates up to 4000x3000)
  api.post('/sticky-notes', (req, res) => {
    const { content, color, pinned, posX, posY } = req.body ?? {};
    const validColors = new Set(['amber', 'sage', 'sky', 'rose', 'violet', 'slate']);
    const id = makeId('sn');
    db.prepare(`
      INSERT INTO sticky_notes (id, content, color, pinned, pos_x, pos_y, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `).run(
      id,
      typeof content === 'string' ? content.slice(0, 1500) : '',
      validColors.has(color) ? color : 'amber',
      pinned ? 1 : 0,
      Math.max(0, Math.min(4000, Math.round(Number(posX) || 120))),
      Math.max(0, Math.min(3000, Math.round(Number(posY) || 120))),
      new Date().toISOString()
    );
    res.status(201).json({ id });
  });

  api.patch('/sticky-notes/:id', (req, res) => {
    const { id } = req.params;
    const { content, color, pinned, posX, posY } = req.body ?? {};
    const validColors = new Set(['amber', 'sage', 'sky', 'rose', 'violet', 'slate']);
    if (typeof content === 'string') {
      db.prepare('UPDATE sticky_notes SET content = ? WHERE id = ?').run(content.slice(0, 1500), id);
    }
    if (validColors.has(color)) {
      db.prepare('UPDATE sticky_notes SET color = ? WHERE id = ?').run(color, id);
    }
    if (typeof pinned === 'boolean') {
      db.prepare('UPDATE sticky_notes SET pinned = ? WHERE id = ?').run(pinned ? 1 : 0, id);
    }
    if (typeof posX === 'number' && typeof posY === 'number') {
      db.prepare('UPDATE sticky_notes SET pos_x = ?, pos_y = ? WHERE id = ?').run(
        Math.max(0, Math.min(4000, Math.round(posX))),
        Math.max(0, Math.min(3000, Math.round(posY))),
        id
      );
    }
    res.json({ ok: true });
  });

  api.delete('/sticky-notes/:id', (req, res) => {
    db.prepare('DELETE FROM sticky_notes WHERE id = ?').run(req.params.id);
    res.json({ ok: true });
  });

  // Canvas Images & Screenshots (/data/uploads)
  api.post('/canvas-images', upload.single('image'), (req, res) => {
    const file = req.file;
    if (!file || !file.buffer) {
      res.status(400).json({ error: 'فایل تصویر ارسال نشده است.' });
      return;
    }

    const detected = sniffImageFormat(file.buffer);
    if (!detected) {
      res.status(400).json({ error: 'فقط فرمت‌های تصویری PNG، JPG، WEBP و GIF مجاز هستند.' });
      return;
    }

    const filename = `img-${crypto.randomBytes(8).toString('hex')}.${detected.ext}`;
    const targetPath = resolveSafeUploadPath(filename);
    if (!targetPath) {
      res.status(500).json({ error: 'خطا در مسیر ذخیره‌سازی فایل.' });
      return;
    }

    fs.writeFileSync(targetPath, file.buffer);

    const id = makeId('cimg');
    const posX = Math.max(0, Math.min(4000, Math.round(Number(req.body?.posX) || 160)));
    const posY = Math.max(0, Math.min(3000, Math.round(Number(req.body?.posY) || 160)));
    const width = Math.max(160, Math.min(1200, Math.round(Number(req.body?.width) || 340)));
    const height = Math.max(120, Math.min(1000, Math.round(Number(req.body?.height) || 240)));
    const caption = typeof req.body?.caption === 'string' ? req.body.caption.slice(0, 240) : '';
    const createdAt = new Date().toISOString();

    db.prepare(`
      INSERT INTO canvas_images (id, filename, mime_type, caption, pos_x, pos_y, width, height, pinned, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, ?)
    `).run(id, filename, detected.mime, caption, posX, posY, width, height, createdAt);

    res.status(201).json({
      id,
      filename,
      mimeType: detected.mime,
      caption,
      posX,
      posY,
      width,
      height,
      pinned: false,
      createdAt,
    });
  });

  api.get('/uploads/:filename', (req, res) => {
    const safePath = resolveSafeUploadPath(req.params.filename);
    if (!safePath || !fs.existsSync(safePath)) {
      res.status(404).json({ error: 'تصویر یافت نشد.' });
      return;
    }
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'private, max-age=3600');
    res.sendFile(safePath);
  });

  api.patch('/canvas-images/:id', (req, res) => {
    const { id } = req.params;
    const { caption, posX, posY, width, height, pinned } = req.body ?? {};
    if (typeof caption === 'string') {
      db.prepare('UPDATE canvas_images SET caption = ? WHERE id = ?').run(caption.slice(0, 240), id);
    }
    if (typeof pinned === 'boolean') {
      db.prepare('UPDATE canvas_images SET pinned = ? WHERE id = ?').run(pinned ? 1 : 0, id);
    }
    if (typeof posX === 'number' && typeof posY === 'number') {
      db.prepare('UPDATE canvas_images SET pos_x = ?, pos_y = ? WHERE id = ?').run(
        Math.max(0, Math.min(4000, Math.round(posX))),
        Math.max(0, Math.min(3000, Math.round(posY))),
        id
      );
    }
    if (typeof width === 'number' && typeof height === 'number') {
      db.prepare('UPDATE canvas_images SET width = ?, height = ? WHERE id = ?').run(
        Math.max(160, Math.min(1400, Math.round(width))),
        Math.max(120, Math.min(1200, Math.round(height))),
        id
      );
    }
    res.json({ ok: true });
  });

  api.delete('/canvas-images/:id', (req, res) => {
    const row = db
      .prepare('SELECT filename FROM canvas_images WHERE id = ?')
      .get(req.params.id) as { filename: string } | undefined;
    db.prepare('DELETE FROM canvas_images WHERE id = ?').run(req.params.id);
    if (row?.filename) {
      const safePath = resolveSafeUploadPath(row.filename);
      if (safePath && fs.existsSync(safePath)) {
        try {
          fs.unlinkSync(safePath);
        } catch {
          // Ignore file removal errors
        }
      }
    }
    res.json({ ok: true });
  });

  // Backup Export & Import (JSON)
  api.get('/backup/export', (_req, res) => {
    const payload = {
      version: 2,
      exportedAt: new Date().toISOString(),
      workspace: getFullWorkspaceData(),
    };
    res.json(payload);
  });

  api.post('/backup/import', (req, res) => {
    const body = req.body;
    const workspace = body?.workspace ?? body;
    if (
      !workspace ||
      typeof workspace !== 'object' ||
      !Array.isArray(workspace.categories) ||
      !Array.isArray(workspace.tasks)
    ) {
      res.status(400).json({ error: 'ساختار فایل پشتیبان JSON معتبر نیست.' });
      return;
    }
    replaceWorkspaceData(workspace);
    res.json(getFullWorkspaceData());
  });

  // Multer error handler
  api.use((err: unknown, _req: Request, res: Response, next: NextFunction) => {
    if (err instanceof multer.MulterError) {
      res.status(400).json({ error: 'حجم تصویر بیش از حد مجاز (۸ مگابایت) است.' });
      return;
    }
    next(err);
  });

  app.use('/api', api);

  // Serve frontend (Vite middleware in dev, dist in prod with proper cache headers)
  if (process.env.NODE_ENV === 'production') {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(
      '/assets',
      express.static(path.join(distDir, 'assets'), {
        maxAge: '1y',
        immutable: true,
      })
    );
    app.use(
      express.static(distDir, {
        setHeaders: (res, filePath) => {
          if (filePath.endsWith('.html')) {
            res.setHeader('Cache-Control', 'no-cache');
          } else if (/\.(woff2|woff|svg|png|jpg|jpeg|webp|ico)$/i.test(filePath)) {
            res.setHeader('Cache-Control', 'public, max-age=86400');
          }
        },
      })
    );
    app.get('*', (_req, res) => {
      res.setHeader('Cache-Control', 'no-cache');
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Mohammadreza Daily Planner running on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
