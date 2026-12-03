/**
 * The analysis: parsing Instagram's "Export your information" files, building
 * the follow graph, filtering, and scoring unfollow candidates.
 *
 * Pure functions over data already in memory. This module has no access to
 * the network, storage or the page - it only reads the Source it is handed.
 */
import type { Source } from './source.ts';

export const DAY = 86400;

/* ── types ──────────────────────────────────────────────────────── */

export interface Rel { username: string; href: string; ts: number }

export interface Engagement { likes: number; comments: number; story_likes: number; dms: number; last: number }

export type RelMap = Map<string, Rel>;

export interface Graph {
  me: string | null;
  followers: RelMap;
  following: RelMap;
  pending_sent: RelMap;
  requests_received: RelMap;
  close_friends: RelMap;
  blocked: RelMap;
  restricted: RelMap;
  hidden_story: RelMap;
  recently_unfollowed: RelMap;
  engagement: Map<string, Engagement>;
  /** "json" = official export, "html" = follower lists saved from the website */
  kind: 'json' | 'html';
  /** Reference "now" in unix seconds, fixed when the graph was built */
  now: number;
}

export type Status = '' | 'unfollowed' | 'keep';

export interface Note {
  status?: Exclude<Status, ''>;
  status_at?: string;
  their_followers?: number;
  followers_at?: string;
  note?: string;
}
export type Notes = Record<string, Note>;

export interface Row {
  username: string;
  mutual: boolean;
  follows_you: boolean;
  you_follow: boolean;
  they_followed: number;
  i_followed: number;
  likes: number;
  comments: number;
  story_likes: number;
  dms: number;
  engagement: number;
  last_interaction: number;
  close_friend: boolean;
  their_followers: number | null;
  status: Status;
  status_at: string;
  note: string;
  unfollow_done: boolean;
  url: string;
  they_followed_date: string;
  i_followed_date: string;
  last_interaction_date: string;
  score?: number;
  reason?: string;
}

/* ── small helpers ──────────────────────────────────────────────── */

export const total = (e: Engagement) => e.likes + e.comments + e.story_likes + e.dms;
const emptyEng = (): Engagement => ({ likes: 0, comments: 0, story_likes: 0, dms: 0, last: 0 });

export function tsDate(ts: number): string {
  if (!ts) return '-';
  return new Date(ts * 1000).toISOString().slice(0, 10);
}

export function daysAgo(ts: number, now: number): number | null {
  return ts ? Math.floor((now - ts) / DAY) : null;
}

export const profileUrl = (u: string) => `https://www.instagram.com/${encodeURIComponent(u)}/`;

const latin1Utf8 = new TextDecoder('utf-8', { fatal: true });
/** Instagram double-encodes UTF-8 in its JSON exports; undo it when possible. */
export function fixText(s: string): string {
  if (!s) return s;
  const out = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    if (c > 255) return s;
    out[i] = c;
  }
  try { return latin1Utf8.decode(out); } catch { return s; }
}

/* ── export access ──────────────────────────────────────────────── */

const textDecoder = new TextDecoder('utf-8');
const basename = (p: string) => p.slice(p.lastIndexOf('/') + 1);

class Export {
  readonly src: Source;
  constructor(src: Source) { this.src = src; }

  find(basenameRe: string): string[] {
    const rx = new RegExp(`^(?:${basenameRe})$`, 'i');
    return this.src.members.filter((m) => rx.test(basename(m)));
  }

  findPath(pathRe: string): string[] {
    const rx = new RegExp(pathRe, 'i');
    return this.src.members.filter((m) => rx.test(m));
  }

  async text(member: string): Promise<string> {
    return textDecoder.decode(await this.src.read(member));
  }

  async load(member: string): Promise<unknown> {
    try { return JSON.parse(await this.text(member)); } catch { return null; }
  }

  async loadAll(basenameRe: string): Promise<unknown[]> {
    const out: unknown[] = [];
    for (const m of this.find(basenameRe)) {
      const obj = await this.load(m);
      if (obj !== null) out.push(obj);
    }
    return out;
  }
}

/* ── parsing ────────────────────────────────────────────────────── */

type AnyObj = Record<string, any>;

/** Export files are either a bare list or a dict wrapping exactly one list. */
function entryList(obj: unknown): unknown[] {
  if (Array.isArray(obj)) return obj;
  if (obj && typeof obj === 'object') {
    for (const v of Object.values(obj)) if (Array.isArray(v)) return v;
  }
  return [];
}

function usernameFromHref(href: string): string {
  const m = /instagram\.com\/(?:_u\/)?([^/?#]+)/.exec(href || '');
  return m ? decodeURIComponent(m[1]) : '';
}

const firstSld = (entry: AnyObj): AnyObj => {
  const sld = entry.string_list_data;
  return Array.isArray(sld) && sld[0] && typeof sld[0] === 'object' ? sld[0] : {};
};

export function parseRels(objs: unknown[]): RelMap {
  const out: RelMap = new Map();
  for (const obj of objs) {
    for (const entry of entryList(obj)) {
      if (!entry || typeof entry !== 'object') continue;
      const e = entry as AnyObj;
      const first = firstSld(e);
      const href: string = first.href || '';
      let name = String(first.value || e.title || usernameFromHref(href) || '').trim();
      if (!name) continue;
      name = fixText(name);
      const ts = Number(first.timestamp) || 0;
      const prev = out.get(name);
      if (!prev || ts > prev.ts) out.set(name, { username: name, href, ts });
    }
  }
  return out;
}

const HTML_PROFILE_HREF = /href="(?:https?:\/\/(?:www\.)?instagram\.com)?\/(?:_u\/)?([A-Za-z0-9._]{1,30})\/?"/g;
const NOT_PROFILES = new Set(['explore', 'reels', 'reel', 'p', 'stories', 'direct', 'accounts', 'about', 'legal']);

/** Usernames from saved HTML: the followers/following dialog copied out of
 *  instagram.com, or an HTML-format export. No timestamps, just who. */
async function parseHtmlRels(ex: Export, basenameRe: string): Promise<RelMap> {
  const out: RelMap = new Map();
  for (const m of ex.find(basenameRe)) {
    const html = await ex.text(m);
    for (const match of html.matchAll(HTML_PROFILE_HREF)) {
      const name = match[1];
      if (!NOT_PROFILES.has(name.toLowerCase()) && !out.has(name)) out.set(name, { username: name, href: '', ts: 0 });
    }
  }
  return out;
}

export type Progress = (msg: string) => void;

/** What *you* did towards other accounts: likes, comments, story likes, DMs. */
async function parseEngagement(ex: Export, known: Set<string>, progress: Progress): Promise<Map<string, Engagement>> {
  const eng = new Map<string, Engagement>();
  const lower = new Map([...known].map((u) => [u.toLowerCase(), u]));
  const resolve = (name: string) => (name ? lower.get(name.trim().toLowerCase()) : undefined);
  const bump = (user: string, kind: keyof Omit<Engagement, 'last'>, ts: number, n = 1) => {
    let e = eng.get(user);
    if (!e) eng.set(user, (e = emptyEng()));
    e[kind] += n;
    e.last = Math.max(e.last, ts || 0);
  };

  progress('Reading likes…');
  for (const [pattern, kind] of [
    ['liked_posts\\.json', 'likes'],
    ['liked_comments\\.json', 'likes'],
    ['story_likes\\.json', 'story_likes'],
  ] as const) {
    for (const obj of await ex.loadAll(pattern)) {
      for (const entry of entryList(obj)) {
        if (!entry || typeof entry !== 'object') continue;
        const e = entry as AnyObj;
        const first = firstSld(e);
        const user = resolve(fixText(e.title || '')) || resolve(usernameFromHref(first.href || ''));
        if (!user) continue;
        bump(user, kind, Number(first.timestamp) || 0);
      }
    }
  }

  progress('Reading comments…');
  for (const obj of await ex.loadAll('(post_comments(_\\d+)?|reels_comments)\\.json')) {
    for (const entry of entryList(obj)) {
      if (!entry || typeof entry !== 'object') continue;
      const smd: AnyObj = (entry as AnyObj).string_map_data || {};
      let owner = '';
      for (const key of ['Media Owner', 'Media owner', 'Owner']) {
        if (key in smd) { owner = smd[key]?.value || ''; break; }
      }
      const user = resolve(fixText(owner));
      if (!user) continue;
      bump(user, 'comments', Number(smd.Time?.timestamp) || 0);
    }
  }

  // DMs -> messages/inbox/<username>_<id>/message_N.json
  const threads = ex.findPath('messages/inbox/[^/]+/message_\\d+\\.json$');
  let i = 0;
  for (const member of threads) {
    if (++i % 25 === 0) progress(`Reading messages… ${i} / ${threads.length}`);
    const parts = member.split('/');
    const folder = parts[parts.length - 2];
    const user = resolve(folder.replace(/_\d+$/, ''));
    if (!user) continue;
    const obj = (await ex.load(member)) as AnyObj | null;
    if (!obj) continue;
    if ((obj.participants || []).length > 2) continue; // group thread, not a 1:1 signal
    const msgs: AnyObj[] = obj.messages || [];
    const last = msgs.reduce((mx, m) => Math.max(mx, Math.floor((Number(m.timestamp_ms) || 0) / 1000)), 0);
    bump(user, 'dms', last, msgs.length);
  }
  return eng;
}

async function parseUsername(ex: Export): Promise<string | null> {
  for (const obj of await ex.loadAll('personal_information\\.json')) {
    for (const entry of entryList(obj)) {
      const smd: AnyObj = (entry as AnyObj)?.string_map_data || {};
      for (const key of ['Username', 'username']) {
        if (key in smd) return fixText(smd[key]?.value || '') || null;
      }
    }
  }
  return null;
}

export class ExportError extends Error {}

export async function buildGraph(src: Source, progress: Progress = () => {}): Promise<Graph> {
  const ex = new Export(src);
  progress('Reading followers…');
  let followers = parseRels(await ex.loadAll('followers(_\\d+)?\\.json'));
  let following = parseRels(await ex.loadAll('following\\.json'));
  let kind: Graph['kind'] = 'json';
  if (!followers.size && !following.size) {
    followers = await parseHtmlRels(ex, 'followers(_\\d+)?\\.html?');
    following = await parseHtmlRels(ex, 'following\\.html?');
    kind = 'html';
  }
  if (!followers.size && !following.size) {
    throw new ExportError(
      src.members.length
        ? 'No followers/following files found in what you dropped. Make sure the export includes "Followers and following" and was made in JSON format.'
        : 'Nothing readable in what you dropped. Drop the .zip file Instagram gave you (or its unzipped folder).',
    );
  }
  const known = new Set([...followers.keys(), ...following.keys()]);
  const rels = async (re: string) => parseRels(await ex.loadAll(re));
  const graph: Graph = {
    me: await parseUsername(ex),
    followers,
    following,
    pending_sent: await rels('pending_follow_requests\\.json'),
    requests_received: await rels('follow_requests_you.?ve_received\\.json'),
    close_friends: await rels('close_friends\\.json'),
    blocked: await rels('blocked_(profiles|accounts)\\.json'),
    restricted: await rels('restricted_(profiles|accounts)\\.json'),
    hidden_story: await rels('hide_story_from\\.json'),
    recently_unfollowed: await rels('recently_unfollowed_(profiles|accounts)\\.json'),
    engagement: kind === 'json' ? await parseEngagement(ex, known, progress) : new Map(),
    kind,
    now: Math.floor(Date.now() / 1000),
  };
  return graph;
}

/* ── groups ─────────────────────────────────────────────────────── */

const keys = (m: RelMap) => new Set(m.keys());
export const mutuals = (g: Graph) => new Set([...g.followers.keys()].filter((u) => g.following.has(u)));
export const fans = (g: Graph) => new Set([...g.followers.keys()].filter((u) => !g.following.has(u)));
export const nonFollowers = (g: Graph) => new Set([...g.following.keys()].filter((u) => !g.followers.has(u)));

export const GROUPS: Record<string, { label: string; title: string; select: (g: Graph, notes: Notes) => Set<string> }> = {
  'non-followers': { label: "Don't follow back", title: "You follow them, they don't follow you back", select: nonFollowers },
  fans: { label: 'Fans', title: "They follow you, you don't follow back", select: fans },
  mutuals: { label: 'Mutuals', title: 'You follow each other', select: mutuals },
  followers: { label: 'Followers', title: 'Everyone who follows you', select: (g) => keys(g.followers) },
  following: { label: 'Following', title: 'Everyone you follow', select: (g) => keys(g.following) },
  pending: { label: 'Pending requests', title: 'Follow requests you sent, still unanswered', select: (g) => keys(g.pending_sent) },
  requests: { label: 'Requests to you', title: 'Follow requests you received', select: (g) => keys(g.requests_received) },
  'close-friends': { label: 'Close friends', title: 'Your close friends list', select: (g) => keys(g.close_friends) },
  'hidden-story': { label: 'Story hidden from', title: 'People you hide your story from', select: (g) => keys(g.hidden_story) },
  unfollowed: { label: 'Recently unfollowed', title: 'Accounts you recently unfollowed', select: (g) => keys(g.recently_unfollowed) },
  blocked: { label: 'Blocked', title: 'Accounts you blocked', select: (g) => keys(g.blocked) },
  restricted: { label: 'Restricted', title: 'Accounts you restricted', select: (g) => keys(g.restricted) },
  everyone: { label: 'Everyone', title: 'Every account in the export', select: (g) => new Set([...g.followers.keys(), ...g.following.keys()]) },
  marked: { label: 'Marked by me', title: 'Accounts you marked while cleaning', select: (_g, notes) => new Set(Object.keys(notes)) },
};

/* ── rows ───────────────────────────────────────────────────────── */

export function buildRow(g: Graph, notes: Notes, user: string): Row {
  const fol = g.followers.get(user);
  const fng = g.following.get(user);
  const e = g.engagement.get(user) || emptyEng();
  const extra = g.pending_sent.get(user) || g.recently_unfollowed.get(user) || g.blocked.get(user)
    || g.restricted.get(user) || g.requests_received.get(user);
  const n = notes[user] || {};
  const anyRel = fol || fng || extra;
  const they = fol ? fol.ts : 0;
  const mine = fng ? fng.ts : 0;
  return {
    username: user,
    mutual: !!(fol && fng),
    follows_you: !!fol,
    you_follow: !!fng,
    they_followed: they,
    i_followed: mine,
    likes: e.likes,
    comments: e.comments,
    story_likes: e.story_likes,
    dms: e.dms,
    engagement: total(e),
    last_interaction: e.last,
    close_friend: g.close_friends.has(user),
    their_followers: n.their_followers ?? null,
    status: n.status || '',
    status_at: n.status_at || '',
    note: n.note || '',
    // marked as unfollowed *and* the export agrees you no longer follow them
    unfollow_done: n.status === 'unfollowed' && !fng,
    url: anyRel?.href || profileUrl(user),
    they_followed_date: tsDate(they),
    i_followed_date: tsDate(mine),
    last_interaction_date: tsDate(e.last),
  };
}

export function flagsFor(g: Graph, user: string): string[] {
  return ([
    ['close friend', g.close_friends], ['blocked', g.blocked], ['restricted', g.restricted],
    ['story hidden', g.hidden_story], ['pending request', g.pending_sent], ['recently unfollowed', g.recently_unfollowed],
  ] as const).filter(([, m]) => m.has(user)).map(([n]) => n);
}

/** Score every account you follow: higher = safer to unfollow. */
export function cleanupRows(g: Graph, notes: Notes): Row[] {
  const rows: Row[] = [];
  for (const user of g.following.keys()) {
    const r = buildRow(g, notes, user);
    let score = 0;
    const why: string[] = [];
    if (!r.follows_you) { score += 40; why.push('no follow-back'); }
    if (g.kind === 'json') {
      if (r.engagement === 0) { score += 40; why.push('never interacted'); }
      else if (r.engagement < 3) { score += 20; why.push(`barely interacted (${r.engagement}x)`); }
    }
    const d = daysAgo(r.last_interaction, g.now);
    if (r.engagement && d !== null && d > 180) { score += 15; why.push(`last interaction ${d}d ago`); }
    const fd = daysAgo(r.i_followed, g.now);
    if (fd !== null && fd > 365) { score += 10; why.push(`followed ${Math.floor(fd / 365)}y ago`); }
    if (g.pending_sent.has(user)) { score += 10; why.push('request never accepted'); }
    if (g.hidden_story.has(user)) { score += 10; why.push('you hide your story from them'); }
    if (r.close_friend) { score -= 60; why.push('close friend'); }
    if (r.mutual) score -= 10;
    r.score = Math.max(0, Math.min(100, score));
    r.reason = why.join(', ') || '-';
    rows.push(r);
  }
  return rows;
}

export function selectRows(g: Graph, notes: Notes, group: string, minScore = 0): Row[] {
  if (group === 'cleanup') return cleanupRows(g, notes).filter((r) => (r.score ?? 0) >= minScore);
  const def = GROUPS[group];
  if (!def) return [];
  return [...def.select(g, notes)].map((u) => buildRow(g, notes, u));
}

/* ── filters ────────────────────────────────────────────────────── */

export type DateField = 'i_followed' | 'they_followed' | 'last_interaction';
export type SortKey = 'username' | DateField | 'engagement' | 'score' | 'their_followers';

export interface Filters {
  search?: string;
  since?: string;
  until?: string;
  date_field?: DateField;
  no_engagement?: boolean;
  engaged?: boolean;
  min_engagement?: number | null;
  max_engagement?: number | null;
  stale?: number | null;
  exclude_close_friends?: boolean;
  min_followers?: number | null;
  max_followers?: number | null;
  known_followers?: boolean;
  unknown_followers?: boolean;
  status?: 'any' | 'todo' | 'done' | 'unfollowed' | 'keep';
  sort?: SortKey;
  desc?: boolean;
}

/** Accepts 2026-01-31 or relative shorthands: 30d, 6w, 3m, 1y. Returns unix seconds or null. */
export function parseWhen(value: string, now: number): number | null {
  const v = value.trim();
  const rel = /^(\d+)\s*([dwmy])$/i.exec(v);
  if (rel) {
    const days = { d: 1, w: 7, m: 30, y: 365 }[rel[2].toLowerCase() as 'd'] * Number(rel[1]);
    return now - days * DAY;
  }
  const m = /^(\d{4})(?:[-/](\d{1,2})(?:[-/](\d{1,2}))?)?$/.exec(v);
  if (!m) return null;
  const t = Date.UTC(Number(m[1]), m[2] ? Number(m[2]) - 1 : 0, m[3] ? Number(m[3]) : 1);
  return Number.isFinite(t) ? Math.floor(t / 1000) : null;
}

export interface FilterResult { rows: Row[]; problems: string[] }

export function applyFilters(input: Row[], f: Filters, now: number): FilterResult {
  let rows = input;
  const problems: string[] = [];
  const field = f.date_field || 'i_followed';

  if (f.since || f.until) {
    const lo = f.since ? parseWhen(f.since, now) : 0;
    const hi = f.until ? parseWhen(f.until, now) : Infinity;
    if (lo === null) problems.push(`Can't read the date "${f.since}" (try 2026-01-31 or 3m).`);
    if (hi === null) problems.push(`Can't read the date "${f.until}" (try 2026-06-01 or 7d).`);
    if (lo !== null && hi !== null) rows = rows.filter((r) => r[field] && lo <= r[field] && r[field] <= hi);
  }
  if (f.search) {
    let test: (s: string) => boolean;
    try {
      const rx = new RegExp(f.search, 'i');
      test = (s) => rx.test(s);
    } catch {
      const needle = f.search.toLowerCase();
      test = (s) => s.toLowerCase().includes(needle);
    }
    rows = rows.filter((r) => test(r.username));
  }
  if (f.no_engagement) rows = rows.filter((r) => r.engagement === 0);
  if (f.engaged) rows = rows.filter((r) => r.engagement > 0);
  if (f.min_engagement != null) rows = rows.filter((r) => r.engagement >= f.min_engagement!);
  if (f.max_engagement != null) rows = rows.filter((r) => r.engagement <= f.max_engagement!);
  if (f.stale != null) {
    const cutoff = now - f.stale * DAY;
    rows = rows.filter((r) => r.last_interaction < cutoff);
  }
  if (f.exclude_close_friends) rows = rows.filter((r) => !r.close_friend);
  // Follower-count bounds only ever hide an account whose count you recorded;
  // one you have not annotated is never assumed to be big or small.
  if (f.min_followers != null) rows = rows.filter((r) => r.their_followers === null || r.their_followers >= f.min_followers!);
  if (f.max_followers != null) rows = rows.filter((r) => r.their_followers === null || r.their_followers <= f.max_followers!);
  if (f.known_followers) rows = rows.filter((r) => r.their_followers !== null);
  if (f.unknown_followers) rows = rows.filter((r) => r.their_followers === null);
  const st = f.status || 'any';
  if (st === 'todo') rows = rows.filter((r) => !r.status);
  else if (st === 'done') rows = rows.filter((r) => !!r.status);
  else if (st !== 'any') rows = rows.filter((r) => r.status === st);

  const key = f.sort || 'username';
  const dir = f.desc ? -1 : 1;
  rows = [...rows];
  if (key === 'username') {
    rows.sort((a, b) => dir * a.username.toLowerCase().localeCompare(b.username.toLowerCase()));
  } else {
    rows.sort((a, b) => {
      const d = ((a[key] as number) || 0) - ((b[key] as number) || 0);
      return dir * (d || (a.username < b.username ? -1 : a.username > b.username ? 1 : 0));
    });
  }
  return { rows, problems };
}

/* ── summaries ──────────────────────────────────────────────────── */

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export interface MonthBucket { month: string; label: string; year: string; gained: number; followed: number }

/** Followers gained and accounts followed, bucketed by month (UTC). */
export function monthlyTimeline(g: Graph, months = 24): MonthBucket[] {
  const keyOf = (ts: number) => new Date(ts * 1000).toISOString().slice(0, 7);
  const count = (m: RelMap) => {
    const out = new Map<string, number>();
    for (const r of m.values()) if (r.ts) out.set(keyOf(r.ts), (out.get(keyOf(r.ts)) || 0) + 1);
    return out;
  };
  const gained = count(g.followers);
  const followed = count(g.following);
  const now = new Date(g.now * 1000);
  const out: MonthBucket[] = [];
  for (let i = months - 1; i >= 0; i--) {
    const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - i, 1));
    const key = d.toISOString().slice(0, 7);
    out.push({ month: key, label: MONTHS[d.getUTCMonth()], year: String(d.getUTCFullYear()), gained: gained.get(key) || 0, followed: followed.get(key) || 0 });
  }
  return out;
}

export function graphSummary(g: Graph) {
  const recent = g.now - 30 * DAY;
  const engaged = new Set([...g.engagement].filter(([, e]) => total(e) > 0).map(([u]) => u));
  const mut = mutuals(g);
  const non = nonFollowers(g);
  const oldest = [...g.following.values()].filter((r) => r.ts).sort((a, b) => a.ts - b.ts).slice(0, 5);
  const top = [...g.engagement].sort((a, b) => total(b[1]) - total(a[1])).slice(0, 5);
  return {
    me: g.me,
    followers: g.followers.size,
    following: g.following.size,
    ratio: g.following.size ? g.followers.size / g.following.size : 0,
    mutuals: mut.size,
    fans: g.followers.size - mut.size,
    non_followers: non.size,
    followed_30d: [...g.following.values()].filter((r) => r.ts >= recent).length,
    gained_30d: [...g.followers.values()].filter((r) => r.ts >= recent).length,
    pending: g.pending_sent.size,
    has_engagement: g.engagement.size > 0,
    engaged_count: engaged.size,
    zero_interaction_all: [...g.following.keys()].filter((u) => !engaged.has(u)).length,
    dated: oldest.length > 0,
    oldest: oldest.map((r) => ({ username: r.username, date: tsDate(r.ts) })),
    top: top.map(([u, e]) => ({
      username: u, total: total(e),
      relation: mut.has(u) ? 'mutual' : g.following.has(u) ? 'you follow' : 'not following',
    })),
    timeline: monthlyTimeline(g),
  };
}

export function cleaningSummary(g: Graph, notes: Notes) {
  const statuses = Object.entries(notes).map(([u, n]) => [u, n.status || ''] as const);
  const unfollowed = statuses.filter(([, s]) => s === 'unfollowed').map(([u]) => u);
  return {
    following: g.following.size,
    marked: statuses.filter(([, s]) => s).length,
    unfollowed: unfollowed.length,
    unfollowed_done: unfollowed.filter((u) => !g.following.has(u)).length,
    unfollowed_pending: unfollowed.filter((u) => g.following.has(u)).length,
    keep: statuses.filter(([, s]) => s === 'keep').length,
    todo: [...g.following.keys()].filter((u) => !notes[u]?.status).length,
    with_counts: Object.values(notes).filter((n) => n.their_followers != null).length,
  };
}

/* ── follower counts (typed by the user; the export has none) ───── */

const COUNT_SUFFIX: Record<string, number> = { k: 1e3, mil: 1e3, m: 1e6, mill: 1e6, millones: 1e6, b: 1e9 };

/** '1.2M', '450 mil', '12,345', 1234 -> number. null when it is not a count. */
export function parseCount(value: unknown): number | null {
  if (value === null || value === undefined || typeof value === 'boolean') return null;
  if (typeof value === 'number') return Number.isFinite(value) ? Math.round(value) : null;
  const m = /^([\d.,][\d.,\s]*?)\s*([a-z]*)$/.exec(String(value).trim().toLowerCase());
  if (!m) return null;
  let num = m[1].replace(/\s/g, '');
  const suffix = m[2];
  if (suffix && !(suffix in COUNT_SUFFIX)) return null;
  const mult = COUNT_SUFFIX[suffix] || 1;
  if (mult > 1) { // a suffix means any separator left is a decimal point: 1,2 M
    num = num.replace(/,/g, '.');
    const at = num.lastIndexOf('.');
    if (at >= 0) num = num.slice(0, at).replace(/\./g, '') + '.' + num.slice(at + 1);
  } else { // no suffix means they are thousands separators: 12,345 / 12.345
    num = num.replace(/[.,]/g, '');
  }
  const n = parseFloat(num);
  return Number.isFinite(n) ? Math.round(n * mult) : null;
}

export function fmtCount(n: number | null | undefined): string {
  if (n === null || n === undefined) return '—';
  if (n >= 1e6) return `${(n / 1e6).toFixed(1).replace(/\.0$/, '')}M`;
  if (n >= 1e3) return `${(n / 1e3).toFixed(1).replace(/\.0$/, '')}k`;
  return String(n);
}

/** Read `username 1.2M` lines (comma, tab or space separated). */
export function parseFollowerDump(text: string): { pairs: [string, number][]; skipped: string[] } {
  const pairs: [string, number][] = [];
  const skipped: string[] = [];
  for (const raw of (text || '').split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    const m = /^@?([A-Za-z0-9._]+)\s*[,;\t]?\s*(.+)$/.exec(line);
    const count = m ? parseCount(m[2]) : null;
    if (m && count !== null) pairs.push([m[1], count]);
    else skipped.push(line);
  }
  return { pairs, skipped };
}

/** Map whatever was typed onto the username as the export spells it. */
export function resolveUser(g: Graph, notes: Notes, name: string): string {
  const want = (name || '').trim().replace(/^@/, '');
  const lw = want.toLowerCase();
  for (const pool of [g.followers.keys(), g.following.keys(), Object.keys(notes)]) {
    for (const u of pool) if (u.toLowerCase() === lw) return u;
  }
  return want;
}

/* ── snapshots & diff ───────────────────────────────────────────── */

export interface Snapshot {
  id: string;
  taken_at: string;
  me: string | null;
  followers: Record<string, number>;
  following: Record<string, number>;
}

export function snapshotId(d = new Date()): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}`;
}

export function makeSnapshot(g: Graph, id = snapshotId()): Snapshot {
  const flat = (m: RelMap) => Object.fromEntries([...m].map(([u, r]) => [u, r.ts]));
  return { id, taken_at: new Date().toISOString(), me: g.me, followers: flat(g.followers), following: flat(g.following) };
}

export interface DiffSection {
  key: 'followers' | 'following';
  before: number; after: number; delta: number;
  gained_label: string; lost_label: string;
  gained: string[]; lost: string[];
}

export function diffSnapshots(oldS: Pick<Snapshot, 'followers' | 'following'>, newS: Pick<Snapshot, 'followers' | 'following'>): DiffSection[] {
  return ([
    ['followers', 'New followers', 'Lost followers (unfollowed you)'],
    ['following', 'You started following', 'You stopped following'],
  ] as const).map(([key, gl, ll]) => {
    const b = new Set(Object.keys(oldS[key]));
    const a = new Set(Object.keys(newS[key]));
    const sort = (xs: string[]) => xs.sort((x, y) => x.toLowerCase().localeCompare(y.toLowerCase()));
    return {
      key, before: b.size, after: a.size, delta: a.size - b.size,
      gained_label: gl, lost_label: ll,
      gained: sort([...a].filter((u) => !b.has(u))),
      lost: sort([...b].filter((u) => !a.has(u))),
    };
  });
}

/* ── CSV ────────────────────────────────────────────────────────── */

export function toCsv(rows: Row[]): string {
  const cols: (keyof Row)[] = ['username', 'url', 'mutual', 'follows_you', 'you_follow', 'i_followed_date', 'they_followed_date',
    'engagement', 'likes', 'comments', 'story_likes', 'dms', 'last_interaction_date', 'close_friend',
    'their_followers', 'status', 'note', 'score', 'reason'];
  const used = cols.filter((c) => c !== 'score' && c !== 'reason' || rows.some((r) => r[c] !== undefined));
  const esc = (v: unknown) => {
    const s = v === null || v === undefined ? '' : String(v);
    // leading = + - @ would be treated as a formula by spreadsheet apps
    const safe = /^[=+\-@]/.test(s) ? `'${s}` : s;
    return /[",\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
  };
  return [used.join(','), ...rows.map((r) => used.map((c) => esc(r[c])).join(','))].join('\n');
}
