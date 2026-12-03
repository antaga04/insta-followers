import { useMemo, useState, type MouseEvent, type ReactNode } from 'react';
import { ArrowRight, Clock, Heart, HeartOff, Scale, UserCheck, UserPlus, Users, UserX } from 'lucide-react';
import { graphSummary, type MonthBucket } from '../../lib/insta.ts';
import { pct, useApp, useT } from './context.ts';
import { Profile } from './bits.tsx';

export default function Overview() {
  const { graph, goTab } = useApp();
  const { t, lang } = useT();
  const o = t.overview;
  const s = useMemo(() => graphSummary(graph), [graph]);
  const nf = (n: number) => n.toLocaleString(lang);

  const tile = (key: string, icon: ReactNode, tone: string, k: string, v: string | number, n: string, group?: string) => (
    <button type="button" key={key} className={`tile tone-${tone}${group ? ' clickable' : ''}`} disabled={!group}
      onClick={group ? () => goTab('browse', { group }) : undefined}>
      <span className="tile-icon" aria-hidden="true">{icon}</span>
      <span className="k">{k}</span>
      <span className="v">{typeof v === 'number' ? nf(v) : v}</span>
      <span className="n">{n}</span>
    </button>
  );

  return (
    <>
      <div className="hero-tile">
        <div className="hero-tile-main">
          <span className="tile-icon tone-warn" aria-hidden="true"><UserX size={22} /></span>
          <div>
            <span className="k">{o.nonFollowers}</span>
            <span className="v">{nf(s.non_followers)}</span>
            <span className="n">{o.nonFollowersNote}</span>
          </div>
        </div>
        <div className="hero-tile-actions">
          <button type="button" className="btn" onClick={() => goTab('browse', { group: 'non-followers' })}>{o.seeList}</button>
          <button type="button" className="btn primary" disabled={!s.non_followers} onClick={() => goTab('clean', { cleanGroup: 'non-followers' })}>
            {o.startUnfollowing} <ArrowRight size={16} aria-hidden="true" />
          </button>
        </div>
      </div>

      <div className="tiles">
        {tile('fans', <UserPlus size={18} />, 'accent', o.fans, s.fans, o.fansNote, 'fans')}
        {tile('mutuals', <UserCheck size={18} />, 'good', o.mutuals, s.mutuals, o.mutualsNote(pct(s.mutuals, s.followers)), 'mutuals')}
        {tile('followers', <Users size={18} />, 'accent', o.followers, s.followers, s.dated ? o.followersNote(s.gained_30d) : o.followersNoteUndated, 'followers')}
        {tile('following', <Users size={18} />, 'orange', o.following, s.following, s.dated ? o.followingNote(s.followed_30d) : o.followingNoteUndated, 'following')}
        {tile('ratio', <Scale size={18} />, 'neutral', o.ratio, s.ratio.toLocaleString(lang, { maximumFractionDigits: 2, minimumFractionDigits: 2 }), o.ratioNote)}
        {s.has_engagement
          ? tile('never', <HeartOff size={18} />, 'warn', o.never, s.zero_interaction_all, o.neverNote(pct(s.zero_interaction_all, s.following)))
          : tile('noeng', <Heart size={18} />, 'neutral', o.noEng, '—', o.noEngNote)}
        {s.pending > 0 && tile('pending', <Clock size={18} />, 'neutral', o.pending, s.pending, o.pendingNote, 'pending')}
      </div>

      {s.dated && (
        <div className="panel">
          <div className="panel-head">
            <h2>{o.growth}</h2>
            <span className="hint">{o.growthHint}</span>
          </div>
          <Charts timeline={s.timeline} />
          <details className="table-view">
            <summary>{o.asTable}</summary>
            <div className="scroller">
              <table className="plain">
                <thead><tr><th>{o.month}</th><th>{o.gained}</th><th>{o.followed}</th></tr></thead>
                <tbody>
                  {s.timeline.slice().reverse().map((m) => (
                    <tr key={m.month}><td className="date">{monthLabel(m, lang, true)}</td><td className="num">{m.gained}</td><td className="num">{m.followed}</td></tr>
                  ))}
                </tbody>
              </table>
            </div>
          </details>
        </div>
      )}

      <div className="two-col">
        {s.dated && (
          <div className="panel">
            <div className="panel-head"><h2>{o.oldest}</h2></div>
            <ul className="mini-list">
              {s.oldest.map((r) => <li key={r.username}><Profile u={r.username} /><span className="meta">{r.date}</span></li>)}
            </ul>
          </div>
        )}
        <div className="panel">
          <div className="panel-head">
            <h2>{o.top}</h2>
            <span className="hint">{o.topHint}</span>
          </div>
          <ul className="mini-list">
            {s.top.length
              ? s.top.map((x) => <li key={x.username}><Profile u={x.username} /><span className="meta">{x.total} · {t.app.relation[x.relation]}</span></li>)
              : <li><span className="hint">{o.noTop}</span></li>}
          </ul>
        </div>
      </div>
    </>
  );
}

function monthLabel(m: MonthBucket, lang: string, withYear = false) {
  const d = new Date(`${m.month}-01T00:00:00Z`);
  return new Intl.DateTimeFormat(lang, { month: 'short', year: withYear ? 'numeric' : undefined, timeZone: 'UTC' }).format(d).replace('.', '');
}

/* ── two small multiples, one shared y-scale ──────────────────────── */

type Tip = { x: number; y: number; text: string; sub: string } | null;

function Charts({ timeline }: { timeline: MonthBucket[] }) {
  const { t } = useT();
  const max = Math.max(1, ...timeline.map((m) => Math.max(m.gained, m.followed)));
  const [tip, setTip] = useState<Tip>(null);
  return (
    <div className="charts" onMouseLeave={() => setTip(null)}>
      <Chart title={t.overview.gained} k="gained" color="var(--series-1)" timeline={timeline} max={max} onTip={setTip} />
      <Chart title={t.overview.followed} k="followed" color="var(--series-2)" timeline={timeline} max={max} onTip={setTip} />
      {tip && (
        <div className="tooltip" style={{ left: Math.min(tip.x + 14, window.innerWidth - 200), top: tip.y - 56 }}>
          <b>{tip.text}</b><br />{tip.sub}
        </div>
      )}
    </div>
  );
}

interface ChartProps {
  title: string;
  k: 'gained' | 'followed';
  color: string;
  timeline: MonthBucket[];
  max: number;
  onTip: (t: Tip) => void;
}

function Chart({ title, k, color, timeline, max, onTip }: ChartProps) {
  const { t, lang } = useT();
  const W = 460, H = 130, padL = 28, padB = 18, padT = 6;
  const plotW = W - padL, plotH = H - padB - padT;
  const band = plotW / timeline.length;
  const bw = Math.max(3, band - 2);
  const y = (v: number) => padT + plotH - (v / max) * plotH;
  const show = (e: MouseEvent, m: MonthBucket) =>
    onTip({ x: e.clientX, y: e.clientY, text: `${m[k]} · ${title.toLowerCase()}`, sub: monthLabel(m, lang, true) });

  return (
    <div className="chart">
      <h3><span className="swatch" style={{ background: color }} />{title}</h3>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={t.overview.perMonth(title, timeline.length)}>
        {[0, max / 2, max].map((v) => (
          <g key={v}>
            <line className="grid" x1={padL} x2={W} y1={y(v)} y2={y(v)} />
            <text className="axis" x={padL - 5} y={y(v) + 3} textAnchor="end">{Math.round(v)}</text>
          </g>
        ))}
        {timeline.map((m, i) => {
          const v = m[k];
          const x = padL + i * band + (band - bw) / 2;
          const h = Math.max(2, plotH - (y(v) - padT));
          const r = Math.min(4, bw / 2, h);
          return (
            <g key={m.month} className="col">
              {v > 0 && (
                <path className="bar" fill={color}
                  d={`M${x},${y(v) + r} a${r},${r} 0 0 1 ${r},${-r} h${bw - 2 * r} a${r},${r} 0 0 1 ${r},${r} v${h - r} h${-bw} z`} />
              )}
              <rect className="hit" x={padL + i * band} y={padT} width={band} height={plotH}
                onMouseMove={(e) => show(e, m)} onClick={(e) => show(e, m)} />
              {(i % 3 === 0 || i === timeline.length - 1) && (
                <text className="axis" x={padL + i * band + band / 2} y={H - 5} textAnchor="middle">
                  {i === 0 || m.month.endsWith('-01') ? `${monthLabel(m, lang)} ${m.year.slice(2)}` : monthLabel(m, lang)}
                </text>
              )}
            </g>
          );
        })}
      </svg>
    </div>
  );
}
