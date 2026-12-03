import { en, type Dict } from './en.ts';
import { es } from './es.ts';

export type Lang = 'en' | 'es';
export const LANGS: Lang[] = ['en', 'es'];
export const LANG_NAMES: Record<Lang, string> = { en: 'English', es: 'Español' };
export const dicts: Record<Lang, Dict> = { en, es };
export type { Dict };

/** URL of the home page in a language: English lives at /, Spanish at /es/. */
export const homePath = (lang: Lang) => (lang === 'en' ? '/' : `/${lang}/`);

const escapeHtml = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** Tiny markup for translations: **bold** and `code`. Escapes everything else. */
export function md(s: string): string {
  return escapeHtml(s)
    .replace(/\*\*(.+?)\*\*/g, '<b>$1</b>')
    .replace(/`(.+?)`/g, '<code>$1</code>');
}
