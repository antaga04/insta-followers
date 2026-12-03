import { useMemo, useState, type MouseEvent } from 'react';
import { graphSummary, type MonthBucket } from '../../lib/insta.ts';
import { pct, useApp } from './context.ts';
import { Profile } from './bits.tsx';

export default function Overview() {
  const { graph, goBrowse } = useApp();
  const s = useMemo(() => graphSummary(graph), [graph]);

  const tile = (k: string, v: string | number, n: string, group?: string) => (
    <button
      type="button" key={k} className={`tile${group ? ' clickable' : ''}`} disabled={!group}
      onClick={group ? () => goBrowse(group) : undefined}
    >
      <span className="k">{k}</span>
      <span className="v">{v}</span>
      <span className="n">{n}</span>
    </button>
  );

  return (
    <>
      <div className="tiles">
        {tile("Don't follow you back", s.non_followers, "you follow them, they don't follow you", 'non-followers')}
        {tile('Fans', s.fans, "follow you, you don't follow back", 'fans')}
        {tile('Mutuals', s.mutuals, `${pct(s.mutuals, s.followers)} of your followers`, 'mutuals')}
        {tile('Followers', s.followers, s.dated ? `${s.gained_30d} new in 30 days` : 'everyone who follows you', 'followers')}
        {tile('Following', s.following, s.dated ? `${s.followed_30d} added in 30 days` : 'everyone you follow', 'following')}
        {tile('Ratio', s.ratio.toFixed(2), 'followers per account you follow')}
        {s.has_engagement
          ? tile('Never interacted', s.zero_interaction_all, `${pct(s.zero_interaction_all, s.following)} of who you follow`)
          : tile('Interaction data', '—', 're-export with Likes, Comments & Messages')}
        {s.pending > 0 && tile('Pending requests', s.pending, 'you sent, still unanswered', 'pending')}
      </div>

      {s.dated && (
        <div className="panel">
          <div className="panel-head">
            <h2>Growth by month</h2>
            <span className="hint">Last 24 months · hover or tap a bar for the count</span>
          </div>
          <Charts timeline={s.timeline} />
          <details className="table-view">
            <summary>Show as table</summary>
            <div className="scroller">
              <table>
                <thead><tr><th>Month</th><th>Followers gained</th><th>You followed</th></tr></thead>
                <tbody>
                  {s.timeline.slice().reverse().map((t) => (
                    <tr key={t.month}><td className="date">{t.label} {t.year}</td><td className="num">{t.gained}</td><td className="num">{t.followed}</td></tr>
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
            <div className="panel-head"><h2>Longest-followed accounts</h2></div>
            <ul className="mini-list">
              {s.oldest.map((r) => <li key={r.username}><Profile u={r.username} /><span className="meta">{r.date}</span></li>)}
            </ul>
          </div>
        )}
        <div className="panel">
          <div className="panel-head">
            <h2>You interact with most</h2>
            <span className="hint">your likes, comments &amp; DMs</span>
          </div>
          <ul className="mini-list">
            {s.top.length
              ? s.top.map((t) => <li key={t.username}><Profile u={t.username} /><span className="meta">{t.total} · {t.relation}</span></li>)
              : <li><span className="hint">No likes, comments or messages in this export.</span></li>}
          </ul>
        </div>
      </div>
    </>
  );
}

/* ── two small multiples, one shared y-scale ──────────────────────── */

function Charts({ timeline }: { timeline: MonthBucket[] }) {
  const max = Math.max(1, ...timeline.map((t) => Math.max(t.gained, t.followed)));
  const [tip, setTip] = useState<{ x: number; y: number; text: string; sub: string } | null>(null);
  return (
    <div className="charts" onMouseLeave={() => setTip(null)}>
      <Chart title="Followers gained" k="gained" color="var(--series-1)" timeline={timeline} max={max} onTip={setTip} />
      <Chart title="Accounts you followed" k="followed" color="var(--series-2)" timeline={timeline} max={max} onTip={setTip} />
      {tip && (
        <div className="tooltip" style={{ left: Math.min(tip.x + 14, window.innerWidth - 180), top: tip.y - 52 }}>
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
  onTip: (t: { x: number; y: number; text: string; sub: string } | null) => void;
}

function Chart({ title, k, color, timeline, max, onTip }: ChartProps) {
  const W = 460, H = 130, padL = 28, padB = 18, padT = 6;
  const plotW = W - padL, plotH = H - padB - padT;
  const band = plotW / timeline.length;
  const bw = Math.max(3, band - 2);
  const y = (v: number) => padT + plotH - (v / max) * plotH;
  const show = (e: MouseEvent, t: MonthBucket) =>
    onTip({ x: e.clientX, y: e.clientY, text: `${t[k]} · ${title.toLowerCase()}`, sub: `${t.label} ${t.year}` });

  return (
    <div className="chart">
      <h3><span className="swatch" style={{ background: color }} />{title}</h3>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`${title} per month, last ${timeline.length} months`}>
        {[0, max / 2, max].map((v) => (
          <g key={v}>
            <line className="grid" x1={padL} x2={W} y1={y(v)} y2={y(v)} />
            <text className="axis" x={padL - 5} y={y(v) + 3} textAnchor="end">{Math.round(v)}</text>
          </g>
        ))}
        {timeline.map((t, i) => {
          const v = t[k];
          const x = padL + i * band + (band - bw) / 2;
          const h = Math.max(2, plotH - (y(v) - padT));
          const r = Math.min(4, bw / 2, h);
          return (
            <g key={t.month} className="col">
              {v > 0 && (
                <path className="bar" fill={color}
                  d={`M${x},${y(v) + r} a${r},${r} 0 0 1 ${r},${-r} h${bw - 2 * r} a${r},${r} 0 0 1 ${r},${r} v${h - r} h${-bw} z`} />
              )}
              <rect className="hit" x={padL + i * band} y={padT} width={band} height={plotH}
                onMouseMove={(e) => show(e, t)} onClick={(e) => show(e, t)} />
              {(i % 3 === 0 || i === timeline.length - 1) && (
                <text className="axis" x={padL + i * band + band / 2} y={H - 5} textAnchor="middle">
                  {i === 0 || t.label === 'Jan' ? `${t.label} ${t.year.slice(2)}` : t.label}
                </text>
              )}
            </g>
          );
        })}
      </svg>
    </div>
  );
}
