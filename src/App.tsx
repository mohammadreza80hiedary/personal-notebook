import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import {
  BarChart3,
  Bell,
  Dumbbell,
  LayoutDashboard,
  Lock,
  Plane,
  Plus,
  Settings,
  StickyNote as StickyNoteIcon,
  Target,
  X,
} from 'lucide-react';
import { AnimatePresence, MotionConfig, motion } from 'framer-motion';
import type { ActiveTab, CompanionMood, Priority, StickyNote, ThemeId, WorkspaceData } from './types';
import { api, ApiError, loadLocalCache, saveLocalCache, setAuthToken } from './services/api';
import {
  diffDaysJalali,
  formatJalaliShort,
  getTodayJalaliKey,
  toPersianDigits,
} from './utils/jalali';
import { applyThemeToDocument, THEMES } from './utils/themes';
import {
  EASE_OUT_EXPO,
  SPRING_SNAPPY,
  modalBackdropVariants,
  modalPanelVariants,
  panelReveal,
} from './utils/motion';
import { PinLockScreen } from './components/PinLockScreen';
import { HorizonBanner } from './components/HorizonBanner';
import { JalaliCalendarPanel } from './components/JalaliCalendarPanel';
import { DailyTasksColumn } from './components/DailyTasksColumn';
import { MicroRoutinesPanel } from './components/MicroRoutinesPanel';
import { GoalsView } from './components/GoalsView';
import { MeetingsTripsView } from './components/MeetingsTripsView';
import { WorkoutView } from './components/WorkoutView';
import { InfiniteCanvasWall } from './components/InfiniteCanvasWall';
import { AnalyticsArchiveView } from './components/AnalyticsArchiveView';
import { SettingsView } from './components/SettingsView';
import { JalaliDatePicker } from './components/JalaliDatePicker';
import { JalaliClock } from './components/JalaliClock';
import { LivingCompanion } from './components/LivingCompanion';

interface ReminderItem {
  id: string;
  severity: 'urgent' | 'soon';
  title: string;
  subtitle: string;
  targetTab: ActiveTab;
}

const ALL_NAV_ITEMS: Array<{ id: ActiveTab; label: string; icon: typeof LayoutDashboard }> = [
  { id: 'dashboard', label: 'داشبورد روزانه', icon: LayoutDashboard },
  { id: 'goals', label: 'اهداف ۱.۵ ساله', icon: Target },
  { id: 'meetings_trips', label: 'جلسات و سفرها', icon: Plane },
  { id: 'workouts', label: 'برنامه ورزش', icon: Dumbbell },
  { id: 'notes', label: 'بوم نوت‌بوک', icon: StickyNoteIcon },
  { id: 'analytics', label: 'آمار و بایگانی', icon: BarChart3 },
  { id: 'settings', label: 'تنظیمات و تم', icon: Settings },
];

export default function App() {
  const todayJ = getTodayJalaliKey();

  // Auth / PIN state
  const [authChecked, setAuthChecked] = useState(false);
  const [isPinConfigured, setIsPinConfigured] = useState(true);
  const [isEnvPinManaged, setIsEnvPinManaged] = useState(false);
  const [unlocked, setUnlocked] = useState(false);

  // Workspace state
  const [workspace, setWorkspace] = useState<WorkspaceData | null>(null);
  const [loadingWorkspace, setLoadingWorkspace] = useState(false);
  const [activeTab, setActiveTab] = useState<ActiveTab>('dashboard');
  const [selectedDateJ, setSelectedDateJ] = useState<string>(todayJ);

  // Living Companion reactive state
  const [celebrating, setCelebrating] = useState(false);
  const [themeReacting, setThemeReacting] = useState(false);
  const [reactionKey, setReactionKey] = useState(0);
  const [companionCaption, setCompanionCaption] = useState<string | null>(null);
  const celebrateTimerRef = useRef<number | undefined>(undefined);

  // Overlays & Toasts
  const [toast, setToast] = useState<string | null>(null);
  const [remindersOpen, setRemindersOpen] = useState(false);
  const [quickTaskOpen, setQuickTaskOpen] = useState(false);
  const notifiedOnceRef = useRef(false);

  // Quick Task Modal state
  const [qtTitle, setQtTitle] = useState('');
  const [qtDateJ, setQtDateJ] = useState<string | null>(todayJ);
  const [qtPriority, setQtPriority] = useState<Priority>('normal');
  const [qtCategoryId, setQtCategoryId] = useState<string>('');
  const [qtTime, setQtTime] = useState('');
  const [qtPeople, setQtPeople] = useState('');

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => {
      setToast((cur) => (cur === msg ? null : cur));
    }, 3500);
  }, []);

  const triggerCelebration = useCallback((msg = 'آفرین! یک قدم جلوتر') => {
    setThemeReacting(false);
    setCelebrating(true);
    setReactionKey((k) => k + 1);
    setCompanionCaption(msg);
    if (celebrateTimerRef.current) window.clearTimeout(celebrateTimerRef.current);
    celebrateTimerRef.current = window.setTimeout(() => {
      setCelebrating(false);
      setCompanionCaption(null);
    }, 2800);
  }, []);

  const triggerThemeReaction = useCallback((themeId: ThemeId) => {
    const found = THEMES.find((t) => t.id === themeId);
    setCelebrating(false);
    setThemeReacting(true);
    setReactionKey((k) => k + 1);
    setCompanionCaption(found ? `تم «${found.name}» فعال شد` : 'تم داشبورد تغییر کرد');
    if (celebrateTimerRef.current) window.clearTimeout(celebrateTimerRef.current);
    celebrateTimerRef.current = window.setTimeout(() => {
      setThemeReacting(false);
      setCompanionCaption(null);
    }, 2400);
  }, []);

  // Check PIN configuration on initial mount
  useEffect(() => {
    let active = true;
    api
      .getAuthStatus()
      .then((res) => {
        if (!active) return;
        setIsPinConfigured(res.isPinConfigured);
        setIsEnvPinManaged(res.isEnvManaged);
        setAuthChecked(true);
      })
      .catch(() => {
        if (active) setAuthChecked(true);
      });
    return () => {
      active = false;
    };
  }, []);

  // Apply selected multi-theme to <html>
  const activeTheme = workspace?.settings.theme ?? 'desert-slate';
  useEffect(() => {
    applyThemeToDocument(activeTheme);
  }, [activeTheme]);

  // If user hides optional Analytics while currently viewing it, gracefully fall back to dashboard
  const showAnalytics = workspace?.settings.showAnalytics ?? true;
  useEffect(() => {
    if (!showAnalytics && activeTab === 'analytics') {
      setActiveTab('dashboard');
    }
  }, [showAnalytics, activeTab]);

  const refreshWorkspace = useCallback(async () => {
    try {
      const fresh = await api.getWorkspace();
      setWorkspace(fresh);
      saveLocalCache(fresh);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        setAuthToken(null);
        setUnlocked(false);
      } else {
        showToast('خطا در همگام‌سازی با دیتابیس محلی');
      }
    }
  }, [showToast]);

  const handleUnlocked = async (token: string) => {
    setAuthToken(token);
    setUnlocked(true);
    setIsPinConfigured(true);

    const cached = loadLocalCache();
    if (cached) {
      setWorkspace(cached);
    }
    setLoadingWorkspace(true);
    try {
      await refreshWorkspace();
    } finally {
      setLoadingWorkspace(false);
    }
  };

  const handleLockDashboard = async () => {
    try {
      await api.logout();
    } catch {
      // Ignore network errors on lock
    }
    setAuthToken(null);
    setUnlocked(false);
    setWorkspace(null);
    notifiedOnceRef.current = false;
  };

  // Live reminders
  const reminders: ReminderItem[] = useMemo(() => {
    if (!workspace) return [];
    const list: ReminderItem[] = [];

    for (const t of workspace.tasks) {
      if (t.done || !t.dueDateJ) continue;
      const diff = diffDaysJalali(todayJ, t.dueDateJ);
      if (diff < 0) {
        list.push({
          id: `rem-task-${t.id}`,
          severity: 'urgent',
          title: t.title,
          subtitle: `${toPersianDigits(Math.abs(diff))} روز تأخیر · ${formatJalaliShort(t.dueDateJ)}`,
          targetTab: 'dashboard',
        });
      } else if (diff === 0) {
        list.push({
          id: `rem-task-${t.id}`,
          severity: 'soon',
          title: t.title,
          subtitle: t.dueTime ? `موعد امروز · ساعت ${toPersianDigits(t.dueTime)}` : 'موعد امروز',
          targetTab: 'dashboard',
        });
      }
    }

    for (const m of workspace.meetings) {
      if (m.done) continue;
      const diff = diffDaysJalali(todayJ, m.dateJ);
      if (diff === 0) {
        list.push({
          id: `rem-mt-${m.id}`,
          severity: 'soon',
          title: `جلسه: ${m.title}`,
          subtitle: m.timeStr ? `امروز ساعت ${toPersianDigits(m.timeStr)}` : 'امروز',
          targetTab: 'meetings_trips',
        });
      }
    }

    for (const tr of workspace.trips) {
      const diff = diffDaysJalali(todayJ, tr.departureDateJ);
      if (diff >= 0 && diff <= 10) {
        list.push({
          id: `rem-trip-${tr.id}`,
          severity: diff <= 3 ? 'urgent' : 'soon',
          title: `سفر نزدیک: ${tr.title}`,
          subtitle:
            diff === 0
              ? 'حرکت امروز است'
              : `${toPersianDigits(diff)} روز تا حرکت (${formatJalaliShort(tr.departureDateJ)})`,
          targetTab: 'meetings_trips',
        });
      }
    }

    for (const g of workspace.goals) {
      const diff = diffDaysJalali(todayJ, g.deadlineJ);
      const incomplete = g.subtasks.some((s) => !s.done);
      if (incomplete && diff >= 0 && diff <= 14) {
        list.push({
          id: `rem-goal-${g.id}`,
          severity: 'soon',
          title: `ددلاین هدف: ${g.title}`,
          subtitle: `${toPersianDigits(diff)} روز باقی‌مانده`,
          targetTab: 'goals',
        });
      }
    }

    return list;
  }, [workspace, todayJ]);

  // Browser notification once per session when reminders exist
  useEffect(() => {
    if (
      !unlocked ||
      !workspace ||
      !workspace.settings.notificationsEnabled ||
      notifiedOnceRef.current ||
      reminders.length === 0
    ) {
      return;
    }
    notifiedOnceRef.current = true;
    if ('Notification' in window && Notification.permission === 'granted') {
      new Notification('برنامه‌های روزانه محمدرضا — یادآور', {
        body: `${toPersianDigits(reminders.length)} مورد نیازمند توجه امروز یا با ددلاین نزدیک دارید.`,
      });
    }
  }, [unlocked, workspace, reminders.length]);

  // Derive Living Companion mood cleanly from real user context
  const companionMood: CompanionMood = useMemo(() => {
    if (celebrating) return 'celebrate';
    if (themeReacting) return 'theme';
    if (remindersOpen || reminders.some((r) => r.severity === 'urgent')) return 'alert';
    if (activeTab === 'notes') return 'focus';
    return 'idle';
  }, [celebrating, themeReacting, remindersOpen, reminders, activeTab]);

  const handleQuickTaskSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!qtTitle.trim()) return;
    const peopleTags = qtPeople
      .split(/[،,]/)
      .map((s) => s.trim())
      .filter(Boolean);
    await api.createTask({
      title: qtTitle.trim(),
      dueDateJ: qtDateJ,
      dueTime: qtTime.trim() || null,
      priority: qtPriority,
      categoryId: qtCategoryId || null,
      peopleTags,
    });
    await refreshWorkspace();
    setQtTitle('');
    setQtTime('');
    setQtPeople('');
    setQuickTaskOpen(false);
    showToast('کار جدید با موفقیت ثبت شد.');
  };

  if (!authChecked) {
    return (
      <div className="theme-canvas flex min-h-screen items-center justify-center text-sm text-slate-500 dark:text-slate-400">
        در حال بارگذاری برنامه‌های روزانه محمدرضا...
      </div>
    );
  }

  if (!unlocked) {
    return (
      <MotionConfig reducedMotion="user">
        <PinLockScreen
          isPinConfigured={isPinConfigured}
          onUnlocked={(token) => void handleUnlocked(token)}
        />
      </MotionConfig>
    );
  }

  if (!workspace || (loadingWorkspace && !workspace)) {
    return (
      <div className="theme-canvas flex min-h-screen items-center justify-center text-sm text-slate-500 dark:text-slate-400">
        در حال همگام‌سازی پایگاه داده محلی...
      </div>
    );
  }

  const navItems = ALL_NAV_ITEMS.filter((item) =>
    item.id === 'analytics' ? workspace.settings.showAnalytics : true
  );
  const focusTask = workspace.tasks.find((t) => t.isFocus);
  const currentNavLabel = navItems.find((n) => n.id === activeTab)?.label ?? 'داشبورد روزانه';

  const handleExportBackup = async () => {
    const data = await api.exportBackup();
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `mohammadreza-planner-${todayJ}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('فایل پشتیبان JSON ذخیره شد.');
  };

  const handleImportBackup = async (payload: unknown) => {
    const updated = await api.importBackup(payload);
    setWorkspace(updated);
    saveLocalCache(updated);
  };

  return (
    <MotionConfig reducedMotion="user">
      <div className="theme-canvas flex min-h-screen w-full">
        {/* Right Fixed Sidebar (Desktop-First RTL) */}
        <aside className="theme-surface sticky top-0 flex h-screen w-64 shrink-0 flex-col justify-between border-l">
          <div>
            {/* Brand Title */}
            <div className="flex h-16 items-center border-b border-black/5 px-5 dark:border-white/5">
              <span className="truncate text-[15px] font-extrabold tracking-tight text-slate-900 whitespace-nowrap dark:text-slate-100">
                برنامه‌های روزانه محمدرضا
              </span>
            </div>

            {/* Primary Navigation with Sliding Spring Indicator */}
            <nav className="space-y-1 p-3">
              {navItems.map((item) => {
                const Icon = item.icon;
                const active = activeTab === item.id;
                return (
                  <motion.button
                    key={item.id}
                    type="button"
                    whileHover={active ? undefined : { x: -3 }}
                    whileTap={{ scale: 0.97 }}
                    transition={SPRING_SNAPPY}
                    onClick={() => setActiveTab(item.id)}
                    className={`relative z-10 flex w-full items-center gap-3 rounded-lg px-3.5 py-2.5 text-sm font-medium transition-colors whitespace-nowrap ${
                      active
                        ? 'theme-accent-text font-semibold'
                        : 'text-slate-600 hover:bg-black/5 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-white/5 dark:hover:text-slate-100'
                    }`}
                  >
                    {active && (
                      <motion.span
                        layoutId="sidebar-active-nav"
                        transition={SPRING_SNAPPY}
                        className="theme-accent-soft absolute inset-0 -z-10 rounded-lg"
                      />
                    )}
                    <Icon className="h-4.5 w-4.5 shrink-0" />
                    <span>{item.label}</span>
                  </motion.button>
                );
              })}
            </nav>
          </div>

          {/* Sidebar Footer: Quick 4-Theme Switcher + Lock */}
          <div className="space-y-2.5 border-t border-black/5 p-3 dark:border-white/5">
            <div className="flex items-center justify-between px-1">
              <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                تم سریع
              </span>
              <div className="flex items-center gap-1.5">
                {THEMES.map((t) => {
                  const selected = workspace.settings.theme === t.id;
                  return (
                    <motion.button
                      key={t.id}
                      type="button"
                      whileHover={{ scale: 1.2 }}
                      whileTap={{ scale: 0.88 }}
                      transition={SPRING_SNAPPY}
                      title={t.name}
                      aria-label={t.name}
                      onClick={() => {
                        triggerThemeReaction(t.id);
                        void api.updateSettings({ theme: t.id }).then(() => refreshWorkspace());
                      }}
                      className={`relative h-5 w-5 rounded-full border ${
                        selected
                          ? 'scale-115 border-slate-900 ring-2 ring-amber-500/40 dark:border-white'
                          : 'border-black/20 dark:border-white/25'
                      }`}
                      style={{
                        background: `linear-gradient(135deg, ${t.swatches[0]} 50%, ${t.swatches[2]} 50%)`,
                      }}
                    />
                  );
                })}
              </div>
            </div>

            <motion.button
              type="button"
              whileHover={{ scale: 1.02 }}
              whileTap={{ scale: 0.96 }}
              transition={SPRING_SNAPPY}
              onClick={() => void handleLockDashboard()}
              className="flex w-full items-center justify-center gap-2 rounded-lg border border-slate-200/80 px-3 py-2 text-xs font-medium text-slate-600 transition-colors hover:bg-black/5 hover:text-slate-900 dark:border-slate-700/80 dark:text-slate-300 dark:hover:bg-white/5 dark:hover:text-slate-100 whitespace-nowrap"
            >
              <Lock className="h-3.5 w-3.5" />
              <span>قفل کردن داشبورد</span>
            </motion.button>
          </div>
        </aside>

        {/* Main Content Area */}
        <div className="flex min-w-0 flex-1 flex-col">
          {/* Top Bar Contract: 3 uncluttered zones */}
          <header className="theme-surface sticky top-0 z-30 flex h-16 items-center justify-between gap-6 border-b px-6 backdrop-blur-xs">
            {/* Zone 1: Living Companion + Section Title + Client-Side Jalali Clock */}
            <div className="flex min-w-0 items-center gap-3">
              <LivingCompanion
                mood={companionMood}
                caption={companionCaption}
                reactionKey={reactionKey}
                onClick={() => {
                  if (reminders.length > 0) {
                    setRemindersOpen((o) => {
                      const next = !o;
                      if (next) setReactionKey((k) => k + 1);
                      return next;
                    });
                  } else {
                    triggerCelebration('همه‌چیز مرتب و آماده پیشروی است');
                  }
                }}
              />
              <h1 className="text-base font-bold text-slate-900 whitespace-nowrap shrink-0 dark:text-slate-100">
                {currentNavLabel}
              </h1>
              <span aria-hidden="true" className="text-slate-300 dark:text-slate-700">
                /
              </span>
              <JalaliClock mode={workspace.settings.clockMode} />
            </div>

            {/* Zone 2: Reminders Trigger + Primary CTA */}
            <div className="flex items-center gap-3 shrink-0">
              <div className="relative">
                <motion.button
                  type="button"
                  whileHover={{ scale: 1.03, y: -1 }}
                  whileTap={{ scale: 0.94 }}
                  transition={SPRING_SNAPPY}
                  onClick={() =>
                    setRemindersOpen((o) => {
                      const next = !o;
                      if (next) setReactionKey((k) => k + 1);
                      return next;
                    })
                  }
                  className="relative flex items-center gap-2 rounded-lg border border-slate-200/80 px-3 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-black/5 dark:border-slate-700/80 dark:text-slate-200 dark:hover:bg-white/5 whitespace-nowrap shrink-0"
                >
                  <Bell className="h-4 w-4" />
                  <span>یادآورها</span>
                  {reminders.length > 0 && (
                    <span className="font-bold text-amber-500 tabular-nums">
                      ({toPersianDigits(reminders.length)})
                    </span>
                  )}
                </motion.button>

                <AnimatePresence>
                  {remindersOpen && (
                    <motion.div
                      variants={panelReveal}
                      initial="hidden"
                      animate="visible"
                      exit="exit"
                      className="theme-surface absolute left-0 z-50 mt-2 w-80 rounded-xl border p-4 shadow-xl"
                    >
                    <div className="mb-3 flex items-center justify-between border-b border-black/5 pb-2 dark:border-white/5">
                      <span className="text-xs font-bold text-slate-900 dark:text-slate-100">
                        هشدارها و ددلاین‌های نزدیک
                      </span>
                      <button
                        type="button"
                        onClick={() => setRemindersOpen(false)}
                        className="text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>

                    {reminders.length === 0 ? (
                      <p className="py-4 text-center text-xs text-slate-400">
                        مورد فوری یا ددلاین نزدیکی وجود ندارد.
                      </p>
                    ) : (
                      <ul className="max-h-72 divide-y divide-black/5 overflow-y-auto dark:divide-white/5">
                        {reminders.map((r) => (
                          <li key={r.id}>
                            <button
                              type="button"
                              onClick={() => {
                                setActiveTab(r.targetTab);
                                setRemindersOpen(false);
                              }}
                              className="w-full py-2.5 text-right transition-opacity hover:opacity-80"
                            >
                              <div className="text-xs font-semibold text-slate-800 dark:text-slate-100">
                                {r.title}
                              </div>
                              <div
                                className={`mt-0.5 text-[11px] tabular-nums ${
                                  r.severity === 'urgent'
                                    ? 'font-medium text-rose-500 dark:text-rose-400'
                                    : 'text-amber-600 dark:text-amber-400'
                                }`}
                              >
                                {r.subtitle}
                              </div>
                            </button>
                          </li>
                        ))}
                      </ul>
                    )}
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            <motion.button
              type="button"
              whileHover={{ scale: 1.04, y: -1 }}
              whileTap={{ scale: 0.93 }}
              transition={SPRING_SNAPPY}
              onClick={() => {
                setQtDateJ(selectedDateJ);
                setQtCategoryId(workspace.categories[0]?.id ?? '');
                setQuickTaskOpen(true);
              }}
              className="theme-accent-bg flex items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-semibold whitespace-nowrap shrink-0"
            >
              <Plus className="h-4 w-4" />
              <span>کار جدید</span>
            </motion.button>
          </div>
        </header>

        {/* Main Scrollable Viewport with Smooth Tab Transitions */}
        <main className="mx-auto w-full max-w-[1440px] flex-1 p-6">
          <AnimatePresence mode="wait">
            <motion.div
              key={activeTab}
              initial={{ opacity: 0, y: 14, scale: 0.992 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -10, scale: 0.992 }}
              transition={{ duration: 0.24, ease: EASE_OUT_EXPO }}
            >
              {activeTab === 'dashboard' && (
                <div className="space-y-6">
                  <HorizonBanner
                    goals={workspace.goals}
                    categories={workspace.categories}
                    focusTask={focusTask}
                    focusCustomText={workspace.settings.focusCustomText}
                    onToggleSubtask={(subId, done) =>
                      void api.updateSubtask(subId, { done }).then(() => {
                        if (done) triggerCelebration('عالی! پیشرفت هدف بلندمدت بیشتر شد');
                        return refreshWorkspace();
                      })
                    }
                    onToggleFocusTask={(task) =>
                      void api
                        .updateTask(task.id, {
                          done: !task.done,
                          completedAtJ: !task.done ? todayJ : null,
                        })
                        .then(() => {
                          if (!task.done) triggerCelebration('ماموریت امروز با موفقیت انجام شد!');
                          return refreshWorkspace();
                        })
                    }
                    onSaveFocusCustomText={(text) =>
                      void api
                        .updateSettings({ focusCustomText: text })
                        .then(() => refreshWorkspace())
                    }
                    onOpenGoalsTab={() => setActiveTab('goals')}
                  />

                  <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-12">
                    <div className="xl:col-span-7">
                      <JalaliCalendarPanel
                        selectedDateJ={selectedDateJ}
                        onSelectDate={setSelectedDateJ}
                        tasks={workspace.tasks}
                        meetings={workspace.meetings}
                        trips={workspace.trips}
                        categories={workspace.categories}
                        dayNotes={workspace.dayNotes}
                        onSaveDayNote={async (dateJ, content) => {
                          await api.saveDayNote(dateJ, content);
                          await refreshWorkspace();
                        }}
                      />
                    </div>
                    <div className="xl:col-span-5">
                      <DailyTasksColumn
                        selectedDateJ={selectedDateJ}
                        tasks={workspace.tasks}
                        categories={workspace.categories}
                        onCreateTask={async (payload) => {
                          await api.createTask(payload);
                          await refreshWorkspace();
                        }}
                        onUpdateTask={async (id, patch) => {
                          await api.updateTask(id, patch);
                          if (patch.done === true) {
                            triggerCelebration('آفرین! یک کار دیگر تیک خورد');
                          }
                          await refreshWorkspace();
                        }}
                        onDeleteTask={async (id) => {
                          await api.deleteTask(id);
                          await refreshWorkspace();
                        }}
                      />
                    </div>
                  </div>

                  <MicroRoutinesPanel
                    routines={workspace.routines}
                    onCreateRoutine={async (title, timeHint) => {
                      await api.createRoutine(title, timeHint, 'routine');
                      await refreshWorkspace();
                    }}
                    onToggleRoutine={async (id, dateJ) => {
                      const res = await api.toggleRoutine(id, dateJ);
                      if (res.completed) triggerCelebration('روتین امروز انجام شد');
                      await refreshWorkspace();
                    }}
                    onDeleteRoutine={async (id) => {
                      await api.deleteRoutine(id);
                      await refreshWorkspace();
                    }}
                  />
                </div>
              )}

              {activeTab === 'goals' && (
                <GoalsView
                  goals={workspace.goals}
                  categories={workspace.categories}
                  onCreateGoal={async (payload) => {
                    await api.createGoal(payload);
                    await refreshWorkspace();
                    showToast('هدف بلندمدت جدید ثبت شد.');
                  }}
                  onDeleteGoal={async (id) => {
                    await api.deleteGoal(id);
                    await refreshWorkspace();
                  }}
                  onAddSubtask={async (goalId, title) => {
                    await api.addGoalSubtask(goalId, title);
                    await refreshWorkspace();
                  }}
                  onToggleSubtask={async (subId, done) => {
                    await api.updateSubtask(subId, { done });
                    if (done) triggerCelebration('قدم جدید در مسیر هدف ثبت شد');
                    await refreshWorkspace();
                  }}
                  onDeleteSubtask={async (subId) => {
                    await api.deleteSubtask(subId);
                    await refreshWorkspace();
                  }}
                />
              )}

              {activeTab === 'meetings_trips' && (
                <MeetingsTripsView
                  meetings={workspace.meetings}
                  tasks={workspace.tasks}
                  trips={workspace.trips}
                  onCreateMeeting={async (payload) => {
                    await api.createMeeting(payload);
                    await refreshWorkspace();
                    showToast('جلسه جدید ثبت شد.');
                  }}
                  onToggleMeeting={async (id, done) => {
                    await api.updateMeeting(id, { done });
                    if (done) triggerCelebration('جلسه انجام شد');
                    await refreshWorkspace();
                  }}
                  onDeleteMeeting={async (id) => {
                    await api.deleteMeeting(id);
                    await refreshWorkspace();
                  }}
                  onCreateTrip={async (payload) => {
                    await api.createTrip(payload);
                    await refreshWorkspace();
                    showToast('چک‌لیست سفر جدید ایجاد شد.');
                  }}
                  onDeleteTrip={async (id) => {
                    await api.deleteTrip(id);
                    await refreshWorkspace();
                  }}
                  onAddTripItem={async (tripId, title) => {
                    await api.addTripItem(tripId, title);
                    await refreshWorkspace();
                  }}
                  onToggleTripItem={async (itemId, done) => {
                    await api.toggleTripItem(itemId, done);
                    if (done) triggerCelebration('یک مورد از چک‌لیست سفر آماده شد');
                    await refreshWorkspace();
                  }}
                  onDeleteTripItem={async (itemId) => {
                    await api.deleteTripItem(itemId);
                    await refreshWorkspace();
                  }}
                />
              )}

              {activeTab === 'workouts' && (
                <WorkoutView
                  workouts={workspace.workouts}
                  onCreateWorkout={async (payload) => {
                    await api.createWorkout(payload);
                    await refreshWorkspace();
                    showToast('برنامه ورزشی جدید ذخیره شد.');
                  }}
                  onToggleWorkout={async (id, dateJ) => {
                    const res = await api.toggleWorkout(id, dateJ);
                    if (res.completed) triggerCelebration('دمت گرم! تمرین ورزشی ثبت شد');
                    await refreshWorkspace();
                  }}
                  onDeleteWorkout={async (id) => {
                    await api.deleteWorkout(id);
                    await refreshWorkspace();
                  }}
                />
              )}

              {activeTab === 'notes' && (
                <InfiniteCanvasWall
                  notes={workspace.stickyNotes}
                  images={workspace.canvasImages ?? []}
                  categories={workspace.categories}
                  onCreateNote={async (payload) => {
                    await api.createStickyNote(payload);
                    await refreshWorkspace();
                  }}
                  onUpdateNote={async (id, patch) => {
                    await api.updateStickyNote(id, patch);
                    await refreshWorkspace();
                  }}
                  onDeleteNote={async (id) => {
                    await api.deleteStickyNote(id);
                    await refreshWorkspace();
                  }}
                  onUploadImage={async (file, meta) => {
                    await api.uploadCanvasImage(file, meta);
                    await refreshWorkspace();
                  }}
                  onUpdateImage={async (id, patch) => {
                    await api.updateCanvasImage(id, patch);
                    await refreshWorkspace();
                  }}
                  onDeleteImage={async (id) => {
                    await api.deleteCanvasImage(id);
                    await refreshWorkspace();
                  }}
                  onConvertToTask={async (
                    note: StickyNote,
                    dueDateJ: string,
                    categoryId: string | null,
                    removeNote: boolean
                  ) => {
                    const lines = note.content.trim().split('\n');
                    const title = lines[0]?.slice(0, 200) || 'کار تبدیل‌شده از یادداشت';
                    const notesBody = lines.slice(1).join('\n');
                    await api.createTask({
                      title,
                      notes: notesBody,
                      dueDateJ,
                      categoryId,
                      priority: 'normal',
                    });
                    if (removeNote) {
                      await api.deleteStickyNote(note.id);
                    }
                    await refreshWorkspace();
                    triggerCelebration('یادداشت به تسک تبدیل شد');
                    showToast('یادداشت با موفقیت به تسک تاریخ‌دار تبدیل شد.');
                  }}
                  onNotifyToast={showToast}
                />
              )}

              {activeTab === 'analytics' && workspace.settings.showAnalytics && (
                <AnalyticsArchiveView
                  tasks={workspace.tasks}
                  categories={workspace.categories}
                  onRestoreTask={async (id) => {
                    await api.updateTask(id, { done: false, completedAtJ: null });
                    await refreshWorkspace();
                    showToast('کار به لیست فعال بازگردانده شد.');
                  }}
                  onDeleteTask={async (id) => {
                    await api.deleteTask(id);
                    await refreshWorkspace();
                  }}
                />
              )}

              {activeTab === 'settings' && (
                <SettingsView
                  settings={workspace.settings}
                  categories={workspace.categories}
                  isEnvPinManaged={isEnvPinManaged}
                  onUpdateSettings={async (patch) => {
                    if (patch.theme && patch.theme !== workspace.settings.theme) {
                      triggerThemeReaction(patch.theme);
                    }
                    await api.updateSettings(patch);
                    await refreshWorkspace();
                  }}
                  onCreateCategory={async (name, color) => {
                    await api.createCategory(name, color);
                    await refreshWorkspace();
                  }}
                  onUpdateCategory={async (id, patch) => {
                    await api.updateCategory(id, patch);
                    await refreshWorkspace();
                  }}
                  onDeleteCategory={async (id) => {
                    await api.deleteCategory(id);
                    await refreshWorkspace();
                  }}
                  onExportBackup={handleExportBackup}
                  onImportBackup={handleImportBackup}
                  onLockDashboard={() => void handleLockDashboard()}
                  onNotifyToast={showToast}
                />
              )}
            </motion.div>
          </AnimatePresence>
        </main>
      </div>

      {/* Quick Add Task Modal */}
      <AnimatePresence>
        {quickTaskOpen && (
          <motion.div
            variants={modalBackdropVariants}
            initial="hidden"
            animate="visible"
            exit="exit"
            onClick={() => setQuickTaskOpen(false)}
            className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 p-4 backdrop-blur-xs"
          >
            <motion.div
              variants={modalPanelVariants}
              initial="hidden"
              animate="visible"
              exit="exit"
              onClick={(e) => e.stopPropagation()}
              className="theme-surface w-full max-w-md rounded-2xl border p-6 shadow-xl"
            >
              <div className="mb-4 flex items-center justify-between">
                <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
                  ثبت کار جدید
                </h3>
                <button
                  type="button"
                  onClick={() => setQuickTaskOpen(false)}
                  className="rounded-md p-1 text-slate-400 hover:bg-black/5 dark:hover:bg-white/10"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <form onSubmit={(e) => void handleQuickTaskSubmit(e)} className="space-y-3.5">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-500 dark:text-slate-400">
                    عنوان کار
                  </label>
                  <input
                    type="text"
                    required
                    autoFocus
                    value={qtTitle}
                    onChange={(e) => setQtTitle(e.target.value)}
                    placeholder="چه کاری باید انجام شود؟"
                    className="theme-subtle w-full rounded-lg border border-slate-200/80 px-3 py-2 text-sm text-slate-900 focus:border-amber-500 focus:outline-none dark:border-slate-700 dark:text-slate-100"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-500 dark:text-slate-400">
                      تاریخ شمسی (اختیاری)
                    </label>
                    <JalaliDatePicker
                      value={qtDateJ}
                      onChange={setQtDateJ}
                      allowClear
                      placeholder="بدون تاریخ"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-500 dark:text-slate-400">
                      ساعت (اختیاری)
                    </label>
                    <input
                      type="time"
                      value={qtTime}
                      onChange={(e) => setQtTime(e.target.value)}
                      className="theme-subtle w-full rounded-lg border border-slate-200/80 px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:text-slate-100"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-500 dark:text-slate-400">
                      اولویت
                    </label>
                    <select
                      value={qtPriority}
                      onChange={(e) => setQtPriority(e.target.value as Priority)}
                      className="theme-subtle w-full rounded-lg border border-slate-200/80 px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:text-slate-100"
                    >
                      <option value="normal">عادی</option>
                      <option value="medium">متوسط</option>
                      <option value="high">بالا</option>
                    </select>
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-500 dark:text-slate-400">
                      دسته‌بندی
                    </label>
                    <select
                      value={qtCategoryId}
                      onChange={(e) => setQtCategoryId(e.target.value)}
                      className="theme-subtle w-full rounded-lg border border-slate-200/80 px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:text-slate-100"
                    >
                      <option value="">بدون دسته</option>
                      {workspace.categories.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-500 dark:text-slate-400">
                    افراد مرتبط (اختیاری — با ویرگول جدا کنید)
                  </label>
                  <input
                    type="text"
                    value={qtPeople}
                    onChange={(e) => setQtPeople(e.target.value)}
                    placeholder="مثلاً: سارا، تیم فنی"
                    className="theme-subtle w-full rounded-lg border border-slate-200/80 px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:text-slate-100"
                  />
                </div>

                <div className="flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setQuickTaskOpen(false)}
                    className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-medium text-slate-600 dark:border-slate-700 dark:text-slate-300"
                  >
                    انصراف
                  </button>
                  <button
                    type="submit"
                    className="theme-accent-bg rounded-lg px-4 py-2 text-xs font-semibold"
                  >
                    ثبت کار
                  </button>
                </div>
              </form>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Subtle In-App Toast */}
      <AnimatePresence>
        {toast && (
          <motion.div
            initial={{ opacity: 0, y: 20, scale: 0.9 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 14, scale: 0.92 }}
            transition={SPRING_SNAPPY}
            className="theme-accent-bg fixed bottom-5 left-5 z-50 rounded-xl px-4 py-2.5 text-xs font-semibold shadow-lg"
          >
            {toast}
          </motion.div>
        )}
      </AnimatePresence>
      </div>
    </MotionConfig>
  );
}
