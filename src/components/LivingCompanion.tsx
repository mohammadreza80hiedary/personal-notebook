import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import type { CompanionMood } from '../types';

interface LivingCompanionProps {
  mood: CompanionMood;
  reactionKey?: number;
  caption?: string | null;
  onClick?: () => void;
}

const SPARK_VECTORS = [
  { x: -16, y: -14 },
  { x: 17, y: -13 },
  { x: -17, y: 12 },
  { x: 16, y: 13 },
];

export function LivingCompanion({
  mood,
  reactionKey = 0,
  caption,
  onClick,
}: LivingCompanionProps) {
  const prefersReduced = useReducedMotion();
  const containerRef = useRef<HTMLButtonElement>(null);
  const [gaze, setGaze] = useState({ x: 0, y: 0 });
  const [blinking, setBlinking] = useState(false);

  // Regular natural blinking every ~3.4 seconds
  useEffect(() => {
    if (prefersReduced) return;
    let blinkTimeout: number | undefined;
    const interval = window.setInterval(() => {
      setBlinking(true);
      blinkTimeout = window.setTimeout(() => setBlinking(false), 160);
    }, 3400);

    return () => {
      window.clearInterval(interval);
      if (blinkTimeout) window.clearTimeout(blinkTimeout);
    };
  }, [prefersReduced]);

  // Smooth cursor-following eyes
  useEffect(() => {
    if (prefersReduced) return;
    let rafId = 0;

    const handleMove = (e: MouseEvent) => {
      if (rafId) return;
      rafId = window.requestAnimationFrame(() => {
        rafId = 0;
        const el = containerRef.current;
        if (!el) return;
        const rect = el.getBoundingClientRect();
        const cx = rect.left + rect.width / 2;
        const cy = rect.top + rect.height / 2;
        const dx = e.clientX - cx;
        const dy = e.clientY - cy;
        const dist = Math.hypot(dx, dy) || 1;
        const maxOffset = 2.8;
        const factor = Math.min(1, dist / 210);
        setGaze({
          x: (dx / dist) * maxOffset * factor,
          y: (dy / dist) * maxOffset * factor,
        });
      });
    };

    window.addEventListener('mousemove', handleMove, { passive: true });
    return () => {
      window.removeEventListener('mousemove', handleMove);
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [prefersReduced]);

  const strokeColor =
    mood === 'celebrate'
      ? '#10B981'
      : mood === 'alert'
        ? '#F59E0B'
        : 'var(--accent)';

  const moodLabel =
    caption ||
    (mood === 'celebrate'
      ? 'آفرین! یک کار با موفقیت انجام شد'
      : mood === 'theme'
        ? 'تم جدید فعال شد'
        : mood === 'focus'
          ? 'حالت تمرکز روی بوم یادداشت‌ها'
          : mood === 'alert'
            ? 'یادآور یا ددلاین نزدیک دارید'
            : 'همراه زنده برنامه‌ریزی محمدرضا');

  return (
    <motion.button
      ref={containerRef}
      type="button"
      onClick={onClick}
      title={moodLabel}
      aria-label={moodLabel}
      whileHover={prefersReduced ? undefined : { scale: 1.08 }}
      whileTap={prefersReduced ? undefined : { scale: 0.92 }}
      transition={{ type: 'spring', stiffness: 420, damping: 22 }}
      className="group relative flex items-center gap-2.5 rounded-xl px-1.5 py-1 transition-colors hover:bg-black/5 focus-visible:outline-2 focus-visible:outline-amber-500 dark:hover:bg-white/5 shrink-0"
    >
      {/* Animated Body */}
      <motion.div
        key={`${mood}-${reactionKey}`}
        animate={
          prefersReduced
            ? undefined
            : mood === 'celebrate'
              ? {
                  y: [0, -10, 2, -4, 0],
                  scale: [1, 1.18, 0.95, 1.06, 1],
                  rotate: [0, -10, 10, -4, 0],
                }
              : mood === 'theme'
                ? {
                    rotate: [0, 180, 360],
                    scale: [1, 1.18, 1],
                  }
                : mood === 'alert'
                  ? {
                      rotate: [0, -9, 9, -6, 6, 0],
                      y: [0, -3, 0],
                    }
                  : {
                      y: [0, -4.5, 0],
                      scale: [1, 1.035, 1],
                    }
        }
        transition={
          mood === 'celebrate'
            ? { duration: 0.72, ease: [0.16, 1, 0.3, 1] }
            : mood === 'theme'
              ? { duration: 0.65, ease: [0.16, 1, 0.3, 1] }
              : mood === 'alert'
                ? { duration: 0.8, repeat: Infinity, repeatDelay: 2.2, ease: 'easeInOut' }
                : { duration: 2.9, repeat: Infinity, ease: 'easeInOut' }
        }
        className="relative h-11 w-11"
      >
        <svg viewBox="0 0 48 48" className="h-11 w-11 overflow-visible" aria-hidden="true">
          {/* Expanding Alert / Celebrate / Theme Ripple */}
          {!prefersReduced && (mood === 'celebrate' || mood === 'theme' || mood === 'alert') && (
            <motion.circle
              cx="24"
              cy="24"
              r="18"
              fill="none"
              stroke={strokeColor}
              strokeWidth="2"
              initial={{ scale: 0.85, opacity: 0.85 }}
              animate={{ scale: 1.55, opacity: 0 }}
              transition={
                mood === 'alert'
                  ? { duration: 1.4, repeat: Infinity, repeatDelay: 1.6, ease: 'easeOut' }
                  : { duration: 0.65, ease: 'easeOut' }
              }
              style={{ transformOrigin: '24px 24px' }}
            />
          )}

          {/* Continuous Breathing Outer Ring */}
          <motion.circle
            cx="24"
            cy="24"
            r="20.5"
            fill="none"
            strokeWidth="1.6"
            strokeDasharray={mood === 'focus' ? '5 4' : undefined}
            stroke={strokeColor}
            animate={
              prefersReduced
                ? { opacity: 0.35 }
                : mood === 'focus'
                  ? { rotate: 360, opacity: [0.45, 0.85, 0.45] }
                  : {
                      scale: [0.95, 1.07, 0.95],
                      opacity: [0.22, 0.58, 0.22],
                    }
            }
            transition={
              mood === 'focus'
                ? {
                    rotate: { duration: 9, repeat: Infinity, ease: 'linear' },
                    opacity: { duration: 2.4, repeat: Infinity, ease: 'easeInOut' },
                  }
                : { duration: 2.9, repeat: Infinity, ease: 'easeInOut' }
            }
            style={{ transformOrigin: '24px 24px' }}
          />

          {/* Soft Core Glow */}
          <circle
            cx="24"
            cy="24"
            r="16.5"
            fill="var(--accent-soft)"
            opacity={mood === 'idle' ? 0.55 : 0.9}
          />

          {/* Minimalist Rounded Pebble Shell */}
          <rect
            x="7"
            y="7"
            width="34"
            height="34"
            rx="13"
            fill="var(--bg-subtle)"
            stroke={strokeColor}
            strokeWidth="1.9"
          />

          {/* Subtle Top Specular Arc */}
          <path
            d="M15 12 Q24 9.5 33 12"
            fill="none"
            stroke="var(--text-primary)"
            strokeOpacity="0.18"
            strokeWidth="1.6"
            strokeLinecap="round"
          />

          {/* Expressive Eyes */}
          {mood === 'celebrate' || mood === 'theme' ? (
            <g
              stroke={mood === 'celebrate' ? '#10B981' : 'var(--accent)'}
              strokeWidth="2.3"
              strokeLinecap="round"
              fill="none"
            >
              <path d="M14.5 23 Q17.8 18.5 21 23" />
              <path d="M27 23 Q30.2 18.5 33.5 23" />
            </g>
          ) : blinking ? (
            <g stroke="var(--text-primary)" strokeWidth="2.2" strokeLinecap="round">
              <line x1="15" y1="22.5" x2="20" y2="22.5" />
              <line x1="28" y1="22.5" x2="33" y2="22.5" />
            </g>
          ) : (
            <g
              style={{
                transform: `translate3d(${gaze.x}px, ${gaze.y}px, 0)`,
                transition: 'transform 110ms ease-out',
              }}
            >
              <circle
                cx="17.8"
                cy="22"
                r={mood === 'focus' ? 2.8 : 2.5}
                fill="var(--text-primary)"
              />
              <circle
                cx="30.2"
                cy="22"
                r={mood === 'focus' ? 2.8 : 2.5}
                fill="var(--text-primary)"
              />
              <circle cx="18.7" cy="21" r="0.85" fill="var(--bg-surface)" />
              <circle cx="31.1" cy="21" r="0.85" fill="var(--bg-surface)" />
            </g>
          )}

          {/* Expressive Mouth */}
          {mood === 'celebrate' || mood === 'theme' ? (
            <path
              d="M19.5 29 Q24 33.5 28.5 29"
              fill="none"
              stroke={mood === 'celebrate' ? '#10B981' : 'var(--accent)'}
              strokeWidth="2.2"
              strokeLinecap="round"
            />
          ) : mood === 'alert' ? (
            <circle cx="24" cy="30.5" r="2" fill="#F59E0B" />
          ) : mood === 'focus' ? (
            <line
              x1="20.5"
              y1="30"
              x2="27.5"
              y2="30"
              stroke="var(--text-secondary)"
              strokeWidth="1.9"
              strokeLinecap="round"
            />
          ) : (
            <path
              d="M20.5 29.2 Q24 31.8 27.5 29.2"
              fill="none"
              stroke="var(--text-secondary)"
              strokeWidth="1.9"
              strokeLinecap="round"
            />
          )}

          {/* Bursting Sparks on Celebrate or Theme Change */}
          {!prefersReduced &&
            (mood === 'celebrate' || mood === 'theme') &&
            SPARK_VECTORS.map((vec, i) => (
              <motion.circle
                key={i}
                cx="24"
                cy="24"
                r="2.2"
                fill={mood === 'celebrate' ? '#10B981' : 'var(--accent)'}
                initial={{ x: 0, y: 0, scale: 0.4, opacity: 1 }}
                animate={{ x: vec.x, y: vec.y, scale: [0.6, 1.2, 0], opacity: [1, 1, 0] }}
                transition={{ duration: 0.62, delay: i * 0.03, ease: 'easeOut' }}
              />
            ))}

          {/* Checkmark Badge on Celebrate */}
          {mood === 'celebrate' && (
            <motion.g
              initial={{ scale: 0, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              transition={{ type: 'spring', stiffness: 460, damping: 18 }}
              style={{ transformOrigin: '39px 10px' }}
            >
              <circle cx="39" cy="10" r="6" fill="#10B981" />
              <path
                d="M36.5 10 L38.3 11.8 L41.8 8.2"
                fill="none"
                stroke="#ffffff"
                strokeWidth="1.8"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </motion.g>
          )}
        </svg>
      </motion.div>

      {/* Spring Whisper Caption when reacting */}
      <AnimatePresence>
        {caption && (
          <motion.span
            key={caption}
            initial={{ opacity: 0, x: 10, scale: 0.94 }}
            animate={{ opacity: 1, x: 0, scale: 1 }}
            exit={{ opacity: 0, x: 6, scale: 0.95 }}
            transition={{ type: 'spring', stiffness: 380, damping: 26 }}
            className="theme-accent-soft hidden max-w-[210px] truncate rounded-lg px-2.5 py-1 text-xs font-semibold lg:inline"
          >
            {caption}
          </motion.span>
        )}
      </AnimatePresence>
    </motion.button>
  );
}
