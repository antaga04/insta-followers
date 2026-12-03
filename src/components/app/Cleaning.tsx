import { useDeferredValue, useMemo, useRef, useState } from 'react';
import {
  applyFilters, cleaningSummary, fmtCount, GROUPS, parseCount, parseFollowerDump, resolveUser, selectRows,
  type Filters, type Notes, type Row,
} from '../../lib/insta.ts';
import { cleanNotes, downloadFile, readJsonFile } from '../../lib/store.ts';
import { useApp } from './context.ts';
import { Profile, ScoreBar, StatusPill } from './bits.tsx';

const CLEAN_GROUPS: [string, string][] = [
  ['cleanup', 'unfollow candidates'],
  ['non-followers', "people who don't follow me back"],
  ['following', 'everyone I follow'],
  ['fans', 'fans I could follow back'],
  ['marked', 'accounts I already marked'],
];

type StatusFilter = NonNullable<Filters['status']>;

export default function Cleaning() {
  const { graph, notes, setNote, setNotes } = useApp();
  const [group, setGroup] = useState('cleanup');
  const [status, setStatus] = useState<StatusFilter>('todo');
  const [maxText, setMaxText] = useState('');
  const [search, setSearch] = useState('');
  const [minScore, setMinScore] = useState(40);
  const [shown, setShown] = useState(200);
  // Rows you just marked stay on screen (so you can undo) until you change the list.
  const [sticky, setSticky] = useState<Set<string>>(new Set());
  const resetSticky = () => { setSticky(new Set()); setShown(200); };

  const summary = useMemo(() => cleaningSummary(graph, notes), [graph, notes]);
  const dSearch = useDeferredValue(search);
  const maxFollowers = parseCount(maxText);

  const rows = useMemo(() => {
    const base = selectRows(graph, notes, group, minScore);
    const sort: Filters = group === 'cleanup' ? { sort: 'score', desc: true } : { sort: 'i_followed', desc: true };
    const all = applyFilters(base, { ...sort, search: dSearch }, graph.now).rows;
    const keep = new Set(applyFilters(all, { status, max_followers: maxFollowers, sort: sort.sort, desc: true }, graph.now).rows.map((r) => r.username));
    return all.filter((r) => keep.has(r.username) || sticky.has(r.username));
  }, [graph, notes, group, minScore, dSearch, status, maxFollowers, sticky]);

  const mark = (u: string, patch: Parameters<typeof setNote>[1]) => {
    setSticky((s) => new Set(s).add(u));
    setNote(u, patch);
  };

  const handled = summary.following - summary.todo;
  const counts = useMemo(() => Object.fromEntries(Object.entries(GROUPS).map(([k, g]) => [k, g.select(graph, notes).size])), [graph, notes]);

  return (
    <>
      <div className="panel">
        <div className="panel-head">
          <h2>Cleaning pass</h2>
          <span className="hint">
            Open a profile, unfollow it on Instagram, then mark it here. Marks are saved in <b>this browser only</b> (local storage)
            and are still here next time you load a newer export.
          </span>
        </div>
        <div className="progress"><i style={{ width: `${summary.following ? (100 * handled) / summary.following : 0}%` }} /></div>
        <div className="clean-stats">
          <Stat v={handled} label={`of ${summary.following} reviewed`} />
          <Stat v={summary.todo} label="still to go" />
          <Stat v={summary.unfollowed} label="marked unfollowed"
            title={`${summary.unfollowed_done} confirmed by this export, ${summary.unfollowed_pending} waiting on your next one`} />
          <Stat v={summary.keep} label="marked keep" />
          <Stat v={summary.with_counts} label="follower counts recorded" />
        </div>
        <NotesBackup notes={notes} setNotes={setNotes} />
      </div>

      <div className="panel">
        <div className="snap-controls">
          <label>Work through
            <select value={group} onChange={(e) => { setGroup(e.target.value); resetSticky(); }}>
              {CLEAN_GROUPS.map(([k, label]) => <option key={k} value={k}>{k === 'cleanup' ? label : `${label} (${counts[k] ?? 0})`}</option>)}
            </select>
          </label>
          <label>Show
            <select value={status} onChange={(e) => { setStatus(e.target.value as StatusFilter); resetSticky(); }}>
              <option value="todo">still to review</option>
              <option value="done">already marked</option>
              <option value="unfollowed">marked unfollowed</option>
              <option value="keep">marked keep</option>
              <option value="any">everything</option>
            </select>
          </label>
          <label title="Accounts whose follower count you recorded as larger than this are hidden. Accounts you have not sized yet always stay.">
            Hide bigger than <input type="text" placeholder="e.g. 50k" size={7} value={maxText} onChange={(e) => { setMaxText(e.target.value); resetSticky(); }} />
          </label>
          <label>Search <input type="search" placeholder="username" size={12} value={search} onChange={(e) => setSearch(e.target.value)} /></label>
          {group === 'cleanup' && (
            <label>Min score <output>{minScore}</output>
              <input type="range" min={0} max={100} step={5} value={minScore} onChange={(e) => { setMinScore(+e.target.value); resetSticky(); }} />
            </label>
          )}
        </div>
        <BulkCounts />
      </div>

      <div className="table-wrap">
        <div className="table-actions">
          <strong>{rows.length}</strong><span>{rows.length === 1 ? 'account' : 'accounts'}</span>
          <div className="spacer" />
          <span className="hint">marks save as you click</span>
        </div>
        {rows.length ? (
          <div className="clean-rows">
            {rows.slice(0, shown).map((r) => <CleanCard key={r.username} r={r} mark={mark} />)}
            {rows.length > shown && (
              <div className="more-rows"><button type="button" onClick={() => setShown((n) => n + 200)}>Show more ({rows.length - shown} left)</button></div>
            )}
          </div>
        ) : (
          <div className="empty">Nothing left in this list. Try another one above.</div>
        )}
      </div>
    </>
  );
}

function Stat({ v, label, title }: { v: number; label: string; title?: string }) {
  return <div className="clean-stat" title={title}><b>{v}</b><span>{label}</span></div>;
}

function CleanCard({ r, mark }: { r: Row; mark: (u: string, patch: { status?: string; their_followers?: string; note?: string }) => void }) {
  const facts = [
    r.mutual ? 'mutual' : r.follows_you ? 'follows you, you don’t follow back' : 'doesn’t follow you back',
    r.you_follow && r.i_followed ? `you followed them ${r.i_followed_date}` : null,
    r.engagement || r.last_interaction ? `${r.engagement} interaction${r.engagement === 1 ? '' : 's'}` : null,
    r.last_interaction ? `last ${r.last_interaction_date}` : null,
    r.close_friend ? 'close friend' : null,
  ].filter(Boolean);

  const commit = (field: 'their_followers' | 'note', value: string, current: string) => {
    if (value.trim() !== current) mark(r.username, { [field]: value });
  };

  return (
    <div className={`clean-row${r.status ? ` marked ${r.status}` : ''}`}>
      <div className="clean-main">
        <div className="clean-name">
          <Profile u={r.username} />
          {r.score !== undefined && <ScoreBar score={r.score} />}
          <StatusPill r={r} />
        </div>
        <div className="clean-facts">{facts.join(' · ')}</div>
        {r.reason && r.reason !== '-' && <div className="why">{r.reason}</div>}
      </div>
      <div className="clean-fields">
        <input
          key={`c${r.their_followers}`} className="count-input" type="text" placeholder="followers" aria-label={`Follower count for @${r.username}`}
          defaultValue={r.their_followers === null ? '' : fmtCount(r.their_followers)}
          onBlur={(e) => commit('their_followers', e.target.value, r.their_followers === null ? '' : fmtCount(r.their_followers))}
          onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); }}
        />
        <input
          key={`n${r.note}`} className="note-input" type="text" placeholder="note to self" aria-label={`Note for @${r.username}`}
          defaultValue={r.note}
          onBlur={(e) => commit('note', e.target.value, r.note)}
          onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); }}
        />
      </div>
      <div className="clean-actions">
        {(['unfollowed', 'keep'] as const).map((s) => (
          <button key={s} type="button" className={`mark${r.status === s ? ' on' : ''}`} aria-pressed={r.status === s}
            title={r.status === s ? 'click again to clear this mark' : ''}
            onClick={() => mark(r.username, { status: r.status === s ? '' : s })}>
            {s === 'unfollowed' ? 'Unfollowed' : 'Keep'}
          </button>
        ))}
      </div>
    </div>
  );
}

function BulkCounts() {
  const { graph, notes, setNotes } = useApp();
  const [text, setText] = useState('');
  const [out, setOut] = useState('');
  const run = () => {
    const { pairs, skipped } = parseFollowerDump(text);
    if (!pairs.length && !skipped.length) { setOut('Nothing to read.'); return; }
    const today = new Date().toISOString().slice(0, 10);
    const next: Notes = { ...notes };
    for (const [name, count] of pairs) {
      const u = resolveUser(graph, notes, name);
      next[u] = { ...(next[u] || {}), their_followers: count, followers_at: today };
    }
    setNotes(next);
    setOut(`Recorded ${pairs.length}${skipped.length ? `, skipped ${skipped.length} unreadable line(s): ${skipped.slice(0, 3).join(' | ')}` : ''}.`);
    if (pairs.length) setText('');
  };
  return (
    <details className="table-view">
      <summary>Paste follower counts in bulk</summary>
      <p className="hint">
        The export doesn't include anyone else's follower count, and this site won't go and look them up — so they're yours to type in.
        Use them to hide celebrities and brands from your lists. One account per line: <code>username 1.2M</code>, <code>@user, 450 mil</code> or <code>user,12345</code>.
      </p>
      <textarea rows={5} placeholder={'cristiano 650M\nnatgeo, 280M'} value={text} onChange={(e) => setText(e.target.value)} />
      <div className="snap-controls">
        <button type="button" className="primary" onClick={run}>Record these counts</button>
        <span className="hint">{out}</span>
      </div>
    </details>
  );
}

function NotesBackup({ notes, setNotes }: { notes: Notes; setNotes: (n: Notes) => void }) {
  const input = useRef<HTMLInputElement>(null);
  const [msg, setMsg] = useState('');
  const n = Object.keys(notes).length;
  return (
    <div className="backup-row">
      <span className="hint">Moving to another browser or device? Take your marks with you:</span>
      <button type="button" disabled={!n} onClick={() =>
        downloadFile('insta-notes.json', JSON.stringify({ version: 1, updated_at: new Date().toISOString(), accounts: notes }, null, 2))}>
        Download my marks ({n})
      </button>
      <button type="button" onClick={() => input.current?.click()}>Load marks file</button>
      <input ref={input} type="file" accept=".json,application/json" hidden onChange={async (e) => {
        const file = e.target.files?.[0];
        e.target.value = '';
        if (!file) return;
        try {
          const incoming = cleanNotes(await readJsonFile(file));
          setNotes({ ...notes, ...incoming });
          setMsg(`Loaded ${Object.keys(incoming).length} account(s).`);
        } catch {
          setMsg('That file is not a marks file.');
        }
      }} />
      {msg && <span className="hint">{msg}</span>}
    </div>
  );
}
