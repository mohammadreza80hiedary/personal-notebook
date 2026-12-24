import { useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  BarChart3,
  Bell,
  Clock,
  Download,
  Lock,
  Palette,
  Plus,
  Shield,
  Trash2,
  Upload,
} from 'lucide-react';
import { motion } from 'framer-motion';
import type { AppSettings, Category, ClockMode } from '../types';
import { api, ApiError, clearLocalCache } from '../services/api';
import { toEnglishDigits } from '../utils/jalali';
import { THEMES } from '../utils/themes';
import { SPRING_SNAPPY, staggerContainer, staggerItem } from '../utils/motion';

interface SettingsViewProps {
  settings: AppSettings;
  categories: Category[];
  isEnvPinManaged: boolean;
  onUpdateSettings: (patch: Partial<AppSettings>) => Promise<void>;
  onCreateCategory: (name: string, color: string) => Promise<void>;
  onUpdateCategory: (id: string, patch: { name?: string; color?: string }) => Promise<void>;
  onDeleteCategory: (id: string) => Promise<void>;
  onExportBackup: () => Promise<void>;
  onImportBackup: (json: unknown) => Promise<void>;
  onLockDashboard: () => void;
  onNotifyToast: (msg: string) => void;
}

const PRESET_COLORS = [
  '#3B82F6',
  '#0D9488',
  '#16A34A',
  '#D97706',
  '#8B5CF6',
  '#DC2626',
  '#DB2777',
  '#64748B',
];

const CLOCK_MODES: Array<{ value: ClockMode; label: string; desc: string }> = [
  { value: 'minute', label: 'هر دقیقه (پیش‌فرض)', desc: 'سبک و هماهنگ با تغییر دقیقه بدون فشار به پردازنده' },
  { value: 'second', label: 'نمایش دقیق ثانیه', desc: 'نمایش ساعت به همراه ثانیه‌شمار زنده کلاینتی' },
  { value: 'eco', label: 'حالت کم‌مصرف تغییر ساعت', desc: 'حداقل مصرف منابع، به‌روزرسانی هنگام تغییر ساعت' },
];

export function SettingsView({
  settings,
  categories,
  isEnvPinManaged,
  onUpdateSettings,
  onCreateCategory,
  onUpdateCategory,
  onDeleteCategory,
  onExportBackup,
  onImportBackup,
  onLockDashboard,
  onNotifyToast,
}: SettingsViewProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [newCatName, setNewCatName] = useState('');
  const [newCatColor, setNewCatColor] = useState('#0D9488');
  const [editingCatId, setEditingCatId] = useState<string | null>(null);
  const [editCatName, setEditCatName] = useState('');
  const [editCatColor, setEditCatColor] = useState('#0D9488');

  const [currentPin, setCurrentPin] = useState('');
  const [newPin, setNewPin] = useState('');
  const [pinMsg, setPinMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [changingPin, setChangingPin] = useState(false);

  const [notifPermission, setNotifPermission] = useState<NotificationPermission>(
    typeof window !== 'undefined' && 'Notification' in window ? Notification.permission : 'denied'
  );

  const handleRequestNotifications = async () => {
    if (!('Notification' in window)) {
      onNotifyToast('مرورگر شما از اعلان‌های دسکتاپ پشتیبانی نمی‌کند.');
      return;
    }
    const perm = await Notification.requestPermission();
    setNotifPermission(perm);
    if (perm === 'granted') {
      await onUpdateSettings({ notificationsEnabled: true });
      new Notification('برنامه‌های روزانه محمدرضا — اعلان‌ها فعال شدند', {
        body: 'یادآورهای روزانه و ددلاین‌های نزدیک از این پس نمایش داده می‌شوند.',
      });
      onNotifyToast('مجوز اعلان مرورگر با موفقیت فعال شد.');
    } else {
      onNotifyToast('مجوز اعلان مرورگر صادر نشد.');
    }
  };

  const handleAddCategory = async (e: FormEvent) => {
    e.preventDefault();
    if (!newCatName.trim()) return;
    await onCreateCategory(newCatName.trim(), newCatColor);
    setNewCatName('');
    onNotifyToast('دسته‌بندی جدید اضافه شد.');
  };

  const handleSaveEditCategory = async (id: string) => {
    if (!editCatName.trim()) return;
    await onUpdateCategory(id, { name: editCatName.trim(), color: editCatColor });
    setEditingCatId(null);
    onNotifyToast('تغییرات دسته‌بندی ذخیره شد.');
  };

  const handleChangePin = async (e: FormEvent) => {
    e.preventDefault();
    setPinMsg(null);
    const cleanCur = toEnglishDigits(currentPin).replace(/\D/g, '');
    const cleanNew = toEnglishDigits(newPin).replace(/\D/g, '');
    if (cleanNew.length < 4 || cleanNew.length > 8) {
      setPinMsg({ type: 'err', text: 'پین‌کد جدید باید بین ۴ تا ۸ رقم عددی باشد.' });
      return;
    }
    setChangingPin(true);
    try {
      await api.changePin(cleanCur, cleanNew);
      setCurrentPin('');
      setNewPin('');
      setPinMsg({ type: 'ok', text: 'پین‌کد ورود با موفقیت تغییر کرد.' });
    } catch (err) {
      setPinMsg({
        type: 'err',
        text: err instanceof ApiError ? err.message : 'خطا در تغییر پین‌کد',
      });
    } finally {
      setChangingPin(false);
    }
  };

  const handleImportFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      await onImportBackup(parsed);
      onNotifyToast('فایل پشتیبان JSON با موفقیت بازیابی و در SQLite ذخیره شد.');
    } catch {
      onNotifyToast('خطا در خواندن فایل JSON. لطفاً یک فایل پشتیبان معتبر انتخاب کنید.');
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  return (
    <motion.div
      variants={staggerContainer}
      initial="hidden"
      animate="visible"
      className="grid grid-cols-1 gap-6 lg:grid-cols-2"
    >
      {/* Column 1: Multi-Theme Palette + Categories */}
      <div className="space-y-6">
        {/* 4 Curated Themes */}
        <motion.section
          variants={staggerItem}
          className="theme-surface space-y-4 rounded-xl border p-5"
        >
          <div className="flex items-center gap-2">
            <Palette className="h-4.5 w-4.5 text-slate-500 dark:text-slate-400" />
            <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">
              انتخاب تم رنگی داشبورد
            </h2>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {THEMES.map((t) => {
              const selected = settings.theme === t.id;
              return (
                <motion.button
                  key={t.id}
                  type="button"
                  whileHover={{ y: -2, scale: 1.02 }}
                  whileTap={{ scale: 0.96 }}
                  transition={SPRING_SNAPPY}
                  onClick={() => void onUpdateSettings({ theme: t.id })}
                  style={selected ? { borderColor: 'var(--accent)' } : undefined}
                  className={`flex items-center justify-between gap-3 rounded-xl border p-3.5 text-right transition-colors ${
                    selected
                      ? 'theme-accent-soft ring-1 ring-amber-500/30'
                      : 'border-slate-200/80 hover:border-slate-400 dark:border-slate-700/80'
                  }`}
                >
                  <div>
                    <div className="text-xs font-bold text-slate-900 dark:text-slate-100">
                      {t.name}
                    </div>
                    <div className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                      {t.subtitle}
                    </div>
                  </div>
                  <div className="flex items-center -space-x-1 space-x-reverse shrink-0">
                    {t.swatches.map((hex) => (
                      <span
                        key={hex}
                        className="h-5 w-5 rounded-full border border-black/15 dark:border-white/20"
                        style={{ backgroundColor: hex }}
                      />
                    ))}
                  </div>
                </motion.button>
              );
            })}
          </div>
        </motion.section>

        {/* Custom Categories */}
        <motion.section
          variants={staggerItem}
          className="theme-surface space-y-4 rounded-xl border p-5"
        >
          <div className="flex items-center gap-2">
            <Palette className="h-4.5 w-4.5 text-slate-500 dark:text-slate-400" />
            <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">
              مدیریت دسته‌بندی‌ها و رنگ‌ها
            </h2>
          </div>

          <form onSubmit={(e) => void handleAddCategory(e)} className="flex items-center gap-2">
            <input
              type="text"
              value={newCatName}
              onChange={(e) => setNewCatName(e.target.value)}
              placeholder="نام دسته‌بندی جدید..."
              className="theme-subtle flex-1 rounded-lg border border-slate-200/80 px-3 py-2 text-sm text-slate-900 focus:border-amber-500 focus:outline-none dark:border-slate-700 dark:text-slate-100"
            />
            <input
              type="color"
              value={newCatColor}
              onChange={(e) => setNewCatColor(e.target.value)}
              title="انتخاب رنگ"
              className="h-9 w-10 cursor-pointer rounded-lg border border-slate-200 bg-transparent p-0.5 dark:border-slate-700"
            />
            <button
              type="submit"
              disabled={!newCatName.trim()}
              className="theme-accent-bg flex items-center gap-1 rounded-lg px-3.5 py-2 text-xs font-semibold disabled:opacity-40 whitespace-nowrap shrink-0"
            >
              <Plus className="h-4 w-4" />
              <span>افزودن</span>
            </button>
          </form>

          <div className="flex items-center gap-1.5">
            {PRESET_COLORS.map((hex) => (
              <button
                key={hex}
                type="button"
                onClick={() => setNewCatColor(hex)}
                className={`h-5 w-5 rounded-full border-2 ${
                  newCatColor === hex ? 'border-slate-900 dark:border-white' : 'border-transparent'
                }`}
                style={{ backgroundColor: hex }}
              />
            ))}
          </div>

          <ul className="divide-y divide-black/5 border-t border-black/5 dark:divide-white/5 dark:border-white/5">
            {categories.map((cat) => {
              const isEditing = editingCatId === cat.id;
              return (
                <li key={cat.id} className="flex items-center justify-between gap-2 py-2.5 text-sm">
                  {isEditing ? (
                    <div className="flex flex-1 items-center gap-2">
                      <input
                        type="color"
                        value={editCatColor}
                        onChange={(e) => setEditCatColor(e.target.value)}
                        className="h-7 w-8 rounded border border-slate-200 dark:border-slate-700"
                      />
                      <input
                        type="text"
                        value={editCatName}
                        onChange={(e) => setEditCatName(e.target.value)}
                        className="theme-subtle flex-1 rounded-md border border-slate-200 px-2.5 py-1 text-xs text-slate-900 dark:border-slate-700 dark:text-slate-100"
                      />
                      <button
                        type="button"
                        onClick={() => void handleSaveEditCategory(cat.id)}
                        className="theme-accent-bg rounded-md px-2.5 py-1 text-xs font-medium"
                      >
                        ذخیره
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingCatId(null)}
                        className="px-2 py-1 text-xs text-slate-400"
                      >
                        انصراف
                      </button>
                    </div>
                  ) : (
                    <>
                      <div className="flex items-center gap-2.5">
                        <span
                          className="h-3 w-3 rounded-full"
                          style={{ backgroundColor: cat.color }}
                        />
                        <span className="font-medium text-slate-800 dark:text-slate-200">
                          {cat.name}
                        </span>
                      </div>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingCatId(cat.id);
                            setEditCatName(cat.name);
                            setEditCatColor(cat.color);
                          }}
                          className="rounded px-2 py-1 text-xs text-slate-500 hover:bg-black/5 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-white/10 dark:hover:text-slate-100"
                        >
                          ویرایش
                        </button>
                        <button
                          type="button"
                          onClick={() => void onDeleteCategory(cat.id)}
                          className="rounded p-1 text-slate-400 hover:bg-rose-500/10 hover:text-rose-500"
                          title="حذف دسته‌بندی"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </>
                  )}
                </li>
              );
            })}
          </ul>
        </motion.section>
      </div>

      {/* Column 2: Clock, Analytics Toggle, Reminders, Security, Backup */}
      <div className="space-y-6">
        {/* Clock Mode & Optional Analytics */}
        <motion.section
          variants={staggerItem}
          className="theme-surface space-y-4 rounded-xl border p-5"
        >
          <div className="flex items-center gap-2">
            <Clock className="h-4.5 w-4.5 text-slate-500 dark:text-slate-400" />
            <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">
              ساعت شمسی هدر و ماژول‌های اختیاری
            </h2>
          </div>

          <div className="space-y-2">
            {CLOCK_MODES.map((cm) => {
              const active = settings.clockMode === cm.value;
              return (
                <button
                  key={cm.value}
                  type="button"
                  onClick={() => void onUpdateSettings({ clockMode: cm.value })}
                  style={active ? { borderColor: 'var(--accent)' } : undefined}
                  className={`flex w-full items-center justify-between rounded-lg border px-3.5 py-2.5 text-right transition-colors ${
                    active
                      ? 'theme-accent-soft'
                      : 'border-slate-200/80 hover:border-slate-400 dark:border-slate-700/80'
                  }`}
                >
                  <div>
                    <div className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                      {cm.label}
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">{cm.desc}</div>
                  </div>
                </button>
              );
            })}
          </div>

          <div className="border-t border-black/5 pt-3 dark:border-white/5">
            <label className="flex cursor-pointer items-center justify-between gap-3">
              <span className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300">
                <BarChart3 className="h-4 w-4 text-slate-400" />
                <span>نمایش بخش اختیاری «آمار و بایگانی» در نوار کناری</span>
              </span>
              <input
                type="checkbox"
                checked={settings.showAnalytics}
                onChange={(e) => void onUpdateSettings({ showAnalytics: e.target.checked })}
                className="h-4 w-4 rounded border-slate-300"
              />
            </label>
          </div>
        </motion.section>

        {/* Reminders */}
        <motion.section
          variants={staggerItem}
          className="theme-surface space-y-3 rounded-xl border p-5"
        >
          <div className="flex items-center gap-2">
            <Bell className="h-4.5 w-4.5 text-slate-500 dark:text-slate-400" />
            <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">
              سیستم ریمایندر و اعلان مرورگر
            </h2>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="text-xs font-medium text-slate-800 dark:text-slate-200">
                اعلان‌های دسکتاپ (Browser Notifications)
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400">
                وضعیت فعلی:{' '}
                {notifPermission === 'granted'
                  ? 'مجوز فعال است'
                  : notifPermission === 'denied'
                    ? 'مسدود شده در مرورگر'
                    : 'در انتظار تایید کاربر'}
              </div>
            </div>
            <button
              type="button"
              onClick={() => void handleRequestNotifications()}
              className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-black/5 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-white/5 whitespace-nowrap shrink-0"
            >
              {notifPermission === 'granted' ? 'ارسال اعلان آزمایشی' : 'درخواست مجوز اعلان'}
            </button>
          </div>

          <label className="flex cursor-pointer items-center justify-between text-xs text-slate-600 dark:text-slate-300">
            <span>نمایش هشدارهای درون‌برنامه‌ای برای ددلاین‌های امروز و نزدیک</span>
            <input
              type="checkbox"
              checked={settings.notificationsEnabled}
              onChange={(e) =>
                void onUpdateSettings({ notificationsEnabled: e.target.checked })
              }
              className="h-4 w-4 rounded border-slate-300"
            />
          </label>
        </motion.section>

        {/* PIN Lock Security */}
        <motion.section
          variants={staggerItem}
          className="theme-surface space-y-4 rounded-xl border p-5"
        >
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Shield className="h-4.5 w-4.5 text-slate-500 dark:text-slate-400" />
              <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                امنیت محلی و پین‌کد ورود
              </h2>
            </div>
            <button
              type="button"
              onClick={onLockDashboard}
              className="flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-black/5 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-white/5 whitespace-nowrap shrink-0"
            >
              <Lock className="h-3.5 w-3.5" />
              <span>قفل کردن داشبورد</span>
            </button>
          </div>

          {isEnvPinManaged ? (
            <p className="text-xs text-slate-500 dark:text-slate-400">
              پین‌کد از طریق متغیر محیطی <code className="font-mono">APP_PIN</code> مدیریت می‌شود.
            </p>
          ) : (
            <form onSubmit={(e) => void handleChangePin(e)} className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <input
                  type="password"
                  inputMode="numeric"
                  value={currentPin}
                  onChange={(e) => setCurrentPin(e.target.value)}
                  placeholder="پین‌کد فعلی"
                  className="theme-subtle rounded-lg border border-slate-200/80 px-3 py-2 text-sm tabular-nums text-slate-900 dark:border-slate-700 dark:text-slate-100"
                />
                <input
                  type="password"
                  inputMode="numeric"
                  value={newPin}
                  onChange={(e) => setNewPin(e.target.value)}
                  placeholder="پین‌کد جدید (۴ تا ۸ رقم)"
                  className="theme-subtle rounded-lg border border-slate-200/80 px-3 py-2 text-sm tabular-nums text-slate-900 dark:border-slate-700 dark:text-slate-100"
                />
              </div>
              {pinMsg && (
                <p
                  className={`text-xs font-medium ${
                    pinMsg.type === 'ok'
                      ? 'text-emerald-600 dark:text-emerald-400'
                      : 'text-rose-500 dark:text-rose-400'
                  }`}
                >
                  {pinMsg.text}
                </p>
              )}
              <button
                type="submit"
                disabled={changingPin || !currentPin || !newPin}
                className="theme-accent-bg rounded-lg px-4 py-2 text-xs font-semibold disabled:opacity-40"
              >
                {changingPin ? 'در حال ذخیره...' : 'تغییر پین‌کد'}
              </button>
            </form>
          )}
        </motion.section>

        {/* Backup JSON & Persistent Storage */}
        <motion.section
          variants={staggerItem}
          className="theme-surface space-y-3 rounded-xl border p-5"
        >
          <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">
            پشتیبان‌گیری JSON و دیسک پایدار
          </h2>
          <p className="text-xs leading-relaxed text-slate-500 dark:text-slate-400">
            پایگاه داده SQLite و تصاویر آپلودشده بوم در مسیر دیسک پایدار (<code className="font-mono">DATA_DIR</code>) ذخیره و با کش محلی مرورگر همگام می‌شوند.
          </p>
          <div className="flex flex-wrap items-center gap-2.5 pt-1">
            <button
              type="button"
              onClick={() => void onExportBackup()}
              className="theme-accent-bg flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold whitespace-nowrap shrink-0"
            >
              <Download className="h-4 w-4" />
              <span>خروجی بکاپ (Export JSON)</span>
            </button>

            <input
              ref={fileInputRef}
              type="file"
              accept="application/json,.json"
              onChange={(e) => void handleImportFile(e)}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="flex items-center gap-1.5 rounded-lg border border-slate-200 px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-black/5 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-white/5 whitespace-nowrap shrink-0"
            >
              <Upload className="h-4 w-4" />
              <span>بازیابی بکاپ (Import JSON)</span>
            </button>

            <button
              type="button"
              onClick={() => {
                clearLocalCache();
                onNotifyToast('کش محلی مرورگر پاکسازی شد.');
              }}
              className="rounded-lg px-3 py-2 text-xs text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200"
            >
              پاکسازی کش مرورگر
            </button>
          </div>
        </motion.section>
      </div>
    </motion.div>
  );
}
