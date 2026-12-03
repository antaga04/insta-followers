import { createContext, useContext } from 'react';
import type { Graph, Notes, Reason } from '../../lib/insta.ts';
import type { NotePatch } from '../../lib/store.ts';
import type { Dict, Lang } from '../../i18n/index.ts';

export interface AppApi {
  graph: Graph;
  notes: Notes;
  setNote: (user: string, patch: NotePatch) => void;
  setNotes: (notes: Notes) => void;
  openWho: (user: string) => void;
  goTab: (tab: string, opts?: { group?: string; cleanGroup?: string }) => void;
  cleanGroup: string;
  setCleanGroup: (g: string) => void;
  storageError: string | null;
}

export const AppCtx = createContext<AppApi | null>(null);

export function useApp(): AppApi {
  const v = useContext(AppCtx);
  if (!v) throw new Error('AppCtx missing');
  return v;
}

export interface LangApi { lang: Lang; t: Dict; setLang: (l: Lang) => void }
export const LangCtx = createContext<LangApi | null>(null);
export function useT(): LangApi {
  const v = useContext(LangCtx);
  if (!v) throw new Error('LangCtx missing');
  return v;
}

export const pct = (n: number, total: number) => (total ? `${Math.round((100 * n) / total)}%` : '0%');

export const reasonText = (t: Dict, rs: Reason[]) => rs.map((r) => t.reasons[r.code](r.n ?? 0)).join(', ') || '—';
