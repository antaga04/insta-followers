/**
 * Theme and language preferences, kept in this browser's localStorage only.
 * The same logic runs inline in <head> (see Base.astro) before first paint,
 * so the page never flashes the wrong theme.
 */
import { LANG_KEY, THEME_KEY } from './store.ts';

export type Theme = 'system' | 'light' | 'dark';

export function getTheme(): Theme {
  try {
    const v = localStorage.getItem(THEME_KEY);
    return v === 'light' || v === 'dark' ? v : 'system';
  } catch { return 'system'; }
}

export function setTheme(theme: Theme) {
  try {
    if (theme === 'system') localStorage.removeItem(THEME_KEY); else localStorage.setItem(THEME_KEY, theme);
  } catch { /* storage blocked: the choice just won't be remembered */ }
  const root = document.documentElement;
  if (theme === 'system') root.removeAttribute('data-theme'); else root.setAttribute('data-theme', theme);
}

export function rememberLang(lang: string) {
  try { localStorage.setItem(LANG_KEY, lang); } catch { /* ignore */ }
}
