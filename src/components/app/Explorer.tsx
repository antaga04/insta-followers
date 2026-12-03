import { useState } from 'react';
import { GitCompareArrows, LayoutDashboard, List, Lock, Search, Target, UserMinus, X, Info } from 'lucide-react';
import { useApp, useT } from './context.ts';
import { LangSwitch, Rich, ThemeSwitch } from './bits.tsx';
import Overview from './Overview.tsx';
import RowsView from './RowsView.tsx';
import Cleaning from './Cleaning.tsx';
import Compare from './Compare.tsx';
import WhoDialog from './WhoDialog.tsx';

const TABS = [
  ['overview', LayoutDashboard],
  ['browse', List],
  ['clean', UserMinus],
  ['cleanup', Target],
  ['compare', GitCompareArrows],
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
  const { t, lang, setLang } = useT();
  const [jump, setJump] = useState('');

  const tabs = (cls: string) => (
    <nav className={cls} aria-label="Sections">
      {TABS.map(([k, Icon]) => (
        <button key={k} type="button" className={p.tab === k ? 'active' : ''} aria-current={p.tab === k ? 'page' : undefined} onClick={() => p.setTab(k)}>
          <Icon size={17} aria-hidden="true" />
          <span>{t.app.tabs[k]}</span>
        </button>
      ))}
    </nav>
  );

  return (
    <div className="explorer">
      <header className="topbar">
        <div className="brand">
          <img src="/favicon.svg" alt="" width="30" height="30" />
          <div>
            <strong>{graph.me ? `@${graph.me}` : t.app.yourInstagram}</strong>
            <small title={p.label}>{p.label}</small>
          </div>
        </div>
        {tabs('tabs')}
        <div className="topbar-actions">
          <label className="jump">
            <Search size={15} aria-hidden="true" />
            <input
              type="search" placeholder={t.app.lookup} autoComplete="off" value={jump} aria-label={t.app.lookup}
              onChange={(e) => setJump(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter' && jump.trim()) openWho(jump.trim()); }}
            />
          </label>
          <ThemeSwitch labels={t.prefs} />
          <LangSwitch lang={lang} onPick={setLang} label={t.prefs.language} />
          <button type="button" className="btn ghost close-btn" onClick={p.onClose} title={t.app.closeTitle}>
            <X size={16} aria-hidden="true" /><span>{t.app.close}</span>
          </button>
        </div>
      </header>

      <div className={`local-banner${p.demo ? ' sample' : ''}`} role="note">
        <Lock size={14} aria-hidden="true" />
        <span><Rich text={p.demo ? t.app.bannerSample : t.app.bannerLocal} /></span>
      </div>
      {storageError && <div className="local-banner warn" role="alert">{storageError}</div>}
      {graph.kind === 'html' && (
        <div className="local-banner info" role="note"><Info size={14} aria-hidden="true" /><span>{t.app.bannerHtml}</span></div>
      )}

      <main className="app-main">
        {/* every tab stays mounted so filters survive switching back and forth */}
        <section hidden={p.tab !== 'overview'}><Overview /></section>
        <section hidden={p.tab !== 'browse'}><RowsView view="browse" group={p.browseGroup} setGroup={p.setBrowseGroup} /></section>
        <section hidden={p.tab !== 'cleanup'}><RowsView view="cleanup" group="cleanup" setGroup={() => {}} /></section>
        <section hidden={p.tab !== 'clean'}><Cleaning /></section>
        <section hidden={p.tab !== 'compare'}><Compare /></section>
      </main>

      {tabs('bottom-nav')}

      {p.who && <WhoDialog username={p.who} onClose={p.closeWho} />}
    </div>
  );
}
