import { useEffect, useRef } from 'react';
import { ExternalLink, X } from 'lucide-react';
import { buildRow, flagsFor, fmtCount, profileUrl } from '../../lib/insta.ts';
import { useApp, useT } from './context.ts';
import { Relation } from './bits.tsx';

export default function WhoDialog({ username, onClose }: { username: string; onClose: () => void }) {
  const { graph, notes } = useApp();
  const { t } = useT();
  const w = t.who;
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { ref.current?.showModal(); }, []);

  const want = username.replace(/^@/, '').toLowerCase();
  const match = [...graph.followers.keys(), ...graph.following.keys()].find((u) => u.toLowerCase() === want);
  const r = match ? buildRow(graph, notes, match) : null;
  const hasEng = graph.engagement.size > 0;
  const flags = r ? flagsFor(graph, r.username) : [];

  const row = (k: string, v: string) => <><dt>{k}</dt><dd>{v}</dd></>;

  return (
    <dialog ref={ref} onClose={onClose} onClick={(e) => { if (e.target === ref.current) ref.current?.close(); }}>
      <button type="button" className="icon-btn dialog-x" aria-label={w.close} onClick={() => ref.current?.close()}><X size={18} /></button>
      {r ? (
        <>
          <div className="who-head">
            <span className="avatar" aria-hidden="true">{r.username.slice(0, 1).toUpperCase()}</span>
            <div>
              <h3>@{r.username}</h3>
              <Relation r={r} />
            </div>
          </div>
          <dl>
            {row(w.followsYou, r.follows_you ? (r.they_followed ? w.since(r.they_followed_date) : w.yes) : w.no)}
            {row(w.youFollow, r.you_follow ? (r.i_followed ? w.since(r.i_followed_date) : w.yes) : w.no)}
            {hasEng && row(w.interactions, w.interactionsValue(r.engagement, r.likes, r.comments, r.story_likes, r.dms))}
            {hasEng && row(w.last, r.last_interaction_date)}
            {r.their_followers !== null && row(w.theirFollowers, w.asRecorded(fmtCount(r.their_followers)))}
            {r.status && row(w.marked, w.markedOn(t.app.status[r.status], r.status_at.slice(0, 10)) +
              (r.status === 'unfollowed' ? (r.unfollow_done ? w.confirmed : w.notYet) : ''))}
            {r.note && row(w.note, r.note)}
            {flags.length > 0 && row(w.flags, flags.map((f) => w.flag[f]).join(', '))}
          </dl>
          <a className="btn primary" href={profileUrl(r.username)} target="_blank" rel="noreferrer noopener">
            {w.open} <ExternalLink size={15} aria-hidden="true" />
          </a>
        </>
      ) : (
        <>
          <h3>@{username.replace(/^@/, '')}</h3>
          <p className="err">{w.notFound}</p>
        </>
      )}
    </dialog>
  );
}
