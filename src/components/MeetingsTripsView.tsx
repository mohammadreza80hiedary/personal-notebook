import { useState, type FormEvent } from 'react';
import {
  AlertTriangle,
  Check,
  Clock,
  MapPin,
  Plane,
  Plus,
  Trash2,
  Users,
} from 'lucide-react';
import { AnimatePresence, motion } from 'framer-motion';
import type { Meeting, Task, Trip } from '../types';
import {
  addDaysJalali,
  diffDaysJalali,
  formatJalaliShort,
  getTodayJalaliKey,
  toPersianDigits,
} from '../utils/jalali';
import {
  SPRING_GENTLE,
  SPRING_SNAPPY,
  panelReveal,
  staggerContainer,
  staggerItem,
} from '../utils/motion';
import { JalaliDatePicker } from './JalaliDatePicker';

interface MeetingsTripsViewProps {
  meetings: Meeting[];
  tasks: Task[];
  trips: Trip[];
  onCreateMeeting: (payload: {
    title: string;
    dateJ: string;
    timeStr: string;
    location: string;
    peopleTags: string[];
    notes: string;
  }) => Promise<void>;
  onToggleMeeting: (id: string, done: boolean) => Promise<void>;
  onDeleteMeeting: (id: string) => Promise<void>;
  onCreateTrip: (payload: {
    title: string;
    destination: string;
    departureDateJ: string;
    prepDeadlineJ: string;
    templateType: string;
    notes: string;
    items: string[];
  }) => Promise<void>;
  onDeleteTrip: (id: string) => Promise<void>;
  onAddTripItem: (tripId: string, title: string) => Promise<void>;
  onToggleTripItem: (itemId: string, done: boolean) => Promise<void>;
  onDeleteTripItem: (itemId: string) => Promise<void>;
}

const TRIP_TEMPLATES: Record<string, { label: string; items: string[] }> = {
  work: {
    label: 'سفر کاری و همایش',
    items: [
      'بلیط، کارت شناسایی و تاییدیه رزرو هتل',
      'لپ‌تاپ، شارژر، پاوربانک و تبدیل تصویر',
      'ذخیره نسخه آفلاین فایل‌های ارائه و اسناد',
      'لباس رسمی و لوازم شخصی ضروری',
    ],
  },
  leisure: {
    label: 'سفر تفریحی',
    items: [
      'مدارک شناسایی، کارت بانکی و بلیط‌ها',
      'پوشاک مناسب فصل و کفش راحت',
      'داروهای ضروری و جعبه کمک‌های اولیه کوچک',
      'شارژر، دوربین، پاوربانک و عینک آفتابی',
      'بررسی آب‌وهوا و بستن شیر آب و گاز منزل',
    ],
  },
  research: {
    label: 'سفر پژوهشی / دانشگاهی',
    items: [
      'معرفی‌نامه، کارت دانشجویی/استادی و مدارک',
      'فایل‌های پژوهش، نوت‌بوک و ابزار یادداشت‌برداری',
      'هماهنگی زمان جلسات با افراد میزبان',
      'شارژرها و تجهیزات مورد نیاز ارائه',
    ],
  },
};

export function MeetingsTripsView({
  meetings,
  tasks,
  trips,
  onCreateMeeting,
  onToggleMeeting,
  onDeleteMeeting,
  onCreateTrip,
  onDeleteTrip,
  onAddTripItem,
  onToggleTripItem,
  onDeleteTripItem,
}: MeetingsTripsViewProps) {
  const todayJ = getTodayJalaliKey();

  const allPeople = Array.from(
    new Set([
      ...meetings.flatMap((m) => m.peopleTags),
      ...tasks.flatMap((t) => t.peopleTags),
    ])
  ).sort((a, b) => a.localeCompare(b, 'fa'));

  const [selectedPerson, setSelectedPerson] = useState<string>('all');
  const [showMeetingForm, setShowMeetingForm] = useState(false);
  const [showTripForm, setShowTripForm] = useState(false);
  const [pulsedKey, setPulsedKey] = useState<string | null>(null);

  const [mTitle, setMTitle] = useState('');
  const [mDateJ, setMDateJ] = useState(todayJ);
  const [mTime, setMTime] = useState('10:00');
  const [mLocation, setMLocation] = useState('');
  const [mPeople, setMPeople] = useState('');
  const [mNotes, setMNotes] = useState('');

  const [tTitle, setTTitle] = useState('');
  const [tDest, setTDest] = useState('');
  const [tDepartJ, setTDepartJ] = useState(addDaysJalali(todayJ, 10));
  const [tPrepJ, setTPrepJ] = useState(addDaysJalali(todayJ, 7));
  const [tTemplate, setTTemplate] = useState<string>('work');
  const [tNotes, setTNotes] = useState('');
  const [tItemsText, setTItemsText] = useState(TRIP_TEMPLATES.work.items.join('\n'));

  const [newTripItemDrafts, setNewTripItemDrafts] = useState<Record<string, string>>({});

  const filteredMeetings = meetings.filter((m) =>
    selectedPerson === 'all' ? true : m.peopleTags.includes(selectedPerson)
  );
  const filteredPersonTasks =
    selectedPerson === 'all'
      ? []
      : tasks.filter((t) => t.peopleTags.includes(selectedPerson));

  const triggerPulse = (key: string) => {
    setPulsedKey(key);
    window.setTimeout(() => {
      setPulsedKey((prev) => (prev === key ? null : prev));
    }, 560);
  };

  const handleMeetingSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!mTitle.trim() || !mDateJ) return;
    const peopleTags = mPeople
      .split(/[،,]/)
      .map((s) => s.trim())
      .filter(Boolean);
    await onCreateMeeting({
      title: mTitle.trim(),
      dateJ: mDateJ,
      timeStr: mTime.trim(),
      location: mLocation.trim(),
      peopleTags,
      notes: mNotes.trim(),
    });
    setMTitle('');
    setMLocation('');
    setMPeople('');
    setMNotes('');
    setShowMeetingForm(false);
  };

  const applyTripTemplate = (key: string) => {
    setTTemplate(key);
    const tpl = TRIP_TEMPLATES[key];
    if (tpl) {
      setTItemsText(tpl.items.join('\n'));
    }
  };

  const handleTripSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!tTitle.trim() || !tDepartJ || !tPrepJ) return;
    const items = tItemsText
      .split('\n')
      .map((s) => s.trim())
      .filter(Boolean);
    await onCreateTrip({
      title: tTitle.trim(),
      destination: tDest.trim(),
      departureDateJ: tDepartJ,
      prepDeadlineJ: tPrepJ,
      templateType: tTemplate,
      notes: tNotes.trim(),
      items,
    });
    setTTitle('');
    setTDest('');
    setTNotes('');
    setShowTripForm(false);
  };

  return (
    <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
      {/* Right Column (7 cols): Meetings & People Coordination */}
      <section className="space-y-4 xl:col-span-7">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Users className="h-4.5 w-4.5 text-slate-500 dark:text-slate-400" />
            <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
              جلسات و هماهنگی با افراد
            </h2>
          </div>
          <motion.button
            type="button"
            whileHover={{ scale: 1.03, y: -1 }}
            whileTap={{ scale: 0.94 }}
            transition={SPRING_SNAPPY}
            onClick={() => setShowMeetingForm((v) => !v)}
            className="theme-accent-bg flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold whitespace-nowrap shrink-0"
          >
            <Plus className="h-4 w-4" />
            <span>{showMeetingForm ? 'بستن فرم' : 'ثبت جلسه جدید'}</span>
          </motion.button>
        </div>

        {/* Person / Team Filter Bar */}
        {allPeople.length > 0 && (
          <div className="theme-surface flex flex-wrap items-center gap-1.5 rounded-xl border px-4 py-3">
            <span className="ml-1 text-xs text-slate-500 dark:text-slate-400">
              فیلتر بر اساس فرد/تیم:
            </span>
            {['all', ...allPeople].map((person) => {
              const active = selectedPerson === person;
              return (
                <motion.button
                  key={person}
                  type="button"
                  whileTap={{ scale: 0.94 }}
                  onClick={() => setSelectedPerson(person)}
                  className={`relative rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                    active
                      ? 'text-white'
                      : 'text-slate-600 hover:bg-black/5 dark:text-slate-300 dark:hover:bg-white/5'
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="meetings-person-filter-pill"
                      transition={SPRING_SNAPPY}
                      className="theme-accent-bg absolute inset-0 rounded-md"
                    />
                  )}
                  <span className="relative z-10">{person === 'all' ? 'همه' : person}</span>
                </motion.button>
              );
            })}
          </div>
        )}

        {/* New Meeting Form */}
        <AnimatePresence>
          {showMeetingForm && (
            <motion.form
              variants={panelReveal}
              initial="hidden"
              animate="visible"
              exit="exit"
              onSubmit={(e) => void handleMeetingSubmit(e)}
              className="theme-surface space-y-3 rounded-xl border p-5"
            >
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <input
                  type="text"
                  required
                  value={mTitle}
                  onChange={(e) => setMTitle(e.target.value)}
                  placeholder="عنوان جلسه یا هماهنگی..."
                  className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 focus:border-teal-600 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
                <JalaliDatePicker value={mDateJ} onChange={(v) => v && setMDateJ(v)} />
                <input
                  type="time"
                  value={mTime}
                  onChange={(e) => setMTime(e.target.value)}
                  className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
                <input
                  type="text"
                  value={mLocation}
                  onChange={(e) => setMLocation(e.target.value)}
                  placeholder="مکان یا لینک جلسه (اختیاری)"
                  className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
              </div>
              <input
                type="text"
                value={mPeople}
                onChange={(e) => setMPeople(e.target.value)}
                placeholder="نام افراد یا تیم‌ها (با ویرگول جدا کنید، مثلاً: سارا، تیم فنی، دکتر رضایی)"
                className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
              <textarea
                rows={2}
                value={mNotes}
                onChange={(e) => setMNotes(e.target.value)}
                placeholder="دستور جلسه یا نکات هماهنگی..."
                className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
              <div className="flex justify-end gap-2">
                <motion.button
                  type="button"
                  whileTap={{ scale: 0.94 }}
                  onClick={() => setShowMeetingForm(false)}
                  className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs text-slate-600 dark:border-slate-700 dark:text-slate-300"
                >
                  انصراف
                </motion.button>
                <motion.button
                  type="submit"
                  whileHover={{ scale: 1.03 }}
                  whileTap={{ scale: 0.94 }}
                  transition={SPRING_SNAPPY}
                  className="theme-accent-bg rounded-lg px-4 py-1.5 text-xs font-semibold"
                >
                  ذخیره جلسه
                </motion.button>
              </div>
            </motion.form>
          )}
        </AnimatePresence>

        {/* Meetings List */}
        <motion.div
          variants={staggerContainer}
          initial="hidden"
          animate="visible"
          className="theme-surface divide-y divide-black/5 rounded-xl border dark:divide-white/5"
        >
          {filteredMeetings.length === 0 ? (
            <p className="py-10 text-center text-xs text-slate-400 dark:text-slate-500">
              جلسه‌ای مطابق فیلتر انتخاب‌شده یافت نشد.
            </p>
          ) : (
            filteredMeetings.map((m) => {
              const isPulsing = pulsedKey === `m:${m.id}`;
              return (
                <motion.div
                  key={m.id}
                  layout
                  variants={staggerItem}
                  whileHover={{ x: -3 }}
                  transition={SPRING_SNAPPY}
                  className="flex items-start gap-3 p-4 transition-colors hover:bg-black/[0.02] dark:hover:bg-white/[0.02]"
                >
                  <motion.button
                    type="button"
                    whileHover={{ scale: 1.15 }}
                    whileTap={{ scale: 0.84 }}
                    transition={SPRING_SNAPPY}
                    onClick={() => {
                      if (!m.done) triggerPulse(`m:${m.id}`);
                      void onToggleMeeting(m.id, !m.done);
                    }}
                    className={`relative mt-0.5 flex h-4.5 w-4.5 shrink-0 items-center justify-center rounded border transition-colors duration-200 ${
                      m.done
                        ? 'border-emerald-600 bg-emerald-600 text-white'
                        : 'border-slate-300 bg-white dark:border-slate-600 dark:bg-slate-950'
                    }`}
                  >
                    {isPulsing && (
                      <span
                        aria-hidden="true"
                        className="check-ring-pulse pointer-events-none absolute inset-0 rounded border-2 border-emerald-500"
                      />
                    )}
                    <AnimatePresence initial={false}>
                      {m.done && (
                        <motion.span
                          key="m-chk"
                          initial={{ scale: 0, rotate: -25 }}
                          animate={{ scale: 1, rotate: 0 }}
                          exit={{ scale: 0, opacity: 0 }}
                          transition={SPRING_SNAPPY}
                        >
                          <Check className="h-3 w-3" />
                        </motion.span>
                      )}
                    </AnimatePresence>
                  </motion.button>
                  <div className="min-w-0 flex-1">
                    <motion.div
                      animate={{ opacity: m.done ? 0.55 : 1 }}
                      transition={{ duration: 0.22 }}
                      className={`text-sm font-semibold ${
                        m.done
                          ? 'text-slate-400 line-through dark:text-slate-500'
                          : 'text-slate-900 dark:text-slate-100'
                      }`}
                    >
                      {m.title}
                    </motion.div>
                    <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
                      <span className="tabular-nums font-medium text-slate-700 dark:text-slate-300">
                        {formatJalaliShort(m.dateJ)}
                      </span>
                      {m.timeStr && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="inline-flex items-center gap-1 tabular-nums">
                            <Clock className="h-3 w-3" />
                            {toPersianDigits(m.timeStr)}
                          </span>
                        </>
                      )}
                      {m.location && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="inline-flex items-center gap-1">
                            <MapPin className="h-3 w-3" />
                            {m.location}
                          </span>
                        </>
                      )}
                      {m.peopleTags.length > 0 && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="theme-accent-text font-medium">
                            {m.peopleTags.join('، ')}
                          </span>
                        </>
                      )}
                    </div>
                    {m.notes && (
                      <p className="mt-1.5 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                        {m.notes}
                      </p>
                    )}
                  </div>
                  <motion.button
                    type="button"
                    whileHover={{ scale: 1.15 }}
                    whileTap={{ scale: 0.85 }}
                    transition={SPRING_SNAPPY}
                    onClick={() => void onDeleteMeeting(m.id)}
                    className="rounded p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/40 dark:hover:text-rose-400"
                    title="حذف جلسه"
                  >
                    <Trash2 className="h-4 w-4" />
                  </motion.button>
                </motion.div>
              );
            })
          )}
        </motion.div>

        {/* Linked Tasks for Selected Person */}
        <AnimatePresence>
          {selectedPerson !== 'all' && (
            <motion.div
              variants={panelReveal}
              initial="hidden"
              animate="visible"
              exit="exit"
              className="theme-surface rounded-xl border p-4"
            >
              <h3 className="mb-2 text-xs font-bold text-slate-700 dark:text-slate-300">
                کارهای مرتبط با «{selectedPerson}» ({toPersianDigits(filteredPersonTasks.length)} مورد)
              </h3>
              {filteredPersonTasks.length === 0 ? (
                <p className="text-xs text-slate-400">تسک مرتبطی با این فرد ثبت نشده است.</p>
              ) : (
                <ul className="divide-y divide-black/5 dark:divide-white/5">
                  {filteredPersonTasks.map((t) => (
                    <li key={t.id} className="flex items-center justify-between py-2 text-xs">
                      <span
                        className={
                          t.done
                            ? 'text-slate-400 line-through'
                            : 'font-medium text-slate-800 dark:text-slate-200'
                        }
                      >
                        {t.title}
                      </span>
                      <span className="text-slate-400 tabular-nums">
                        {t.dueDateJ ? formatJalaliShort(t.dueDateJ) : 'بدون تاریخ'}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </motion.div>
          )}
        </AnimatePresence>
      </section>

      {/* Left Column (5 cols): Trips & Packing Checklists */}
      <section className="space-y-4 xl:col-span-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Plane className="h-4.5 w-4.5 text-slate-500 dark:text-slate-400" />
            <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
              چک‌لیست سفرها
            </h2>
          </div>
          <motion.button
            type="button"
            whileHover={{ scale: 1.03, y: -1 }}
            whileTap={{ scale: 0.94 }}
            transition={SPRING_SNAPPY}
            onClick={() => setShowTripForm((v) => !v)}
            className="theme-surface flex items-center gap-1.5 rounded-lg border px-3.5 py-2 text-xs font-semibold text-slate-800 hover:bg-black/5 dark:text-slate-100 dark:hover:bg-white/5 whitespace-nowrap shrink-0"
          >
            <Plus className="h-4 w-4" />
            <span>{showTripForm ? 'بستن فرم' : 'سفر جدید از قالب'}</span>
          </motion.button>
        </div>

        <AnimatePresence>
          {showTripForm && (
            <motion.form
              variants={panelReveal}
              initial="hidden"
              animate="visible"
              exit="exit"
              onSubmit={(e) => void handleTripSubmit(e)}
              className="theme-surface space-y-3 rounded-xl border p-5"
            >
              <div>
                <label className="mb-1.5 block text-xs font-medium text-slate-500 dark:text-slate-400">
                  انتخاب قالب آماده چک‌لیست
                </label>
                <div className="flex flex-wrap gap-1.5">
                  {Object.entries(TRIP_TEMPLATES).map(([key, tpl]) => (
                    <motion.button
                      key={key}
                      type="button"
                      whileTap={{ scale: 0.94 }}
                      onClick={() => applyTripTemplate(key)}
                      className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                        tTemplate === key
                          ? 'theme-accent-bg'
                          : 'bg-slate-100 text-slate-700 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300'
                      }`}
                    >
                      {tpl.label}
                    </motion.button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <input
                  type="text"
                  required
                  value={tTitle}
                  onChange={(e) => setTTitle(e.target.value)}
                  placeholder="عنوان سفر"
                  className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
                <input
                  type="text"
                  value={tDest}
                  onChange={(e) => setTDest(e.target.value)}
                  placeholder="مقصد"
                  className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
                <div>
                  <label className="mb-1 block text-[11px] text-slate-500">تاریخ رفت</label>
                  <JalaliDatePicker value={tDepartJ} onChange={(v) => v && setTDepartJ(v)} />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] text-slate-500">ددلاین آماده‌سازی</label>
                  <JalaliDatePicker value={tPrepJ} onChange={(v) => v && setTPrepJ(v)} />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-[11px] text-slate-500">
                  آیتم‌های چک‌لیست (هر خط یک مورد)
                </label>
                <textarea
                  rows={4}
                  value={tItemsText}
                  onChange={(e) => setTItemsText(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
              </div>

              <div className="flex justify-end gap-2">
                <motion.button
                  type="button"
                  whileTap={{ scale: 0.94 }}
                  onClick={() => setShowTripForm(false)}
                  className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs text-slate-600 dark:border-slate-700 dark:text-slate-300"
                >
                  انصراف
                </motion.button>
                <motion.button
                  type="submit"
                  whileHover={{ scale: 1.03 }}
                  whileTap={{ scale: 0.94 }}
                  transition={SPRING_SNAPPY}
                  className="theme-accent-bg rounded-lg px-4 py-1.5 text-xs font-semibold"
                >
                  ایجاد چک‌لیست سفر
                </motion.button>
              </div>
            </motion.form>
          )}
        </AnimatePresence>

        {trips.length === 0 ? (
          <div className="theme-surface rounded-xl border border-dashed py-10 text-center text-xs text-slate-400">
            هنوز سفری برنامه‌ریزی نشده است.
          </div>
        ) : (
          <motion.div
            variants={staggerContainer}
            initial="hidden"
            animate="visible"
            className="space-y-4"
          >
            {trips.map((tr) => {
              const daysToDeparture = diffDaysJalali(todayJ, tr.departureDateJ);
              const isApproaching = daysToDeparture >= 0 && daysToDeparture <= 14;
              const doneItems = tr.items.filter((i) => i.done).length;
              const totalItems = tr.items.length;
              const progress = totalItems > 0 ? Math.round((doneItems / totalItems) * 100) : 0;

              return (
                <motion.div
                  key={tr.id}
                  layout
                  variants={staggerItem}
                  whileHover={{ y: -3, transition: SPRING_SNAPPY }}
                  className={`theme-surface rounded-xl border p-5 shadow-xs transition-shadow hover:shadow-md ${
                    isApproaching ? 'border-amber-400/80 dark:border-amber-600/70' : ''
                  }`}
                >
                  {isApproaching && (
                    <div className="mb-3 flex items-center gap-2 rounded-lg bg-amber-50 px-3 py-2 text-xs font-medium text-amber-800 dark:bg-amber-950/40 dark:text-amber-300">
                      <AlertTriangle className="h-4 w-4 shrink-0" />
                      <span className="tabular-nums">
                        {daysToDeparture === 0
                          ? 'حرکت سفر امروز است!'
                          : `نزدیک شدن به سفر: ${toPersianDigits(daysToDeparture)} روز تا تاریخ رفت باقی مانده است.`}
                      </span>
                    </div>
                  )}

                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                        {tr.title} {tr.destination ? `— ${tr.destination}` : ''}
                      </h3>
                      <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-500 tabular-nums dark:text-slate-400">
                        <span>رفت: {formatJalaliShort(tr.departureDateJ)}</span>
                        <span aria-hidden="true">·</span>
                        <span>ددلاین آماده‌سازی: {formatJalaliShort(tr.prepDeadlineJ)}</span>
                      </div>
                    </div>
                    <motion.button
                      type="button"
                      whileHover={{ scale: 1.15 }}
                      whileTap={{ scale: 0.85 }}
                      transition={SPRING_SNAPPY}
                      onClick={() => void onDeleteTrip(tr.id)}
                      className="rounded p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/40 dark:hover:text-rose-400"
                      title="حذف سفر"
                    >
                      <Trash2 className="h-4 w-4" />
                    </motion.button>
                  </div>

                  {/* Smooth Spring Progress */}
                  <div className="mt-3">
                    <div className="mb-1 flex justify-between text-xs tabular-nums text-slate-500">
                      <span>آمادگی سفر</span>
                      <span className="font-semibold text-slate-800 dark:text-slate-200">
                        {toPersianDigits(doneItems)} از {toPersianDigits(totalItems)} (
                        {toPersianDigits(progress)}٪)
                      </span>
                    </div>
                    <div className="theme-subtle h-1.5 w-full overflow-hidden rounded-full">
                      <motion.div
                        initial={{ scaleX: 0 }}
                        animate={{ scaleX: progress / 100 }}
                        transition={SPRING_GENTLE}
                        style={{ transformOrigin: 'right center' }}
                        className="h-full w-full rounded-full bg-amber-500"
                      />
                    </div>
                  </div>

                  {/* Checklist Items */}
                  <ul className="mt-3.5 space-y-2 border-t border-black/5 pt-3 dark:border-white/5">
                    {tr.items.map((item) => {
                      const isPulsing = pulsedKey === `ti:${item.id}`;
                      return (
                        <li
                          key={item.id}
                          className="group flex items-center justify-between gap-2 text-xs"
                        >
                          <button
                            type="button"
                            onClick={() => {
                              if (!item.done) triggerPulse(`ti:${item.id}`);
                              void onToggleTripItem(item.id, !item.done);
                            }}
                            className="flex min-w-0 flex-1 items-center gap-2 text-right"
                          >
                            <motion.span
                              whileHover={{ scale: 1.15 }}
                              whileTap={{ scale: 0.84 }}
                              transition={SPRING_SNAPPY}
                              className={`relative flex h-4 w-4 shrink-0 items-center justify-center rounded border transition-colors duration-200 ${
                                item.done
                                  ? 'border-emerald-600 bg-emerald-600 text-white'
                                  : 'border-slate-300 bg-white dark:border-slate-600 dark:bg-slate-950'
                              }`}
                            >
                              {isPulsing && (
                                <span
                                  aria-hidden="true"
                                  className="check-ring-pulse pointer-events-none absolute inset-0 rounded border-2 border-emerald-500"
                                />
                              )}
                              <AnimatePresence initial={false}>
                                {item.done && (
                                  <motion.span
                                    key="ti-chk"
                                    initial={{ scale: 0, rotate: -25 }}
                                    animate={{ scale: 1, rotate: 0 }}
                                    exit={{ scale: 0, opacity: 0 }}
                                    transition={SPRING_SNAPPY}
                                  >
                                    <Check className="h-3 w-3" />
                                  </motion.span>
                                )}
                              </AnimatePresence>
                            </motion.span>
                            <motion.span
                              animate={{ opacity: item.done ? 0.55 : 1 }}
                              transition={{ duration: 0.22 }}
                              className={
                                item.done
                                  ? 'text-slate-400 line-through'
                                  : 'text-slate-700 dark:text-slate-200'
                              }
                            >
                              {item.title}
                            </motion.span>
                          </button>
                          <motion.button
                            type="button"
                            whileHover={{ scale: 1.15 }}
                            whileTap={{ scale: 0.85 }}
                            transition={SPRING_SNAPPY}
                            onClick={() => void onDeleteTripItem(item.id)}
                            className="rounded p-0.5 text-slate-400 opacity-0 transition-opacity hover:text-rose-600 group-hover:opacity-100"
                          >
                            <Trash2 className="h-3 w-3" />
                          </motion.button>
                        </li>
                      );
                    })}
                  </ul>

                  {/* Add item */}
                  <div className="mt-3 flex items-center gap-2 pt-2">
                    <input
                      type="text"
                      value={newTripItemDrafts[tr.id] ?? ''}
                      onChange={(e) =>
                        setNewTripItemDrafts((p) => ({ ...p, [tr.id]: e.target.value }))
                      }
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          const val = (newTripItemDrafts[tr.id] ?? '').trim();
                          if (val) {
                            void onAddTripItem(tr.id, val);
                            setNewTripItemDrafts((p) => ({ ...p, [tr.id]: '' }));
                          }
                        }
                      }}
                      placeholder="افزودن آیتم به چک‌لیست سفر..."
                      className="theme-subtle flex-1 rounded-md border border-slate-200/80 px-2.5 py-1.5 text-xs text-slate-900 dark:border-slate-700 dark:text-slate-100"
                    />
                    <motion.button
                      type="button"
                      whileHover={{ scale: 1.04 }}
                      whileTap={{ scale: 0.94 }}
                      transition={SPRING_SNAPPY}
                      onClick={() => {
                        const val = (newTripItemDrafts[tr.id] ?? '').trim();
                        if (val) {
                          void onAddTripItem(tr.id, val);
                          setNewTripItemDrafts((p) => ({ ...p, [tr.id]: '' }));
                        }
                      }}
                      className="rounded-md border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                    >
                      افزودن
                    </motion.button>
                  </div>
                </motion.div>
              );
            })}
          </motion.div>
        )}
      </section>
    </div>
  );
}
