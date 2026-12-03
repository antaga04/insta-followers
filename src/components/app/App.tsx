import { useCallback, useEffect, useMemo, useState } from 'react';
import { buildGraph, ExportError, type Graph, type Notes, type ProgressStep } from '../../lib/insta.ts';
import { openSource, type PickedFile } from '../../lib/source.ts';
import { ZipError } from '../../lib/zip.ts';
import { loadNotes, saveNotes, patchNote, type NotePatch } from '../../lib/store.ts';
import { rememberLang } from '../../lib/prefs.ts';
import { demoGraph } from '../../lib/demo.ts';
import { dicts, homePath, type Dict, type Lang } from '../../i18n/index.ts';
import { AppCtx, LangCtx, type AppApi, type LangApi } from './context.ts';
import DropZone from './DropZone.tsx';
import Explorer from './Explorer.tsx';

type Phase =
  | { kind: 'idle' }
  | { kind: 'loading'; msg: string }
  | { kind: 'error'; msg: string }
  | { kind: 'ready'; graph: Graph; label: string; demo: boolean };

function errorText(t: Dict, e: unknown): string {
  if (e instanceof ExportError || e instanceof ZipError) return t.errors[e.code];
  return t.errors.generic((e as Error)?.message || String(e));
}

function progressText(t: Dict, step: ProgressStep, i = 0, n = 0): string {
  switch (step) {
    case 'followers': return t.drop.readingFollowers;
    case 'likes': return t.drop.readingLikes;
    case 'comments': return t.drop.readingComments;
    case 'messages': return t.drop.readingMessages(i, n);
  }
}

export default function App({ lang: pageLang }: { lang: Lang }) {
  const [lang, setLangState] = useState<Lang>(pageLang);
  const t = dicts[lang];
  const [phase, setPhase] = useState<Phase>({ kind: 'idle' });
  const [notes, setNotesState] = useState<Notes>({});
  const [storageError, setStorageError] = useState<'quota' | 'blocked' | null>(null);
  const [tab, setTabState] = useState('overview');
  const [browseGroup, setBrowseGroup] = useState('non-followers');
  const [cleanGroup, setCleanGroup] = useState('non-followers');
  const [who, setWho] = useState<string | null>(null);

  useEffect(() => { setNotesState(loadNotes()); }, []);

  const setTab = useCallback((next: string) => { setTabState(next); window.scrollTo({ top: 0 }); }, []);

  // Hide the landing page around the app while data is open.
  const ready = phase.kind === 'ready';
  useEffect(() => {
    document.body.classList.toggle('has-data', ready);
    if (ready) window.scrollTo({ top: 0 });
  }, [ready]);

  const load = useCallback(async (picked: PickedFile[]) => {
    if (!picked.length) return;
    setPhase({ kind: 'loading', msg: t.drop.opening });
    try {
      const src = await openSource(picked);
      const graph = await buildGraph(src, (step, i, n) => setPhase({ kind: 'loading', msg: progressText(t, step, i, n) }));
      setTab('overview');
      setPhase({ kind: 'ready', graph, label: src.label, demo: false });
    } catch (e) {
      console.error(e);
      setPhase({ kind: 'error', msg: errorText(t, e) });
    }
  }, [t, setTab]);

  const loadDemo = useCallback(() => {
    setTab('overview');
    setPhase({ kind: 'ready', graph: demoGraph(), label: '', demo: true });
  }, [setTab]);

  const demo = phase.kind === 'ready' && phase.demo;
  const persist = useCallback((next: Notes) => {
    setNotesState(next);
    // Sample-data marks are not worth keeping; real ones are saved locally.
    if (!demo) setStorageError(saveNotes(next));
  }, [demo]);

  /* Switching language with data open must not reload the page (that would
     drop the data), so the app re-renders in place and only the URL changes.
     Without data, go to the other language's page so the landing text changes too. */
  const setLang = useCallback((l: Lang) => {
    rememberLang(l);
    if (phase.kind === 'ready') {
      setLangState(l);
      document.documentElement.lang = l;
      history.replaceState(null, '', homePath(l));
    } else {
      location.assign(homePath(l));
    }
  }, [phase.kind]);

  const langApi: LangApi = useMemo(() => ({ lang, t, setLang }), [lang, t, setLang]);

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
      goTab: (next, opts) => {
        if (opts?.group) setBrowseGroup(opts.group);
        if (opts?.cleanGroup) setCleanGroup(opts.cleanGroup);
        setTab(next);
      },
      cleanGroup,
      setCleanGroup,
      storageError: storageError ? t.errors[storageError] : null,
    };
  }, [phase, notes, demo, persist, storageError, cleanGroup, setTab, t]);

  const close = () => {
    if (lang !== pageLang) { location.assign(homePath(lang)); return; }
    setPhase({ kind: 'idle' });
    setWho(null);
    setNotesState(loadNotes()); // drop any sample-data marks
  };

  return (
    <LangCtx.Provider value={langApi}>
      {phase.kind !== 'ready' || !api ? (
        <DropZone
          onFiles={load}
          onDemo={loadDemo}
          busy={phase.kind === 'loading' ? phase.msg : null}
          error={phase.kind === 'error' ? phase.msg : null}
        />
      ) : (
        <AppCtx.Provider value={api}>
          <Explorer
            label={phase.demo ? t.app.sampleLabel : phase.label}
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
      )}
    </LangCtx.Provider>
  );
}
