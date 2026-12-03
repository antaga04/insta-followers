/**
 * Made-up sample data so people can try the site before requesting their
 * export. Every account here is invented (they all start with "demo.").
 */
import { DAY, type Engagement, type Graph, type RelMap } from './insta.ts';

function rng(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const FIRST = ['alex', 'sam', 'noa', 'lucia', 'mateo', 'kai', 'ines', 'leo', 'mia', 'hugo', 'zoe', 'ivan', 'sara', 'nico', 'emma', 'teo', 'vera', 'max', 'lola', 'omar'];
const THINGS = ['bakes', 'travels', 'photo', 'runs', 'art', 'music', 'daily', 'films', 'plants', 'coffee', 'surf', 'books', 'studio', 'eats', 'design'];

export function demoGraph(): Graph {
  const r = rng(42);
  const now = Math.floor(Date.now() / 1000);
  const pick = <T,>(xs: T[]) => xs[Math.floor(r() * xs.length)];
  const names = new Set<string>();
  while (names.size < 640) {
    const sep = pick(['.', '_', '']);
    names.add(`demo.${pick(FIRST)}${sep}${pick(THINGS)}${r() < 0.5 ? Math.floor(r() * 99) : ''}`);
  }
  const all = [...names];
  const followers: RelMap = new Map();
  const following: RelMap = new Map();
  const ago = (maxDays: number) => now - Math.floor(r() ** 1.6 * maxDays * DAY);
  all.forEach((u, i) => {
    const kind = i % 10; // 0-4 mutual, 5-6 they follow, 7-9 you follow
    if (kind <= 6) followers.set(u, { username: u, href: '', ts: ago(1400) });
    if (kind <= 4 || kind >= 7) following.set(u, { username: u, href: '', ts: ago(1600) });
  });

  const engagement = new Map<string, Engagement>();
  for (const u of following.keys()) {
    if (r() < 0.45) continue;
    const likes = Math.floor(r() ** 2 * 80);
    const dms = r() < 0.2 ? Math.floor(r() * 300) : 0;
    const comments = Math.floor(r() ** 3 * 12);
    if (likes + dms + comments === 0) continue;
    engagement.set(u, { likes, comments, story_likes: Math.floor(r() * 6), dms, last: ago(900) });
  }

  const subset = (n: number, from: string[]) => {
    const m: RelMap = new Map();
    for (const u of from.slice(0, n)) m.set(u, { username: u, href: '', ts: ago(400) });
    return m;
  };
  const mutualList = [...following.keys()].filter((u) => followers.has(u));
  const oneWay = [...following.keys()].filter((u) => !followers.has(u));

  return {
    me: 'demo.you',
    followers,
    following,
    pending_sent: subset(6, all.filter((u) => !following.has(u) && !followers.has(u)).concat(oneWay.slice(-3))),
    requests_received: new Map(),
    close_friends: subset(12, mutualList),
    blocked: new Map(),
    restricted: new Map(),
    hidden_story: subset(4, oneWay.slice(10)),
    recently_unfollowed: new Map(),
    engagement,
    kind: 'json',
    now,
  };
}
