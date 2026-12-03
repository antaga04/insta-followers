import { useCallback, useEffect, useMemo, useState } from 'react';
import { buildGraph, ExportError, type Graph, type Notes } from '../../lib/insta.ts';
import { openSource, type PickedFile } from '../../lib/source.ts';
import { loadNotes, saveNotes, patchNote, type NotePatch } from '../../lib/store.ts';
import { demoGraph } from '../../lib/demo.ts';
import { AppCtx, type AppApi } from './context.ts';
import DropZone from './DropZone.tsx';
import Explorer from './Explorer.tsx';

type Phase =
  | { kind: 'idle' }
  | { kind: 'loading'; msg: string }
  | { kind: 'error'; msg: string }
  | { kind: 'ready'; graph: Graph; label: string; demo: boolean };

export default function App() {
  const [phase, setPhase] = useState<Phase>({ kind: 'idle' });
  const [notes, setNotesState] = useState<Notes>({});
  const [storageError, setStorageError] = useState<string | null>(null);
  const [tab, setTabState] = useState('overview');
  const setTab = useCallback((t: string) => { setTabState(t); window.scrollTo({ top: 0 }); }, []);
  const [browseGroup, setBrowseGroup] = useState('non-followers');
  const [who, setWho] = useState<string | null>(null);

  useEffect(() => { setNotesState(loadNotes()); }, []);

  // Hide the landing page around the app while data is open.
  const ready = phase.kind === 'ready';
  useEffect(() => {
    document.body.classList.toggle('has-data', ready);
    if (ready) window.scrollTo({ top: 0 });
  }, [ready]);

  const load = useCallback(async (picked: PickedFile[]) => {
    if (!picked.length) return;
    setPhase({ kind: 'loading', msg: 'Opening file…' });
    try {
      const src = await openSource(picked);
      const graph = await buildGraph(src, (msg) => setPhase({ kind: 'loading', msg }));
      setTab('overview');
      setPhase({ kind: 'ready', graph, label: src.label, demo: false });
    } catch (e) {
      console.error(e);
      setPhase({
        kind: 'error',
        msg: e instanceof ExportError ? e.message : `Couldn't read that: ${(e as Error).message || e}`,
      });
    }
  }, []);

  const loadDemo = useCallback(() => {
    setTab('overview');
    setPhase({ kind: 'ready', graph: demoGraph(), label: 'sample data (made-up accounts)', demo: true });
  }, []);

  const demo = phase.kind === 'ready' && phase.demo;
  const persist = useCallback((next: Notes) => {
    setNotesState(next);
    // Sample-data marks are not worth keeping; real ones are saved locally.
    if (!demo) setStorageError(saveNotes(next));
  }, [demo]);

  const api: AppApi | null = useMemo(() => {
    if (phase.kind !== 'ready') return null;
    return {
      graph: phase.graph,
      notes,
      setNote: (user: string, patch: NotePatch) => setNotesState((cur) => {
        const next = patchNote(cur, user, patch);
        if (!demo) setStorageError(saveNotes(next));
        return next;
      }),
      setNotes: persist,
      openWho: setWho,
      goBrowse: (group: string) => { setBrowseGroup(group); setTab('browse'); },
      storageError,
    };
  }, [phase, notes, demo, persist, storageError]);

  const close = () => {
    setPhase({ kind: 'idle' });
    setWho(null);
    setNotesState(loadNotes()); // drop any sample-data marks
  };

  if (phase.kind !== 'ready' || !api) {
    return (
      <DropZone
        onFiles={load}
        onDemo={loadDemo}
        busy={phase.kind === 'loading' ? phase.msg : null}
        error={phase.kind === 'error' ? phase.msg : null}
      />
    );
  }

  return (
    <AppCtx.Provider value={api}>
      <Explorer
        label={phase.label}
        demo={phase.demo}
        tab={tab}
        setTab={setTab}
        browseGroup={browseGroup}
        setBrowseGroup={setBrowseGroup}
        who={who}
        closeWho={() => setWho(null)}
        onClose={close}
      />
    </AppCtx.Provider>
  );
}
