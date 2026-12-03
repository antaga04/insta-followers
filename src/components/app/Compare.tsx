import { useMemo, useRef, useState, type ReactNode } from 'react';
import { Camera, Download, FileArchive, FolderOpen, Save, Trash, UserMinus, UserPlus } from 'lucide-react';
import { buildGraph, diffSnapshots, makeSnapshot, type Snapshot } from '../../lib/insta.ts';
import { cleanSnapshot, downloadFile, loadSnapshots, readJsonFile, saveSnapshots } from '../../lib/store.ts';
import { fromFileList, openSource } from '../../lib/source.ts';
import { useApp, useT } from './context.ts';
import { Profile } from './bits.tsx';

const CURRENT = 'current';

export default function Compare() {
  const { graph } = useApp();
  const { t } = useT();
  const c = t.compare;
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
    if (err) { setMsg(t.errors[err]); return false; }
    setSaved(next);
    return true;
  };

  const add = (s: Snapshot, keep: boolean) => {
    if (keep) {
      if (persist([s, ...saved.filter((x) => x.id !== s.id)])) setMsg(c.saved(s.id));
    } else {
      setTemp((cur) => [s, ...cur.filter((x) => x.id !== s.id)]);
    }
    setOldId(s.id);
    setNewId(CURRENT);
  };

  const label = (s: Snapshot) => (s.id === CURRENT ? c.current : `${s.id}${temp.includes(s) ? ` ${c.notSaved}` : ''}`);

  return (
    <>
      <div className="panel">
        <div className="panel-head">
          <h2>{c.title}</h2>
        </div>
        <p className="hint">{c.hint}</p>
        <div className="action-cards">
          <button type="button" className="action-card primary" onClick={() => add(makeSnapshot(graph), true)}>
            <Camera size={20} aria-hidden="true" /><span>{c.save}</span>
          </button>
          <button type="button" className="action-card" onClick={() => exportInput.current?.click()}>
            <FileArchive size={20} aria-hidden="true" /><span>{c.loadExport}</span>
          </button>
          <button type="button" className="action-card" onClick={() => fileInput.current?.click()}>
            <FolderOpen size={20} aria-hidden="true" /><span>{c.openSnap}</span>
          </button>
        </div>
        {msg && <p className="hint status-msg" role="status">{msg}</p>}
        <p className="hint small">{c.explain}</p>
        {all.length > 0 ? (
          <ul className="mini-list">
            {all.map((s) => (
              <li key={s.id}>
                <span className="who">{label(s)}</span>
                <span className="meta">{c.counts(Object.keys(s.followers).length, Object.keys(s.following).length)}</span>
                <span className="row-actions">
                  {temp.includes(s) && (
                    <button type="button" className="icon-btn" title={c.saveBtn} aria-label={c.saveBtn}
                      onClick={() => { setTemp((cur) => cur.filter((x) => x !== s)); add(s, true); }}><Save size={15} /></button>
                  )}
                  <button type="button" className="icon-btn" title={c.downloadBtn} aria-label={c.downloadBtn}
                    onClick={() => downloadFile(`insta-snapshot-${s.id}.json`, JSON.stringify(s))}><Download size={15} /></button>
                  <button type="button" className="icon-btn danger" title={c.deleteBtn} aria-label={c.deleteBtn} onClick={() => {
                    if (temp.includes(s)) setTemp((cur) => cur.filter((x) => x !== s));
                    else if (confirm(c.deleteConfirm(s.id))) persist(saved.filter((x) => x.id !== s.id));
                  }}><Trash size={15} /></button>
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="empty-note">{c.none}</p>
        )}
        <input ref={fileInput} type="file" accept=".json,application/json" multiple hidden onChange={async (e) => {
          const files = [...(e.target.files || [])];
          e.target.value = '';
          for (const f of files) {
            try {
              const s = cleanSnapshot(await readJsonFile(f), f.name.replace(/\.json$/i, '').replace(/^insta-snapshot-/, ''));
              if (s) add(s, true); else setMsg(c.notSnap(f.name));
            } catch { setMsg(c.notSnap(f.name)); }
          }
        }} />
        <input ref={exportInput} type="file" accept=".zip,.json,.html,application/zip" multiple hidden onChange={async (e) => {
          const files = e.target.files ? fromFileList(e.target.files) : [];
          e.target.value = '';
          if (!files.length) return;
          setMsg(c.reading);
          try {
            const src = await openSource(files);
            const g = await buildGraph(src);
            add(makeSnapshot(g, src.label.slice(0, 80)), false);
            setMsg('');
          } catch (err) { setMsg(c.cantRead((err as Error).message)); }
        }} />
      </div>

      {all.length > 0 && (
        <div className="panel">
          <div className="panel-head"><h2>{c.compareTitle}</h2></div>
          <div className="snap-controls">
            <label>{c.from}
              <select value={oldId} onChange={(e) => setOldId(e.target.value)}>
                {all.map((s) => <option key={s.id} value={s.id}>{label(s)}</option>)}
                <option value={CURRENT}>{c.current}</option>
              </select>
            </label>
            <label>{c.to}
              <select value={newId} onChange={(e) => setNewId(e.target.value)}>
                <option value={CURRENT}>{c.current}</option>
                {all.map((s) => <option key={s.id} value={s.id}>{label(s)}</option>)}
              </select>
            </label>
          </div>
          {sections?.map((s) => (
            <div key={s.key} className="diff-section">
              <div className="diff-head">
                <h3>{c[s.key]}</h3>
                <span className={`delta ${s.delta > 0 ? 'up' : s.delta < 0 ? 'down' : ''}`}>
                  {s.before.toLocaleString()} → {s.after.toLocaleString()} ({s.delta >= 0 ? '+' : ''}{s.delta})
                </span>
              </div>
              <div className="diff-cols">
                <ChipCol icon={<UserPlus size={15} aria-hidden="true" />} tone="good" title={`${c.gained[s.key]} (${s.gained.length})`} users={s.gained} />
                <ChipCol icon={<UserMinus size={15} aria-hidden="true" />} tone="warn" title={`${c.lost[s.key]} (${s.lost.length})`} users={s.lost} />
              </div>
            </div>
          ))}
        </div>
      )}
    </>
  );
}

function ChipCol({ title, users, icon, tone }: { title: string; users: string[]; icon: ReactNode; tone: string }) {
  const { t } = useT();
  return (
    <div className={`diff-col tone-${tone}`}>
      <h4>{icon} {title}</h4>
      {users.length ? <div className="chips">{users.map((u) => <Profile key={u} u={u} info={false} />)}</div> : <span className="hint">{t.compare.noneList}</span>}
    </div>
  );
}
