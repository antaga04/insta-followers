import { useState } from 'react';
import { ArrowRight, Lightbulb, Smartphone, X } from 'lucide-react';
import { useApp, useT } from './context.ts';
import { Rich } from './bits.tsx';

const KEY = 'insta-followers:tip-dismissed';

/**
 * The "log in to instagram.com in this same browser, then just click the
 * usernames" hack. Full version on the Unfollow tab; compact elsewhere.
 */
export default function UnfollowTip({ compact = false }: { compact?: boolean }) {
  const { t } = useT();
  const { goTab } = useApp();
  const c = t.clean;
  const [hidden, setHidden] = useState(() => {
    try { return compact && sessionStorage.getItem(KEY) === '1'; } catch { return false; }
  });
  if (hidden) return null;

  if (compact) {
    return (
      <div className="tip compact" role="note">
        <Lightbulb size={18} aria-hidden="true" className="tip-icon" />
        <div className="tip-body">
          <b>{c.tipTitle}:</b> <Rich text={c.tipSteps[0]} /> <Rich text={c.tipSteps[1]} />
        </div>
        <button type="button" className="btn small" onClick={() => goTab('clean', { cleanGroup: 'non-followers' })}>
          {t.app.tabs.clean} <ArrowRight size={14} aria-hidden="true" />
        </button>
        <button type="button" className="icon-btn" aria-label={c.tipDismiss} title={c.tipDismiss}
          onClick={() => { setHidden(true); try { sessionStorage.setItem(KEY, '1'); } catch { /* ignore */ } }}>
          <X size={16} aria-hidden="true" />
        </button>
      </div>
    );
  }

  return (
    <div className="tip" role="note">
      <div className="tip-head">
        <Lightbulb size={20} aria-hidden="true" className="tip-icon" />
        <h3>{c.tipTitle}</h3>
      </div>
      <ol className="tip-steps">
        {c.tipSteps.map((s, i) => <li key={i}><span className="tip-num">{i + 1}</span><span><Rich text={s} /></span></li>)}
      </ol>
      <p className="tip-foot"><Smartphone size={15} aria-hidden="true" /> {c.tipPhone}</p>
      <p className="tip-foot muted">{c.tipPace}</p>
    </div>
  );
}
