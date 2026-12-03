import { Fragment, type ReactNode } from 'react';
import { ExternalLink, Info, Monitor, Moon, Sun } from 'lucide-react';
import { profileUrl, type Row } from '../../lib/insta.ts';
import { getTheme, setTheme, type Theme } from '../../lib/prefs.ts';
import { LANGS, LANG_NAMES, type Lang } from '../../i18n/index.ts';
import { useApp, useT } from './context.ts';
import { useState } from 'react';

/** Renders translation markup: **bold** and `code`. No HTML is ever injected. */
export function Rich({ text }: { text: string }) {
  const parts = text.split(/(\*\*.+?\*\*|`.+?`)/g);
  return (
    <>
      {parts.map((p, i) => {
        if (p.startsWith('**') && p.endsWith('**')) return <b key={i}>{p.slice(2, -2)}</b>;
        if (p.startsWith('`') && p.endsWith('`')) return <code key={i}>{p.slice(1, -1)}</code>;
        return <Fragment key={i}>{p}</Fragment>;
      })}
    </>
  );
}

/** A username that opens the profile on Instagram, plus an ⓘ for details. */
export function Profile({ u, info = true, onOpen }: { u: string; info?: boolean; onOpen?: () => void }) {
  const { openWho } = useApp();
  const { t } = useT();
  return (
    <span className="profile">
      <a className="who" href={profileUrl(u)} target="_blank" rel="noreferrer noopener" onClick={onOpen}>@{u}</a>
      {info && (
        <button type="button" className="icon-btn info" title={t.app.details(u)} aria-label={t.app.details(u)} onClick={() => openWho(u)}>
          <Info size={14} aria-hidden="true" />
        </button>
      )}
    </span>
  );
}

export function OpenProfile({ u, onOpen }: { u: string; onOpen?: () => void }) {
  const { t } = useT();
  return (
    <a className="btn open-btn" href={profileUrl(u)} target="_blank" rel="noreferrer noopener" onClick={onOpen}>
      {t.clean.open} <ExternalLink size={14} aria-hidden="true" />
    </a>
  );
}

export function ScoreBar({ score }: { score: number }) {
  const { t } = useT();
  const level = score >= 70 ? 'high' : score >= 40 ? 'mid' : 'low';
  return (
    <span className={`score ${level}`} title={t.cols.scoreTitle(score)}>
      <span className="bar"><i style={{ width: `${score}%` }} /></span>
      <span className="n">{score}</span>
    </span>
  );
}

export function StatusPill({ r }: { r: Pick<Row, 'status' | 'unfollow_done'> }) {
  const { t } = useT();
  if (!r.status) return null;
  return (
    <span className={`pill ${r.status}`} title={r.unfollow_done ? t.app.status.confirmed : t.app.status.unconfirmed}>
      {t.app.status[r.status]}{r.unfollow_done ? ' ✓' : ''}
    </span>
  );
}

export function Relation({ r }: { r: Pick<Row, 'mutual' | 'follows_you'> }) {
  const { t } = useT();
  const cls = r.mutual ? 'pill yes' : r.follows_you ? 'pill fan' : 'pill oneway';
  return <span className={cls}>{r.mutual ? t.app.relation.mutual : r.follows_you ? t.app.relation.fan : t.app.relation.oneWay}</span>;
}

/* ── theme + language switches (used on the landing page and in the app) ── */

export function ThemeSwitch({ labels }: { labels: { theme: string; system: string; light: string; dark: string } }) {
  const [theme, set] = useState<Theme>(() => getTheme());
  const opts: [Theme, ReactNode, string][] = [
    ['system', <Monitor size={15} aria-hidden="true" />, labels.system],
    ['light', <Sun size={15} aria-hidden="true" />, labels.light],
    ['dark', <Moon size={15} aria-hidden="true" />, labels.dark],
  ];
  return (
    <div className="seg" role="radiogroup" aria-label={labels.theme}>
      {opts.map(([k, icon, label]) => (
        <button key={k} type="button" role="radio" aria-checked={theme === k} title={label} aria-label={label}
          className={theme === k ? 'on' : ''} onClick={() => { setTheme(k); set(k); }}>
          {icon}
        </button>
      ))}
    </div>
  );
}

export function LangSwitch({ lang, onPick, label }: { lang: Lang; onPick: (l: Lang) => void; label: string }) {
  return (
    <div className="seg" role="radiogroup" aria-label={label}>
      {LANGS.map((l) => (
        <button key={l} type="button" role="radio" aria-checked={lang === l} title={LANG_NAMES[l]} lang={l}
          className={lang === l ? 'on' : ''} onClick={() => onPick(l)}>
          {l.toUpperCase()}
        </button>
      ))}
    </div>
  );
}
