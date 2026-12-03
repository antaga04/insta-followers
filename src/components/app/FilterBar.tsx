import { useState } from 'react';
import { parseCount, type Filters } from '../../lib/insta.ts';

interface Props {
  filters: Filters;
  onChange: (f: Filters) => void;
  onReset: () => void;
  hasEng: boolean;
  dated: boolean;
}

export default function FilterBar({ filters: f, onChange, onReset, hasEng, dated }: Props) {
  const [open, setOpen] = useState(false);
  const [maxText, setMaxText] = useState('');
  const set = (patch: Partial<Filters>) => onChange({ ...f, ...patch });
  const num = (v: string) => (v.trim() === '' ? null : Number(v));

  return (
    <div className={`filters${open ? ' open' : ''}`}>
      <label className="field grow">
        <span>Username contains</span>
        <input type="search" placeholder="text or regex" value={f.search || ''} onChange={(e) => set({ search: e.target.value })} />
      </label>
      <button type="button" className="filters-toggle" aria-expanded={open} onClick={() => setOpen(!open)}>
        {open ? 'Fewer filters' : 'More filters'}
      </button>

      {(dated || hasEng) && (
        <>
          <label className="field more">
            <span>Date range applies to</span>
            <select value={f.date_field || 'i_followed'} onChange={(e) => set({ date_field: e.target.value as Filters['date_field'] })}>
              <option value="i_followed">when I followed them</option>
              <option value="they_followed">when they followed me</option>
              {hasEng && <option value="last_interaction">last interaction</option>}
            </select>
          </label>
          <label className="field more">
            <span>From</span>
            <input type="text" placeholder="2026-01-01 or 3m" value={f.since || ''} onChange={(e) => set({ since: e.target.value })} />
          </label>
          <label className="field more">
            <span>Until</span>
            <input type="text" placeholder="2026-06-01 or 7d" value={f.until || ''} onChange={(e) => set({ until: e.target.value })} />
          </label>
        </>
      )}
      {hasEng && (
        <label className="field more">
          <span>Silent for (days)</span>
          <input type="number" min={0} placeholder="e.g. 365" value={f.stale ?? ''} onChange={(e) => set({ stale: num(e.target.value) })} />
        </label>
      )}
      <label className="field more" title="Hides accounts you recorded as bigger than this. Accounts you haven't sized yet always stay.">
        <span>Hide bigger than</span>
        <input type="text" className="count-input" placeholder="e.g. 50k" value={maxText}
          onChange={(e) => { setMaxText(e.target.value); set({ max_followers: parseCount(e.target.value) }); }} />
      </label>
      <label className="field more">
        <span>Marked while cleaning</span>
        <select value={f.status || 'any'} onChange={(e) => set({ status: e.target.value as Filters['status'] })}>
          <option value="any">any</option>
          <option value="todo">not yet marked</option>
          <option value="done">marked</option>
          <option value="unfollowed">unfollowed</option>
          <option value="keep">keep</option>
        </select>
      </label>
      <div className="field more">
        <span>Only show</span>
        <div className="checks">
          {hasEng && (
            <>
              <label title="You have never liked, commented on or messaged them">
                <input type="checkbox" checked={!!f.no_engagement} onChange={(e) => set({ no_engagement: e.target.checked })} /> never interacted
              </label>
              <label><input type="checkbox" checked={!!f.engaged} onChange={(e) => set({ engaged: e.target.checked })} /> interacted with</label>
            </>
          )}
          <label><input type="checkbox" checked={!!f.exclude_close_friends} onChange={(e) => set({ exclude_close_friends: e.target.checked })} /> hide close friends</label>
          <label title="Only accounts whose follower count you recorded">
            <input type="checkbox" checked={!!f.known_followers} onChange={(e) => set({ known_followers: e.target.checked })} /> sized by me
          </label>
        </div>
      </div>
      <div className="spacer more" />
      <button type="button" className="more" onClick={() => { setMaxText(''); onReset(); }}>Reset filters</button>
    </div>
  );
}
