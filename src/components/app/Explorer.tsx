import { useState } from 'react';
import { useApp } from './context.ts';
import Overview from './Overview.tsx';
import RowsView from './RowsView.tsx';
import Cleaning from './Cleaning.tsx';
import Compare from './Compare.tsx';
import WhoDialog from './WhoDialog.tsx';

const TABS = [
  ['overview', 'Overview'],
  ['browse', 'Browse'],
  ['cleanup', 'Candidates'],
  ['clean', 'Cleaning'],
  ['compare', 'Compare'],
] as const;

interface Props {
  label: string;
  demo: boolean;
  tab: string;
  setTab: (t: string) => void;
  browseGroup: string;
  setBrowseGroup: (g: string) => void;
  who: string | null;
  closeWho: () => void;
  onClose: () => void;
}

export default function Explorer(p: Props) {
  const { graph, openWho, storageError } = useApp();
  const [jump, setJump] = useState('');

  return (
    <div className="explorer">
      <header className="topbar">
        <div className="brand">
          <span className="dot" aria-hidden="true" />
          <div>
            <strong>{graph.me ? `@${graph.me}` : 'Your Instagram'}</strong>
            <small title={p.label}>{p.label}</small>
          </div>
        </div>
        <nav className="tabs" aria-label="Sections">
          {TABS.map(([k, label]) => (
            <button key={k} type="button" className={p.tab === k ? 'active' : ''} aria-current={p.tab === k ? 'page' : undefined} onClick={() => p.setTab(k)}>
              {label}
            </button>
          ))}
        </nav>
        <div className="topbar-actions">
          <input
            className="jump" type="search" placeholder="Look up @username…" autoComplete="off" value={jump}
            aria-label="Look up an account"
            onChange={(e) => setJump(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter' && jump.trim()) openWho(jump.trim()); }}
          />
          <button type="button" className="ghost" onClick={p.onClose} title="Close this data. Nothing is kept except your own marks and snapshots.">
            Close
          </button>
        </div>
      </header>

      <div className="local-banner" role="note">
        <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M4.5 7V5a3.5 3.5 0 0 1 7 0v2M3.5 7h9v7h-9z" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" /></svg>
        {p.demo
          ? <span><b>Sample data.</b> These accounts are invented — load your own export to see yours.</span>
          : <span>Everything below was worked out <b>in this browser tab</b>. Nothing was uploaded. Close the tab and your export is gone.</span>}
      </div>
      {storageError && <div className="local-banner warn" role="alert">{storageError}</div>}
      {graph.kind === 'html' && (
        <div className="local-banner info" role="note">
          These are follower lists saved from the website, so there are only usernames — no follow dates and no likes,
          comments or messages. For the full picture, use the official export.
        </div>
      )}

      <main className="app-main">
        {/* every tab stays mounted so filters survive switching back and forth */}
        <section hidden={p.tab !== 'overview'}><Overview /></section>
        <section hidden={p.tab !== 'browse'}><RowsView view="browse" group={p.browseGroup} setGroup={p.setBrowseGroup} /></section>
        <section hidden={p.tab !== 'cleanup'}><RowsView view="cleanup" group="cleanup" setGroup={() => {}} /></section>
        <section hidden={p.tab !== 'clean'}><Cleaning /></section>
        <section hidden={p.tab !== 'compare'}><Compare /></section>
      </main>

      {p.who && <WhoDialog username={p.who} onClose={p.closeWho} />}
    </div>
  );
}
