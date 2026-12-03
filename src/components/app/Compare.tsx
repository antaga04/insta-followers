import { useMemo, useRef, useState } from 'react';
import { buildGraph, diffSnapshots, makeSnapshot, type Snapshot } from '../../lib/insta.ts';
import { cleanSnapshot, downloadFile, loadSnapshots, readJsonFile, saveSnapshots } from '../../lib/store.ts';
import { fromFileList, openSource } from '../../lib/source.ts';
import { useApp } from './context.ts';
import { Profile } from './bits.tsx';

const CURRENT = 'current';

export default function Compare() {
  const { graph } = useApp();
  const current = useMemo(() => makeSnapshot(graph, CURRENT), [graph]);
  const [saved, setSaved] = useState<Snapshot[]>(() => loadSnapshots());
  const [temp, setTemp] = useState<Snapshot[]>([]); // loaded for this session only
  const [msg, setMsg] = useState('');
  const all = [...temp, ...saved];
  const [oldId, setOldId] = useState<string>(() => saved[0]?.id || '');
  const [newId, setNewId] = useState<string>(CURRENT);
  const fileInput = useRef<HTMLInputElement>(null);
  const exportInput = useRef<HTMLInputElement>(null);

  const find = (id: string) => (id === CURRENT ? current : all.find((s) => s.id === id));
  const oldS = find(oldId);
  const newS = find(newId);
  const sections = oldS && newS ? diffSnapshots(oldS, newS) : null;

  const persist = (next: Snapshot[]) => {
    const err = saveSnapshots(next);
    if (err) { setMsg(err); return false; }
    setSaved(next);
    return true;
  };

  const add = (s: Snapshot, keep: boolean) => {
    if (keep) {
      if (persist([s, ...saved.filter((x) => x.id !== s.id)])) setMsg(`Saved snapshot ${s.id} in this browser.`);
    } else {
      setTemp((t) => [s, ...t.filter((x) => x.id !== s.id)]);
    }
    setOldId(s.id);
    setNewId(CURRENT);
  };

  const label = (s: Snapshot) => (s.id === CURRENT ? 'current export' : `${s.id}${temp.includes(s) ? ' (not saved)' : ''}`);

  return (
    <>
      <div className="panel">
        <div className="panel-head">
          <h2>Who unfollowed me?</h2>
          <span className="hint">
            An export is one moment in time. To see who unfollowed you, compare it with an older one — either an older export
            .zip you still have, or a snapshot you saved here last time.
          </span>
        </div>
        <div className="snap-controls">
          <button type="button" className="primary" onClick={() => add(makeSnapshot(graph), true)}>Save snapshot of this export</button>
          <button type="button" onClick={() => exportInput.current?.click()}>Load an older export…</button>
          <button type="button" onClick={() => fileInput.current?.click()}>Open a snapshot file…</button>
          {msg && <span className="hint">{msg}</span>}
        </div>
        <p className="hint small">
          A snapshot is just the list of usernames and follow dates, saved in this browser's local storage. Nothing else is kept.
        </p>
        {all.length > 0 ? (
          <ul className="mini-list">
            {all.map((s) => (
              <li key={s.id}>
                <span className="who">{label(s)}</span>
                <span className="meta">{Object.keys(s.followers).length} followers · {Object.keys(s.following).length} following</span>
                <span className="row-actions">
                  {temp.includes(s) && <button type="button" className="ghost small" onClick={() => { setTemp((t) => t.filter((x) => x !== s)); add(s, true); }}>Save</button>}
                  <button type="button" className="ghost small" onClick={() => downloadFile(`insta-snapshot-${s.id}.json`, JSON.stringify(s))}>Download</button>
                  <button type="button" className="ghost small" onClick={() => {
                    if (temp.includes(s)) setTemp((t) => t.filter((x) => x !== s));
                    else if (confirm(`Delete snapshot ${s.id} from this browser?`)) persist(saved.filter((x) => x.id !== s.id));
                  }}>Delete</button>
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="hint">No snapshots yet. Save one now — next time you load a newer export, come back here to see what changed.</p>
        )}
        <input ref={fileInput} type="file" accept=".json,application/json" multiple hidden onChange={async (e) => {
          const files = [...(e.target.files || [])];
          e.target.value = '';
          for (const f of files) {
            try {
              const s = cleanSnapshot(await readJsonFile(f), f.name.replace(/\.json$/i, '').replace(/^insta-snapshot-/, ''));
              if (s) add(s, true); else setMsg(`${f.name} is not a snapshot file.`);
            } catch { setMsg(`${f.name} is not a snapshot file.`); }
          }
        }} />
        <input ref={exportInput} type="file" accept=".zip,.json,.html,application/zip" multiple hidden onChange={async (e) => {
          const files = e.target.files ? fromFileList(e.target.files) : [];
          e.target.value = '';
          if (!files.length) return;
          setMsg('Reading older export…');
          try {
            const src = await openSource(files);
            const g = await buildGraph(src);
            add(makeSnapshot(g, `older: ${src.label}`.slice(0, 80)), false);
            setMsg('');
          } catch (err) { setMsg(`Couldn't read that export: ${(err as Error).message}`); }
        }} />
      </div>

      {all.length > 0 && (
        <div className="panel">
          <div className="panel-head"><h2>Compare</h2></div>
          <div className="snap-controls">
            <label>From (older)
              <select value={oldId} onChange={(e) => setOldId(e.target.value)}>
                {all.map((s) => <option key={s.id} value={s.id}>{label(s)}</option>)}
                <option value={CURRENT}>current export</option>
              </select>
            </label>
            <label>To (newer)
              <select value={newId} onChange={(e) => setNewId(e.target.value)}>
                <option value={CURRENT}>current export</option>
                {all.map((s) => <option key={s.id} value={s.id}>{label(s)}</option>)}
              </select>
            </label>
          </div>
          {sections?.map((s) => (
            <div key={s.key} className="diff-section">
              <div className="diff-head">
                <h3>{s.key === 'followers' ? 'Followers' : 'Following'}</h3>
                <span className="delta">{s.before} → {s.after} ({s.delta >= 0 ? '+' : ''}{s.delta})</span>
              </div>
              <div className="diff-cols">
                <ChipCol title={`${s.gained_label} (${s.gained.length})`} users={s.gained} />
                <ChipCol title={`${s.lost_label} (${s.lost.length})`} users={s.lost} />
              </div>
            </div>
          ))}
        </div>
      )}
    </>
  );
}

function ChipCol({ title, users }: { title: string; users: string[] }) {
  return (
    <div className="diff-col">
      <h4>{title}</h4>
      {users.length ? <div className="chips">{users.map((u) => <Profile key={u} u={u} info={false} />)}</div> : <span className="hint">none</span>}
    </div>
  );
}

