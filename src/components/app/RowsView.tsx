import { useDeferredValue, useMemo, useState } from 'react';
import { applyFilters, GROUPS, selectRows, toCsv, fmtCount, type Filters, type Row, type SortKey } from '../../lib/insta.ts';
import { downloadFile } from '../../lib/store.ts';
import { useApp } from './context.ts';
import FilterBar from './FilterBar.tsx';
import { Profile, Relation, ScoreBar, StatusPill } from './bits.tsx';

type View = 'browse' | 'cleanup';

const DEFAULTS: Record<View, Filters> = {
  browse: { sort: 'username', desc: false },
  // Candidates hides accounts you already marked, like `insta.py cleanup` did.
  cleanup: { sort: 'score', desc: true, status: 'todo' },
};

const GROUP_ORDER: (string | null)[] = ['non-followers', 'fans', 'mutuals', null, 'followers', 'following', null,
  'pending', 'requests', 'close-friends', 'hidden-story', 'unfollowed', 'blocked', 'restricted', 'everyone', 'marked'];

interface Col { key: string; label: string; sort?: SortKey; title?: string }

export default function RowsView({ view, group, setGroup }: { view: View; group: string; setGroup: (g: string) => void }) {
  const { graph, notes } = useApp();
  const [filters, setFilters] = useState<Filters>(DEFAULTS[view]);
  const [minScore, setMinScore] = useState(40);
  const [shown, setShown] = useState(300);
  const deferred = useDeferredValue(filters);
  const deferredScore = useDeferredValue(minScore);

  const base = useMemo(() => selectRows(graph, notes, group, deferredScore), [graph, notes, group, deferredScore]);
  const { rows, problems } = useMemo(() => applyFilters(base, deferred, graph.now), [base, deferred, graph.now]);

  const counts = useMemo(() => Object.fromEntries(Object.entries(GROUPS).map(([k, g]) => [k, g.select(graph, notes).size])), [graph, notes]);
  const hasEng = graph.engagement.size > 0;
  const dated = graph.kind === 'json';
  const anyCounts = Object.values(notes).some((n) => n.their_followers != null);
  const anyMarks = Object.values(notes).some((n) => n.status);

  const cols: Col[] = [
    { key: 'username', label: 'Username', sort: 'username' },
    ...(anyCounts ? [{ key: 'their_followers', label: 'Followers', sort: 'their_followers' as const, title: 'Follower counts you recorded yourself' }] : []),
    ...(view === 'cleanup' ? [{ key: 'score', label: 'Score', sort: 'score' as const }] : []),
    { key: 'mutual', label: 'Relation' },
    ...(dated ? [{ key: 'i_followed', label: 'I followed', sort: 'i_followed' as const }] : []),
    ...(dated && view === 'browse' ? [{ key: 'they_followed', label: 'They followed', sort: 'they_followed' as const }] : []),
    ...(hasEng ? [
      { key: 'engagement', label: 'Interactions', sort: 'engagement' as const },
      { key: 'last_interaction', label: 'Last interaction', sort: 'last_interaction' as const },
    ] : []),
    ...(view === 'browse' && graph.close_friends.size ? [{ key: 'close_friend', label: 'CF', title: 'Close friend' }] : []),
    ...(view === 'cleanup' ? [{ key: 'reason', label: 'Why' }] : []),
    ...(anyMarks ? [{ key: 'status', label: 'Marked' }] : []),
  ];

  const sortBy = (key: SortKey) => setFilters((f) => ({
    ...f, sort: key, desc: f.sort === key ? !f.desc : key !== 'username',
  }));

  const table = (
    <div className="table-wrap">
      <div className="table-actions">
        <strong>{rows.length}</strong>
        <span>{rows.length === 1 ? 'account' : 'accounts'}</span>
        <span className="hint">· {view === 'cleanup' ? 'unfollow candidates' : GROUPS[group]?.title}</span>
        <div className="spacer" />
        <CopyButton text={rows.map((r) => r.username).join('\n')} />
        <button type="button" onClick={() => downloadFile(`instagram-${group}.csv`, toCsv(rows), 'text/csv')}>Download CSV</button>
      </div>
      {problems.map((p) => <div key={p} className="empty err">{p}</div>)}
      {rows.length ? (
        <div className="scroller">
          <table>
            <thead>
              <tr>
                {cols.map((c) => (
                  <th key={c.key} title={c.title} className={c.sort ? 'sortable' : ''} onClick={c.sort ? () => sortBy(c.sort!) : undefined}
                    aria-sort={filters.sort === c.sort ? (filters.desc ? 'descending' : 'ascending') : undefined}>
                    {c.label}{c.sort && filters.sort === c.sort && <span className="arrow">{filters.desc ? ' ▼' : ' ▲'}</span>}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.slice(0, shown).map((r) => <tr key={r.username}>{cols.map((c) => <Cell key={c.key} k={c.key} r={r} />)}</tr>)}
            </tbody>
          </table>
          {rows.length > shown && (
            <div className="more-rows">
              <button type="button" onClick={() => setShown((n) => n + 500)}>Show more ({rows.length - shown} left)</button>
            </div>
          )}
        </div>
      ) : (
        <div className="empty">Nothing matches these filters.</div>
      )}
    </div>
  );

  const bar = (
    <FilterBar
      filters={filters}
      onChange={(f) => { setFilters(f); setShown(300); }}
      onReset={() => setFilters(DEFAULTS[view])}
      hasEng={hasEng}
      dated={dated}
    />
  );

  if (view === 'cleanup') {
    return (
      <>
        <div className="panel">
          <div className="panel-head">
            <h2>Unfollow candidates</h2>
            <span className="hint">Everyone you follow, scored 0–100. Higher = safer to drop. The <em>Why</em> column shows which rules fired.</span>
          </div>
          <label className="score-slider">
            Minimum score <output>{minScore}</output>
            <input type="range" min={0} max={100} step={5} value={minScore} onChange={(e) => setMinScore(+e.target.value)} />
          </label>
          <details className="table-view">
            <summary>How the score works</summary>
            <table className="rules">
              <tbody>
                <tr><td>Doesn't follow you back</td><td className="num">+40</td></tr>
                {hasEng && <tr><td>You have never liked, commented on or messaged them</td><td className="num">+40</td></tr>}
                {hasEng && <tr><td>Fewer than 3 interactions</td><td className="num">+20</td></tr>}
                {hasEng && <tr><td>Last interaction over 180 days ago</td><td className="num">+15</td></tr>}
                {dated && <tr><td>You followed them over a year ago</td><td className="num">+10</td></tr>}
                <tr><td>Follow request they never accepted</td><td className="num">+10</td></tr>
                <tr><td>You hide your story from them</td><td className="num">+10</td></tr>
                <tr><td>They're a mutual</td><td className="num">−10</td></tr>
                <tr><td>They're on your close friends list</td><td className="num">−60</td></tr>
              </tbody>
            </table>
          </details>
        </div>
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
          if (!counts[k] && !['non-followers', 'fans', 'mutuals', 'followers', 'following'].includes(k)) return null;
          return (
            <button type="button" key={k} title={GROUPS[k].title} className={group === k ? 'active' : ''}
              onClick={() => { setGroup(k); setShown(300); }}>
              {GROUPS[k].label}<span className="count">{counts[k]}</span>
            </button>
          );
        })}
      </aside>
      <div className="results">
        {bar}
        {table}
      </div>
    </div>
  );
}

function CopyButton({ text }: { text: string }) {
  const [done, setDone] = useState(false);
  return (
    <button type="button" onClick={async () => {
      try { await navigator.clipboard.writeText(text); setDone(true); setTimeout(() => setDone(false), 1200); } catch { /* clipboard blocked */ }
    }}>{done ? 'Copied!' : 'Copy usernames'}</button>
  );
}

function Cell({ k, r }: { k: string; r: Row }) {
  switch (k) {
    case 'username': return <td className="user"><Profile u={r.username} /></td>;
    case 'mutual': return <td><Relation r={r} /></td>;
    case 'i_followed': return <td className="date">{r.i_followed_date}</td>;
    case 'they_followed': return <td className="date">{r.they_followed_date}</td>;
    case 'engagement':
      return <td className="num" title={`${r.likes} likes · ${r.comments} comments · ${r.story_likes} story likes · ${r.dms} DMs`}>{r.engagement}</td>;
    case 'last_interaction': return <td className="date">{r.last_interaction_date}</td>;
    case 'close_friend': return <td className="cf">{r.close_friend ? '★' : ''}</td>;
    case 'score': return <td><ScoreBar score={r.score ?? 0} /></td>;
    case 'reason': return <td className="why">{r.reason}</td>;
    case 'their_followers':
      return <td className="num" title={r.their_followers === null ? 'not recorded yet' : `${r.their_followers.toLocaleString()} followers, as you recorded it`}>{fmtCount(r.their_followers)}</td>;
    case 'status': return <td><StatusPill r={r} /></td>;
    default: return <td />;
  }
}
