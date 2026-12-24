import { useState, type FormEvent } from 'react';
import { Delete, KeyRound, Lock, ShieldCheck } from 'lucide-react';
import { motion } from 'framer-motion';
import { api, ApiError } from '../services/api';
import { formatJalaliFull, getTodayJalaliKey, toEnglishDigits, toPersianDigits } from '../utils/jalali';

interface PinLockScreenProps {
  isPinConfigured: boolean;
  onUnlocked: (token: string) => void;
}

export function PinLockScreen({ isPinConfigured, onUnlocked }: PinLockScreenProps) {
  const [pin, setPin] = useState('');
  const [confirmPin, setConfirmPin] = useState('');
  const [step, setStep] = useState<'enter' | 'confirm'>('enter');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const todayText = formatJalaliFull(getTodayJalaliKey());
  const isSetup = !isPinConfigured;

  const activeValue = isSetup && step === 'confirm' ? confirmPin : pin;
  const setActiveValue = (val: string) => {
    const clean = toEnglishDigits(val).replace(/\D/g, '').slice(0, 8);
    if (isSetup && step === 'confirm') {
      setConfirmPin(clean);
    } else {
      setPin(clean);
    }
    setError('');
  };

  const handleDigitClick = (digit: string) => {
    if (activeValue.length >= 8) return;
    setActiveValue(activeValue + digit);
  };

  const handleBackspace = () => {
    setActiveValue(activeValue.slice(0, -1));
  };

  const handleSubmit = async (e?: FormEvent) => {
    e?.preventDefault();
    setError('');

    if (isSetup) {
      if (step === 'enter') {
        if (pin.length < 4) {
          setError('لطفاً حداقل ۴ رقم برای پین‌کد انتخاب کنید.');
          return;
        }
        setStep('confirm');
        return;
      }
      if (confirmPin !== pin) {
        setError('تکرار پین‌کد مطابقت ندارد. دوباره تلاش کنید.');
        setConfirmPin('');
        return;
      }

      setLoading(true);
      try {
        const { token } = await api.setupPin(pin);
        onUnlocked(token);
      } catch (err) {
        setError(err instanceof ApiError ? err.message : 'خطا در ذخیره پین‌کد');
      } finally {
        setLoading(false);
      }
      return;
    }

    if (pin.length < 4) {
      setError('پین‌کد حداقل ۴ رقم است.');
      return;
    }
    setLoading(true);
    try {
      const { token } = await api.loginPin(pin);
      onUnlocked(token);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'پین‌کد نادرست است.');
      setPin('');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="theme-canvas flex min-h-screen w-full items-center justify-center p-6">
      <motion.div
        initial={{ opacity: 0, y: 14, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
        className="theme-surface w-full max-w-md rounded-2xl border p-8 shadow-xl"
      >
        <div className="mb-8 text-center">
          <div className="theme-accent-soft mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-xl">
            {isSetup ? <ShieldCheck className="h-6 w-6" /> : <Lock className="h-6 w-6" />}
          </div>
          <h1 className="text-xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
            برنامه‌های روزانه محمدرضا
          </h1>
          <p className="mt-1.5 text-sm text-slate-500 dark:text-slate-400">
            {isSetup
              ? step === 'enter'
                ? 'اولین ورود — یک پین‌کد شخصی (۴ تا ۸ رقم) تعریف کنید'
                : 'پین‌کد انتخابی را برای تایید دوباره وارد کنید'
              : 'برای ورود به فضای برنامه‌ریزی، پین‌کد خود را وارد کنید'}
          </p>
          <p className="mt-2 text-xs text-slate-400 tabular-nums dark:text-slate-500">{todayText}</p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-6">
          <div>
            <input
              type="password"
              inputMode="numeric"
              autoFocus
              value={activeValue}
              onChange={(e) => setActiveValue(e.target.value)}
              placeholder={isSetup && step === 'confirm' ? 'تکرار پین‌کد' : 'پین‌کد ۴ تا ۸ رقمی'}
              className="theme-subtle w-full rounded-xl border border-slate-200 px-4 py-3 text-center text-lg font-semibold tracking-[0.45em] text-slate-900 tabular-nums transition-colors focus:border-amber-500 focus:outline-none dark:border-slate-700 dark:text-slate-100"
            />
            <div className="mt-3 flex justify-center gap-2">
              {Array.from({ length: Math.max(4, activeValue.length) }).map((_, idx) => (
                <span
                  key={idx}
                  style={idx < activeValue.length ? { backgroundColor: 'var(--accent)' } : undefined}
                  className={`h-2 w-2 rounded-full transition-colors ${
                    idx < activeValue.length ? '' : 'bg-slate-300 dark:bg-slate-700'
                  }`}
                />
              ))}
            </div>
          </div>

          {error && (
            <p className="rounded-lg border border-rose-300/60 bg-rose-500/10 px-3 py-2 text-center text-xs font-medium text-rose-600 dark:text-rose-300">
              {error}
            </p>
          )}

          <div dir="ltr" className="grid grid-cols-3 gap-2">
            {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((d) => (
              <button
                key={d}
                type="button"
                onClick={() => handleDigitClick(d)}
                className="theme-subtle flex h-11 items-center justify-center rounded-lg border border-slate-200/80 text-base font-medium text-slate-800 tabular-nums transition-transform active:scale-95 dark:border-slate-700/80 dark:text-slate-100"
              >
                {toPersianDigits(d)}
              </button>
            ))}
            <button
              type="button"
              onClick={() => {
                if (isSetup && step === 'confirm') {
                  setStep('enter');
                  setConfirmPin('');
                } else {
                  setActiveValue('');
                }
              }}
              className="theme-subtle flex h-11 items-center justify-center rounded-lg border border-slate-200/80 text-xs font-medium text-slate-500 transition-transform active:scale-95 dark:border-slate-700/80 dark:text-slate-400"
            >
              {isSetup && step === 'confirm' ? 'بازگشت' : 'پاک کردن'}
            </button>
            <button
              type="button"
              onClick={() => handleDigitClick('0')}
              className="theme-subtle flex h-11 items-center justify-center rounded-lg border border-slate-200/80 text-base font-medium text-slate-800 tabular-nums transition-transform active:scale-95 dark:border-slate-700/80 dark:text-slate-100"
            >
              {toPersianDigits('0')}
            </button>
            <button
              type="button"
              onClick={handleBackspace}
              aria-label="حذف رقم آخر"
              className="theme-subtle flex h-11 items-center justify-center rounded-lg border border-slate-200/80 text-slate-600 transition-transform active:scale-95 dark:border-slate-700/80 dark:text-slate-300"
            >
              <Delete className="h-4 w-4" />
            </button>
          </div>

          <button
            type="submit"
            disabled={loading || activeValue.length < 4}
            className="theme-accent-bg flex w-full items-center justify-center gap-2 rounded-xl px-4 py-3 text-sm font-semibold transition-opacity disabled:cursor-not-allowed disabled:opacity-45"
          >
            <KeyRound className="h-4 w-4" />
            <span>
              {loading
                ? 'در حال بررسی...'
                : isSetup
                  ? step === 'enter'
                    ? 'ادامه و تایید پین‌کد'
                    : 'ذخیره پین‌کد و ورود'
                  : 'ورود به داشبورد'}
            </span>
          </button>
        </form>

        <p className="mt-6 text-center text-xs text-slate-400 dark:text-slate-500">
          ذخیره‌سازی پایدار در پایگاه داده SQLite روی سرور شخصی
        </p>
      </motion.div>
    </div>
  );
}
