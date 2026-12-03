import { useDeferredValue, useMemo, useState } from 'react';
import { Check, Copy, Download } from 'lucide-react';
import { applyFilters, GROUPS, selectRows, toCsv, fmtCount, type Filters, type GroupKey, type Row, type SortKey } from '../../lib/insta.ts';
import { downloadFile } from '../../lib/store.ts';
import { reasonText, useApp, useT } from './context.ts';
import FilterBar from './FilterBar.tsx';
import UnfollowTip from './UnfollowTip.tsx';
import { Profile, Relation, Rich, ScoreBar, StatusPill } from './bits.tsx';

type View = 'browse' | 'cleanup';

const DEFAULTS: Record<View, Filters> = {
  browse: { sort: 'username', desc: false },
  // Candidates hides accounts you already marked, like `insta.py cleanup` did.
  cleanup: { sort: 'score', desc: true, status: 'todo' },
};

const GROUP_ORDER: (GroupKey | null)[] = ['non-followers', 'fans', 'mutuals', null, 'followers', 'following', null,
  'pending', 'requests', 'close-friends', 'hidden-story', 'unfollowed', 'blocked', 'restricted', 'everyone', 'marked'];
const ALWAYS: GroupKey[] = ['non-followers', 'fans', 'mutuals', 'followers', 'following'];

interface Col { key: string; label: string; sort?: SortKey; title?: string }

export default function RowsView({ view, group, setGroup }: { view: View; group: string; setGroup: (g: string) => void }) {
  const { graph, notes } = useApp();
  const { t } = useT();
  const [filters, setFilters] = useState<Filters>(DEFAULTS[view]);
  const [minScore, setMinScore] = useState(40);
  const [shown, setShown] = useState(300);
  const deferred = useDeferredValue(filters);
  const deferredScore = useDeferredValue(minScore);

  const base = useMemo(() => selectRows(graph, notes, group, deferredScore), [graph, notes, group, deferredScore]);
  const { rows, problems } = useMemo(() => applyFilters(base, deferred, graph.now), [base, deferred, graph.now]);

  const counts = useMemo(() => Object.fromEntries(Object.entries(GROUPS).map(([k, sel]) => [k, sel(graph, notes).size])), [graph, notes]);
  const hasEng = graph.engagement.size > 0;
  const dated = graph.kind === 'json';
  const anyCounts = Object.values(notes).some((n) => n.their_followers != null);
  const anyMarks = Object.values(notes).some((n) => n.status);
  const c = t.cols;

  const cols: Col[] = [
    { key: 'username', label: c.username, sort: 'username' },
    ...(anyCounts ? [{ key: 'their_followers', label: c.followers, sort: 'their_followers' as const, title: c.followersTitle }] : []),
    ...(view === 'cleanup' ? [{ key: 'score', label: c.score, sort: 'score' as const }] : []),
    { key: 'mutual', label: c.relation },
    ...(dated ? [{ key: 'i_followed', label: c.iFollowed, sort: 'i_followed' as const }] : []),
    ...(dated && view === 'browse' ? [{ key: 'they_followed', label: c.theyFollowed, sort: 'they_followed' as const }] : []),
    ...(hasEng ? [
      { key: 'engagement', label: c.interactions, sort: 'engagement' as const },
      { key: 'last_interaction', label: c.lastInteraction, sort: 'last_interaction' as const },
    ] : []),
    ...(view === 'browse' && graph.close_friends.size ? [{ key: 'close_friend', label: c.cf, title: c.cfTitle }] : []),
    ...(view === 'cleanup' ? [{ key: 'reason', label: c.why }] : []),
    ...(anyMarks ? [{ key: 'status', label: c.marked }] : []),
  ];

  const sortBy = (key: SortKey) => setFilters((f) => ({ ...f, sort: key, desc: f.sort === key ? !f.desc : key !== 'username' }));
  const label = view === 'cleanup' ? t.candidates.label : t.groups[group]?.[1];

  const table = (
    <div className="table-wrap">
      <div className="table-actions">
        <span className="count-line"><strong>{t.app.accounts(rows.length)}</strong> <span className="hint">· {label}</span></span>
        <div className="spacer" />
        <CopyButton text={rows.map((r) => r.username).join('\n')} />
        <button type="button" className="btn small" onClick={() => downloadFile(`instagram-${group}.csv`, toCsv(rows, (rs) => reasonText(t, rs)), 'text/csv')}>
          <Download size={14} aria-hidden="true" /> {t.app.csv}
        </button>
      </div>
      {problems.map((p) => <div key={p.value} className="empty err">{t.errors.badDate(p.value)}</div>)}
      {rows.length ? (
        <div className="scroller">
          <table className="rows">
            <thead>
              <tr>
                {cols.map((col) => (
                  <th key={col.key} title={col.title} className={col.sort ? 'sortable' : ''} onClick={col.sort ? () => sortBy(col.sort!) : undefined}
                    aria-sort={filters.sort === col.sort ? (filters.desc ? 'descending' : 'ascending') : undefined}>
                    {col.label}{col.sort && filters.sort === col.sort && <span className="arrow">{filters.desc ? ' ▼' : ' ▲'}</span>}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.slice(0, shown).map((r) => <tr key={r.username}>{cols.map((col) => <Cell key={col.key} k={col.key} label={col.label} r={r} />)}</tr>)}
            </tbody>
          </table>
          {rows.length > shown && (
            <div className="more-rows">
              <button type="button" className="btn" onClick={() => setShown((n) => n + 500)}>{t.app.showMore(rows.length - shown)}</button>
            </div>
          )}
        </div>
      ) : (
        <div className="empty">{t.app.nothingMatches}</div>
      )}
    </div>
  );

  const bar = (
    <FilterBar filters={filters} onChange={(f) => { setFilters(f); setShown(300); }} onReset={() => setFilters(DEFAULTS[view])} hasEng={hasEng} dated={dated} />
  );

  if (view === 'cleanup') {
    const r = t.candidates.rules;
    return (
      <>
        <div className="panel">
          <div className="panel-head">
            <h2>{t.candidates.title}</h2>
            <span className="hint"><Rich text={t.candidates.hint} /></span>
          </div>
          <label className="score-slider">
            {t.candidates.minScore} <output>{minScore}</output>
            <input type="range" min={0} max={100} step={5} value={minScore} onChange={(e) => setMinScore(+e.target.value)} />
          </label>
          <details className="table-view">
            <summary>{t.candidates.how}</summary>
            <table className="rules plain">
              <tbody>
                <tr><td>{r.noFollowBack}</td><td className="num">+40</td></tr>
                {hasEng && <tr><td>{r.never}</td><td className="num">+40</td></tr>}
                {hasEng && <tr><td>{r.barely}</td><td className="num">+20</td></tr>}
                {hasEng && <tr><td>{r.stale}</td><td className="num">+15</td></tr>}
                {dated && <tr><td>{r.old}</td><td className="num">+10</td></tr>}
                <tr><td>{r.pending}</td><td className="num">+10</td></tr>
                <tr><td>{r.hidden}</td><td className="num">+10</td></tr>
                <tr><td>{r.mutual}</td><td className="num">−10</td></tr>
                <tr><td>{r.cf}</td><td className="num">−60</td></tr>
              </tbody>
            </table>
          </details>
        </div>
        <UnfollowTip compact />
        {bar}
        {table}
      </>
    );
  }

  return (
    <div className="split">
      <aside className="groups" aria-label="Groups">
        {GROUP_ORDER.map((k, i) => {
          if (k === null) return <hr key={`hr${i}`} />;
          if (!counts[k] && !ALWAYS.includes(k)) return null;
          return (
            <button type="button" key={k} title={t.groups[k][1]} className={group === k ? 'active' : ''}
              onClick={() => { setGroup(k); setShown(300); }}>
              <span>{t.groups[k][0]}</span><span className="count">{counts[k].toLocaleString()}</span>
            </button>
          );
        })}
      </aside>
      <div className="results">
        {group === 'non-followers' && <UnfollowTip compact />}
        {bar}
        {table}
      </div>
    </div>
  );
}

function CopyButton({ text }: { text: string }) {
  const { t } = useT();
  const [done, setDone] = useState(false);
  return (
    <button type="button" className="btn small" onClick={async () => {
      try { await navigator.clipboard.writeText(text); setDone(true); setTimeout(() => setDone(false), 1200); } catch { /* clipboard blocked */ }
    }}>
      {done ? <Check size={14} aria-hidden="true" /> : <Copy size={14} aria-hidden="true" />} {done ? t.app.copied : t.app.copy}
    </button>
  );
}

function Cell({ k, r, label }: { k: string; r: Row; label: string }) {
  const { t } = useT();
  const p = { 'data-label': label };
  switch (k) {
    case 'username': return <td className="user" {...p}><Profile u={r.username} /></td>;
    case 'mutual': return <td {...p}><Relation r={r} /></td>;
    case 'i_followed': return <td className="date" {...p}>{r.i_followed_date}</td>;
    case 'they_followed': return <td className="date" {...p}>{r.they_followed_date}</td>;
    case 'engagement':
      return <td className="num" {...p} title={t.cols.engTitle(r.likes, r.comments, r.story_likes, r.dms)}>{r.engagement}</td>;
    case 'last_interaction': return <td className="date" {...p}>{r.last_interaction_date}</td>;
    case 'close_friend': return <td className="cf" {...p}>{r.close_friend ? '★' : ''}</td>;
    case 'score': return <td {...p}><ScoreBar score={r.score ?? 0} /></td>;
    case 'reason': return <td className="why" {...p}>{reasonText(t, r.reasons || [])}</td>;
    case 'their_followers':
      return <td className="num" {...p} title={r.their_followers === null ? t.cols.notRecorded : t.cols.recorded(r.their_followers.toLocaleString())}>{fmtCount(r.their_followers)}</td>;
    case 'status': return <td {...p}><StatusPill r={r} /></td>;
    default: return <td />;
  }
}
