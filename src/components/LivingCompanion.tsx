import { useEffect, useRef, useState } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import type { CompanionMood } from '../types';

interface LivingCompanionProps {
  mood: CompanionMood;
  caption?: string | null;
  onClick?: () => void;
}

export function LivingCompanion({ mood, caption, onClick }: LivingCompanionProps) {
  const prefersReduced = useReducedMotion();
  const containerRef = useRef<HTMLButtonElement>(null);
  const [gaze, setGaze] = useState({ x: 0, y: 0 });
  const [blinking, setBlinking] = useState(false);

  // Subtle periodic blink every ~4.2 seconds
  useEffect(() => {
    if (prefersReduced) return;
    let blinkTimeout: number | undefined;
    const interval = window.setInterval(() => {
      setBlinking(true);
      blinkTimeout = window.setTimeout(() => setBlinking(false), 150);
    }, 4200);

    return () => {
      window.clearInterval(interval);
      if (blinkTimeout) window.clearTimeout(blinkTimeout);
    };
  }, [prefersReduced]);

  // Smooth mouse-tracking pupils (throttled via requestAnimationFrame)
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
        const maxOffset = 2.4;
        const factor = Math.min(1, dist / 240);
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

  const moodLabel =
    caption ||
    (mood === 'celebrate'
      ? 'آفرین! یک کار با موفقیت انجام شد'
      : mood === 'focus'
        ? 'حالت تمرکز روی بوم یادداشت‌ها'
        : mood === 'alert'
          ? 'یادآور یا ددلاین نزدیک دارید'
          : 'همراه برنامه‌ریزی محمدرضا');

  return (
    <motion.button
      ref={containerRef}
      type="button"
      onClick={onClick}
      title={moodLabel}
      aria-label={moodLabel}
      whileHover={prefersReduced ? undefined : { scale: 1.06 }}
      whileTap={prefersReduced ? undefined : { scale: 0.95 }}
      className="group relative flex items-center gap-2 rounded-xl px-1.5 py-1 transition-colors hover:bg-black/5 focus-visible:outline-2 focus-visible:outline-amber-500 dark:hover:bg-white/5 shrink-0"
    >
      <motion.div
        animate={
          prefersReduced
            ? undefined
            : mood === 'celebrate'
              ? { y: [0, -5, 0], scale: [1, 1.09, 1] }
              : mood === 'alert'
                ? { rotate: [0, -6, 6, -3, 0] }
                : { y: [0, -2, 0] }
        }
        transition={
          mood === 'celebrate'
            ? { duration: 0.55, ease: [0.16, 1, 0.3, 1] }
            : mood === 'alert'
              ? { duration: 0.65, ease: 'easeInOut' }
              : { duration: 3.6, repeat: Infinity, ease: 'easeInOut' }
        }
        className="relative h-9 w-9"
      >
        <svg
          viewBox="0 0 44 44"
          className="h-9 w-9 overflow-visible"
          aria-hidden="true"
        >
          {/* Ambient aura ring for focus / celebrate / alert */}
          <motion.circle
            cx="22"
            cy="22"
            r="19"
            fill="none"
            strokeWidth="1.5"
            stroke={
              mood === 'celebrate'
                ? '#10B981'
                : mood === 'alert'
                  ? '#F59E0B'
                  : 'var(--accent)'
            }
            initial={false}
            animate={
              prefersReduced
                ? { opacity: mood === 'idle' ? 0.18 : 0.55 }
                : {
                    opacity: mood === 'idle' ? [0.14, 0.28, 0.14] : [0.35, 0.75, 0.35],
                    scale: mood === 'focus' ? [1, 1.05, 1] : [1, 1.03, 1],
                  }
            }
            transition={{ duration: 2.8, repeat: Infinity, ease: 'easeInOut' }}
            style={{ transformOrigin: '22px 22px' }}
          />

          {/* Main minimalist geometric pebble body */}
          <rect
            x="6"
            y="6"
            width="32"
            height="32"
            rx="12"
            fill="var(--bg-subtle)"
            stroke={
              mood === 'celebrate'
                ? '#10B981'
                : mood === 'alert'
                  ? '#F59E0B'
                  : 'var(--accent)'
            }
            strokeWidth="1.6"
          />

          {/* Soft inner highlight */}
          <path
            d="M14 10.5 Q22 8.5 30 10.5"
            fill="none"
            stroke="var(--text-primary)"
            strokeOpacity="0.14"
            strokeWidth="1.4"
            strokeLinecap="round"
          />

          {/* Expressive eyes */}
          {mood === 'celebrate' ? (
            <g stroke="#10B981" strokeWidth="2.1" strokeLinecap="round" fill="none">
              <path d="M13.5 21.5 Q16.5 17.5 19.5 21.5" />
              <path d="M24.5 21.5 Q27.5 17.5 30.5 21.5" />
            </g>
          ) : blinking ? (
            <g stroke="var(--text-primary)" strokeWidth="2" strokeLinecap="round">
              <line x1="14" y1="21" x2="18.5" y2="21" />
              <line x1="25.5" y1="21" x2="30" y2="21" />
            </g>
          ) : (
            <g
              style={{
                transform: `translate(${gaze.x}px, ${gaze.y}px)`,
                transition: 'transform 120ms ease-out',
              }}
            >
              <circle
                cx="16.2"
                cy="20.5"
                r={mood === 'focus' ? 2.5 : 2.2}
                fill="var(--text-primary)"
              />
              <circle
                cx="27.8"
                cy="20.5"
                r={mood === 'focus' ? 2.5 : 2.2}
                fill="var(--text-primary)"
              />
              {/* Tiny eye catchlight */}
              <circle cx="17" cy="19.7" r="0.7" fill="var(--bg-surface)" />
              <circle cx="28.6" cy="19.7" r="0.7" fill="var(--bg-surface)" />
            </g>
          )}

          {/* Expressive minimalist mouth */}
          {mood === 'celebrate' ? (
            <path
              d="M18.5 27 Q22 30.5 25.5 27"
              fill="none"
              stroke="#10B981"
              strokeWidth="1.9"
              strokeLinecap="round"
            />
          ) : mood === 'alert' ? (
            <circle cx="22" cy="28" r="1.6" fill="#F59E0B" />
          ) : mood === 'focus' ? (
            <line
              x1="19.5"
              y1="27.8"
              x2="24.5"
              y2="27.8"
              stroke="var(--text-secondary)"
              strokeWidth="1.7"
              strokeLinecap="round"
            />
          ) : (
            <path
              d="M19.2 27.2 Q22 29.3 24.8 27.2"
              fill="none"
              stroke="var(--text-secondary)"
              strokeWidth="1.7"
              strokeLinecap="round"
            />
          )}

          {/* Tiny check badge on celebrate */}
          {mood === 'celebrate' && (
            <motion.g
              initial={{ scale: 0, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              transition={{ type: 'spring', stiffness: 420, damping: 18 }}
            >
              <circle cx="36" cy="9" r="5.5" fill="#10B981" />
              <path
                d="M33.8 9 L35.4 10.6 L38.4 7.4"
                fill="none"
                stroke="#ffffff"
                strokeWidth="1.6"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </motion.g>
          )}
        </svg>
      </motion.div>

      {/* Quiet contextual micro-reaction text */}
      {caption && (
        <motion.span
          initial={{ opacity: 0, x: 6 }}
          animate={{ opacity: 1, x: 0 }}
          exit={{ opacity: 0 }}
          className="hidden max-w-[180px] truncate text-xs font-medium text-slate-600 lg:inline dark:text-slate-300"
        >
          {caption}
        </motion.span>
      )}
    </motion.button>
  );
}
