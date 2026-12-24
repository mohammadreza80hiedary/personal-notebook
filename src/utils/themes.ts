import type { ThemeId } from '../types';

export interface ThemeMeta {
  id: ThemeId;
  name: string;
  subtitle: string;
  isDark: boolean;
  swatches: [string, string, string]; // [canvas, surface, accent]
}

export const THEMES: ThemeMeta[] = [
  {
    id: 'desert-slate',
    name: 'شب کویری / گرافیتی',
    subtitle: 'Dark Slate & Amber',
    isDark: true,
    swatches: ['#0d1016', '#151a23', '#f59e0b'],
  },
  {
    id: 'warm-parchment',
    name: 'کاغذی گرم',
    subtitle: 'Warm Daylight / Parchment',
    isDark: false,
    swatches: ['#f6f1e7', '#fffdf8', '#b45309'],
  },
  {
    id: 'deep-ocean',
    name: 'اقیانوسی عمیق',
    subtitle: 'Deep Ocean / Cyan',
    isDark: true,
    swatches: ['#07131e', '#0d1f30', '#06b6d4'],
  },
  {
    id: 'sage-stone',
    name: 'مریم‌گلی / مینیمال',
    subtitle: 'Sage & Stone',
    isDark: false,
    swatches: ['#f2f4f1', '#ffffff', '#2f6f5e'],
  },
];

export function applyThemeToDocument(themeId: ThemeId): void {
  const meta = THEMES.find((t) => t.id === themeId) ?? THEMES[0];
  const root = document.documentElement;
  root.setAttribute('data-theme', meta.id);
  if (meta.isDark) {
    root.classList.add('dark');
  } else {
    root.classList.remove('dark');
  }
}
