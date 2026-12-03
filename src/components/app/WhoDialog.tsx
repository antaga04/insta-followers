import { useEffect, useRef } from 'react';
import { buildRow, flagsFor, fmtCount, profileUrl } from '../../lib/insta.ts';
import { useApp } from './context.ts';

export default function WhoDialog({ username, onClose }: { username: string; onClose: () => void }) {
  const { graph, notes } = useApp();
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { ref.current?.showModal(); }, []);

  const want = username.replace(/^@/, '').toLowerCase();
  const match = [...graph.followers.keys(), ...graph.following.keys()].find((u) => u.toLowerCase() === want);
  const r = match ? buildRow(graph, notes, match) : null;
  const hasEng = graph.engagement.size > 0;

  const row = (k: string, v: string) => <><dt>{k}</dt><dd>{v}</dd></>;

  return (
    <dialog ref={ref} onClose={onClose} onClick={(e) => { if (e.target === ref.current) ref.current?.close(); }}>
      {r ? (
        <>
          <h3><a href={profileUrl(r.username)} target="_blank" rel="noreferrer noopener">@{r.username}</a></h3>
          <dl>
            {row('Follows you', r.follows_you ? (r.they_followed ? `yes, since ${r.they_followed_date}` : 'yes') : 'no')}
            {row('You follow', r.you_follow ? (r.i_followed ? `yes, since ${r.i_followed_date}` : 'yes') : 'no')}
            {row('Mutual', r.mutual ? 'yes' : 'no')}
            {hasEng && row('Your interactions', `${r.engagement} — ${r.likes} likes, ${r.comments} comments, ${r.story_likes} story likes, ${r.dms} DMs`)}
            {hasEng && row('Last interaction', r.last_interaction_date)}
            {r.their_followers !== null && row('Their followers', `${fmtCount(r.their_followers)} — as you recorded it`)}
            {r.status && row('Marked', `${r.status} on ${r.status_at.slice(0, 10)}` +
              (r.status === 'unfollowed' ? (r.unfollow_done ? ' · confirmed by the export' : ' · not yet in an export') : ''))}
            {r.note && row('Note', r.note)}
            {flagsFor(graph, r.username).length > 0 && row('Flags', flagsFor(graph, r.username).join(', '))}
          </dl>
        </>
      ) : (
        <>
          <h3>@{username.replace(/^@/, '')}</h3>
          <p className="err">Not in your followers or following.</p>
        </>
      )}
      <form method="dialog"><button>Close</button></form>
    </dialog>
  );
}
