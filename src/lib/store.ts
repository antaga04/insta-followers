/**
 * The only things this site ever saves, and only in YOUR browser's
 * localStorage (never on a server):
 *
 *  - notes:     your cleaning marks ("unfollowed" / "keep"), follower counts
 *               you typed in yourself, and notes to self.
 *  - snapshots: lists of usernames + follow dates, saved when you press
 *               "Save snapshot", so a later export can be compared to it.
 *
 *  - prefs:     your theme (system/light/dark) and language choice.
 *
 * Your export itself is never stored - close the tab and it is gone.
 * "Forget everything" on the page wipes all of the keys below.
 */
import { parseCount, type Notes, type Note, type Snapshot } from './insta.ts';

const NOTES_KEY = 'insta-followers:notes:v1';
const SNAPS_KEY = 'insta-followers:snapshots:v1';
/** Display preferences (theme, language) - also only in your browser. */
export const THEME_KEY = 'insta-followers:theme';
export const LANG_KEY = 'insta-followers:lang';

function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

export type StorageError = 'quota' | 'blocked';

function writeJson(key: string, value: unknown): StorageError | null {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    return null;
  } catch (e) {
    return e instanceof DOMException && e.name === 'QuotaExceededError' ? 'quota' : 'blocked';
  }
}

/* ── notes ──────────────────────────────────────────────────────── */

export function cleanNotes(data: unknown): Notes {
  // accepts {accounts: {...}} (the .insta-notes.json format of the CLI version) or a bare map
  const accounts = data && typeof data === 'object' && 'accounts' in data ? (data as { accounts: unknown }).accounts : data;
  if (!accounts || typeof accounts !== 'object') return {};
  const out: Notes = {};
  for (const [user, n] of Object.entries(accounts as Record<string, unknown>)) {
    if (!n || typeof n !== 'object') continue;
    const src = n as Record<string, unknown>;
    const note: Note = {};
    if (src.status === 'unfollowed' || src.status === 'keep') {
      note.status = src.status;
      if (typeof src.status_at === 'string') note.status_at = src.status_at;
    }
    const count = parseCount(src.their_followers);
    if (count !== null) {
      note.their_followers = count;
      if (typeof src.followers_at === 'string') note.followers_at = src.followers_at;
    }
    if (typeof src.note === 'string' && src.note.trim()) note.note = src.note.trim().slice(0, 500);
    if (Object.keys(note).length) out[user] = note;
  }
  return out;
}

export const loadNotes = (): Notes => cleanNotes(readJson(NOTES_KEY, {}));
export const saveNotes = (notes: Notes) => writeJson(NOTES_KEY, { version: 1, updated_at: new Date().toISOString(), accounts: notes });

export interface NotePatch { status?: string; their_followers?: string | number | null; note?: string }

/** Set or clear fields for one account. Only the keys present in `patch` are touched. */
export function patchNote(notes: Notes, user: string, patch: NotePatch): Notes {
  const entry: Note = { ...(notes[user] || {}) };
  const now = new Date().toISOString();
  if ('status' in patch) {
    const s = (patch.status || '').trim().toLowerCase();
    if (s === 'unfollowed' || s === 'keep') { entry.status = s; entry.status_at = now.slice(0, 19) + 'Z'; }
    else { delete entry.status; delete entry.status_at; }
  }
  if ('their_followers' in patch) {
    const c = parseCount(patch.their_followers);
    if (c === null) { delete entry.their_followers; delete entry.followers_at; }
    else { entry.their_followers = c; entry.followers_at = now.slice(0, 10); }
  }
  if ('note' in patch) {
    const t = String(patch.note || '').trim();
    if (t) entry.note = t.slice(0, 500); else delete entry.note;
  }
  const next = { ...notes };
  if (Object.keys(entry).length) next[user] = entry; else delete next[user];
  return next;
}

/* ── snapshots ──────────────────────────────────────────────────── */

export function cleanSnapshot(data: unknown, fallbackId: string): Snapshot | null {
  if (!data || typeof data !== 'object') return null;
  const d = data as Record<string, unknown>;
  const flat = (v: unknown) => {
    const out: Record<string, number> = {};
    if (v && typeof v === 'object') for (const [u, ts] of Object.entries(v)) out[u] = Number(ts) || 0;
    return out;
  };
  if (!d.followers && !d.following) return null;
  return {
    id: typeof d.id === 'string' ? d.id : fallbackId,
    taken_at: typeof d.taken_at === 'string' ? d.taken_at : new Date().toISOString(),
    me: typeof d.me === 'string' ? d.me : null,
    followers: flat(d.followers),
    following: flat(d.following),
  };
}

export const loadSnapshots = (): Snapshot[] =>
  readJson<unknown[]>(SNAPS_KEY, []).map((s, i) => cleanSnapshot(s, `snapshot-${i}`)).filter((s): s is Snapshot => !!s)
    .sort((a, b) => b.taken_at.localeCompare(a.taken_at));

export const saveSnapshots = (snaps: Snapshot[]) => writeJson(SNAPS_KEY, snaps);

/* ── wipe ───────────────────────────────────────────────────────── */

export function forgetEverything() {
  try {
    for (const k of [NOTES_KEY, SNAPS_KEY, THEME_KEY, LANG_KEY]) localStorage.removeItem(k);
  } catch { /* storage blocked - nothing was saved anyway */ }
}

/* ── files the user saves / opens themselves ────────────────────── */

export function downloadFile(name: string, text: string, type = 'application/json') {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function readJsonFile(file: File): Promise<unknown> {
  return JSON.parse(await file.text());
}
