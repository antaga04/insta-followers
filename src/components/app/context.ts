import { createContext, useContext } from 'react';
import type { Graph, Notes } from '../../lib/insta.ts';
import type { NotePatch } from '../../lib/store.ts';

export interface AppApi {
  graph: Graph;
  notes: Notes;
  setNote: (user: string, patch: NotePatch) => void;
  setNotes: (notes: Notes) => void;
  openWho: (user: string) => void;
  goBrowse: (group: string) => void;
  storageError: string | null;
}

export const AppCtx = createContext<AppApi | null>(null);

export function useApp(): AppApi {
  const v = useContext(AppCtx);
  if (!v) throw new Error('AppCtx missing');
  return v;
}

export const pct = (n: number, total: number) => (total ? `${Math.round((100 * n) / total)}%` : '0%');
