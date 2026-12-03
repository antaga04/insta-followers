import { profileUrl, type Row } from '../../lib/insta.ts';
import { useApp } from './context.ts';

/** A username that opens the profile on Instagram, plus a ⓘ for details. */
export function Profile({ u, info = true }: { u: string; info?: boolean }) {
  const { openWho } = useApp();
  return (
    <span className="profile">
      <a className="who" href={profileUrl(u)} target="_blank" rel="noreferrer noopener">@{u}</a>
      {info && (
        <button type="button" className="info" title={`Details for @${u}`} aria-label={`Details for @${u}`} onClick={() => openWho(u)}>ⓘ</button>
      )}
    </span>
  );
}

export function ScoreBar({ score }: { score: number }) {
  return (
    <span className="score" title={`score ${score} of 100`}>
      <span className="bar"><i style={{ width: `${score}%` }} /></span>
      <span className="n">{score}</span>
    </span>
  );
}

export function StatusPill({ r }: { r: Pick<Row, 'status' | 'unfollow_done'> }) {
  if (!r.status) return null;
  return (
    <span className={`pill ${r.status}`} title={r.unfollow_done ? 'confirmed by the export' : 'not yet confirmed by an export'}>
      {r.status}{r.unfollow_done ? ' ✓' : ''}
    </span>
  );
}

export function Relation({ r }: { r: Pick<Row, 'mutual' | 'follows_you'> }) {
  return <span className={r.mutual ? 'pill yes' : 'pill'}>{r.mutual ? 'mutual' : r.follows_you ? 'fan' : 'one-way'}</span>;
}
