import { useDeferredValue, useMemo, useRef, useState } from 'react';
import { Check, Download, Star, Upload } from 'lucide-react';
import {
  applyFilters, cleaningSummary, fmtCount, GROUPS, parseCount, parseFollowerDump, resolveUser, selectRows,
  type Filters, type GroupKey, type Notes, type Row,
} from '../../lib/insta.ts';
import { cleanNotes, downloadFile, readJsonFile, type NotePatch } from '../../lib/store.ts';
import { reasonText, useApp, useT } from './context.ts';
import { OpenProfile, Profile, Rich, ScoreBar, StatusPill } from './bits.tsx';
import UnfollowTip from './UnfollowTip.tsx';

const CLEAN_GROUPS = ['non-followers', 'cleanup', 'following', 'fans', 'marked'];
type StatusFilter = NonNullable<Filters['status']>;

export default function Cleaning() {
  const { graph, notes, setNote, setNotes, cleanGroup: group, setCleanGroup } = useApp();
  const { t } = useT();
  const c = t.clean;
  const [status, setStatus] = useState<StatusFilter>('todo');
  const [maxText, setMaxText] = useState('');
  const [search, setSearch] = useState('');
  const [minScore, setMinScore] = useState(40);
  const [shown, setShown] = useState(100);
  // Rows you just touched stay on screen (so you can undo) until you change the list.
  const [sticky, setSticky] = useState<Set<string>>(new Set());
  const [opened, setOpened] = useState<Set<string>>(new Set());
  const resetSticky = () => { setSticky(new Set()); setShown(100); };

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

  const mark = (u: string, patch: NotePatch) => {
    setSticky((s) => new Set(s).add(u));
    setNote(u, patch);
  };
  const markOpened = (u: string) => {
    setOpened((s) => new Set(s).add(u));
    setSticky((s) => new Set(s).add(u));
  };

  const handled = summary.following - summary.todo;
  const progress = summary.following ? (100 * handled) / summary.following : 0;
  const counts = useMemo(() => Object.fromEntries(Object.entries(GROUPS).map(([k, sel]) => [k, sel(graph, notes).size])), [graph, notes]);

  return (
    <>
      <div className="clean-top">
        <div className="panel clean-progress">
          <div className="panel-head">
            <h2>{c.title}</h2>
          </div>
          <p className="hint"><Rich text={c.hint} /></p>
          <div className="progress" role="progressbar" aria-valuenow={Math.round(progress)} aria-valuemin={0} aria-valuemax={100}>
            <i style={{ width: `${progress}%` }} />
          </div>
          <div className="clean-stats">
            <Stat v={handled} label={c.reviewed(summary.following)} />
            <Stat v={summary.todo} label={c.toGo} />
            <Stat v={summary.unfollowed} label={c.markedUnfollowed} title={c.markedUnfollowedTitle(summary.unfollowed_done, summary.unfollowed_pending)} />
            <Stat v={summary.keep} label={c.markedKeep} />
          </div>
          <NotesBackup notes={notes} setNotes={setNotes} />
        </div>
        <UnfollowTip />
      </div>

      <div className="panel controls">
        <div className="snap-controls">
          <label>{c.workThrough}
            <select value={group} onChange={(e) => { setCleanGroup(e.target.value); resetSticky(); }}>
              {CLEAN_GROUPS.map((k) => (
                <option key={k} value={k}>{k === 'cleanup' ? c.groups[k] : `${c.groups[k]} (${(counts[k as GroupKey] ?? 0).toLocaleString()})`}</option>
              ))}
            </select>
          </label>
          <label>{c.show}
            <select value={status} onChange={(e) => { setStatus(e.target.value as StatusFilter); resetSticky(); }}>
              {(['todo', 'done', 'unfollowed', 'keep', 'any'] as const).map((s) => <option key={s} value={s}>{c.statuses[s]}</option>)}
            </select>
          </label>
          <label title={t.filters.maxFollowersTitle}>
            {c.hideBigger} <input type="text" placeholder={t.filters.maxFollowersPh} size={7} value={maxText} onChange={(e) => { setMaxText(e.target.value); resetSticky(); }} />
          </label>
          <label>{c.search} <input type="search" placeholder="@" size={12} value={search} onChange={(e) => setSearch(e.target.value)} /></label>
          {group === 'cleanup' && (
            <label>{c.minScore} <output>{minScore}</output>
              <input type="range" min={0} max={100} step={5} value={minScore} onChange={(e) => { setMinScore(+e.target.value); resetSticky(); }} />
            </label>
          )}
        </div>
        <BulkCounts />
      </div>

      <div className="table-wrap">
        <div className="table-actions">
          <span className="count-line"><strong>{t.app.accounts(rows.length)}</strong></span>
          <div className="spacer" />
          <span className="hint">{c.saveNote}</span>
        </div>
        {rows.length ? (
          <div className="clean-rows">
            {rows.slice(0, shown).map((r) => (
              <CleanCard key={r.username} r={r} mark={mark} opened={opened.has(r.username)} onOpen={() => markOpened(r.username)} />
            ))}
            {rows.length > shown && (
              <div className="more-rows"><button type="button" className="btn" onClick={() => setShown((n) => n + 100)}>{t.app.showMore(rows.length - shown)}</button></div>
            )}
          </div>
        ) : (
          <div className="empty"><Check size={28} aria-hidden="true" /><br />{c.empty}</div>
        )}
      </div>
    </>
  );
}

function Stat({ v, label, title }: { v: number; label: string; title?: string }) {
  return <div className="clean-stat" title={title}><b>{v.toLocaleString()}</b><span>{label}</span></div>;
}

function CleanCard({ r, mark, opened, onOpen }: { r: Row; mark: (u: string, p: NotePatch) => void; opened: boolean; onOpen: () => void }) {
  const { t } = useT();
  const c = t.clean;
  const facts = [
    r.mutual ? c.factMutual : r.follows_you ? c.factFan : c.factOneWay,
    r.you_follow && r.i_followed ? c.factFollowed(r.i_followed_date) : null,
    r.engagement || r.last_interaction ? c.factInteractions(r.engagement) : null,
    r.last_interaction ? c.factLast(r.last_interaction_date) : null,
  ].filter(Boolean);

  const commit = (field: 'their_followers' | 'note', value: string, current: string) => {
    if (value.trim() !== current) mark(r.username, { [field]: value });
  };
  const nudge = opened && !r.status;

  return (
    <div className={`clean-row${r.status ? ` marked ${r.status}` : ''}${nudge ? ' nudge' : ''}`}>
      <div className="clean-main">
        <div className="clean-name">
          <Profile u={r.username} onOpen={onOpen} />
          {r.close_friend && <span className="pill cf-pill"><Star size={11} aria-hidden="true" /> {c.factCf}</span>}
          {r.score !== undefined && <ScoreBar score={r.score} />}
          <StatusPill r={r} />
        </div>
        <div className="clean-facts">{facts.join(' · ')}</div>
        {r.reasons && r.reasons.length > 0 && <div className="why">{reasonText(t, r.reasons)}</div>}
      </div>
      <div className="clean-fields">
        <input
          key={`c${r.their_followers}`} className="count-input" type="text" placeholder={c.countPh} aria-label={c.countFor(r.username)}
          defaultValue={r.their_followers === null ? '' : fmtCount(r.their_followers)}
          onBlur={(e) => commit('their_followers', e.target.value, r.their_followers === null ? '' : fmtCount(r.their_followers))}
          onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); }}
        />
        <input
          key={`n${r.note}`} className="note-input" type="text" placeholder={c.notePh} aria-label={c.noteFor(r.username)}
          defaultValue={r.note}
          onBlur={(e) => commit('note', e.target.value, r.note)}
          onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); }}
        />
      </div>
      <div className="clean-actions">
        <OpenProfile u={r.username} onOpen={onOpen} />
        {(['unfollowed', 'keep'] as const).map((s) => (
          <button key={s} type="button" className={`btn mark mark-${s}${r.status === s ? ' on' : ''}`} aria-pressed={r.status === s}
            title={r.status === s ? c.clearMark : ''}
            onClick={() => mark(r.username, { status: r.status === s ? '' : s })}>
            {r.status === s && <Check size={14} aria-hidden="true" />} {s === 'unfollowed' ? c.unfollowedBtn : c.keepBtn}
          </button>
        ))}
      </div>
    </div>
  );
}

function BulkCounts() {
  const { graph, notes, setNotes } = useApp();
  const { t } = useT();
  const c = t.clean;
  const [text, setText] = useState('');
  const [out, setOut] = useState('');
  const run = () => {
    const { pairs, skipped } = parseFollowerDump(text);
    if (!pairs.length && !skipped.length) { setOut(c.bulkNothing); return; }
    const today = new Date().toISOString().slice(0, 10);
    const next: Notes = { ...notes };
    for (const [name, count] of pairs) {
      const u = resolveUser(graph, notes, name);
      next[u] = { ...(next[u] || {}), their_followers: count, followers_at: today };
    }
    setNotes(next);
    setOut(c.bulkDone(pairs.length, skipped.length, skipped.slice(0, 3).join(' | ')));
    if (pairs.length) setText('');
  };
  return (
    <details className="table-view">
      <summary>{c.bulkTitle}</summary>
      <p className="hint"><Rich text={c.bulkHint} /></p>
      <textarea rows={5} placeholder={'cristiano 650M\nnatgeo, 280M'} value={text} onChange={(e) => setText(e.target.value)} />
      <div className="snap-controls">
        <button type="button" className="btn primary" onClick={run}>{c.bulkRun}</button>
        <span className="hint">{out}</span>
      </div>
    </details>
  );
}

function NotesBackup({ notes, setNotes }: { notes: Notes; setNotes: (n: Notes) => void }) {
  const { t } = useT();
  const c = t.clean;
  const input = useRef<HTMLInputElement>(null);
  const [msg, setMsg] = useState('');
  const n = Object.keys(notes).length;
  return (
    <div className="backup-row">
      <span className="hint">{c.backupLead}</span>
      <div className="backup-buttons">
        <button type="button" className="btn small" disabled={!n} onClick={() =>
          downloadFile('insta-notes.json', JSON.stringify({ version: 1, updated_at: new Date().toISOString(), accounts: notes }, null, 2))}>
          <Download size={14} aria-hidden="true" /> {c.download(n)}
        </button>
        <button type="button" className="btn small" onClick={() => input.current?.click()}>
          <Upload size={14} aria-hidden="true" /> {c.load}
        </button>
      </div>
      <input ref={input} type="file" accept=".json,application/json" hidden onChange={async (e) => {
        const file = e.target.files?.[0];
        e.target.value = '';
        if (!file) return;
        try {
          const incoming = cleanNotes(await readJsonFile(file));
          setNotes({ ...notes, ...incoming });
          setMsg(c.loaded(Object.keys(incoming).length));
        } catch {
          setMsg(c.badFile);
        }
      }} />
      {msg && <span className="hint">{msg}</span>}
    </div>
  );
}
