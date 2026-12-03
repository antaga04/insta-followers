import { useState } from 'react';
import { RotateCcw, Search, SlidersHorizontal } from 'lucide-react';
import { parseCount, type Filters } from '../../lib/insta.ts';
import { useT } from './context.ts';

interface Props {
  filters: Filters;
  onChange: (f: Filters) => void;
  onReset: () => void;
  hasEng: boolean;
  dated: boolean;
}

export default function FilterBar({ filters: f, onChange, onReset, hasEng, dated }: Props) {
  const { t } = useT();
  const L = t.filters;
  const [open, setOpen] = useState(false);
  const [maxText, setMaxText] = useState('');
  const set = (patch: Partial<Filters>) => onChange({ ...f, ...patch });
  const num = (v: string) => (v.trim() === '' ? null : Number(v));

  return (
    <div className={`filters${open ? ' open' : ''}`}>
      <label className="field grow">
        <span>{L.search}</span>
        <span className="input-icon">
          <Search size={15} aria-hidden="true" />
          <input type="search" placeholder={L.searchPh} value={f.search || ''} onChange={(e) => set({ search: e.target.value })} />
        </span>
      </label>
      <button type="button" className="btn filters-toggle" aria-expanded={open} onClick={() => setOpen(!open)}>
        <SlidersHorizontal size={15} aria-hidden="true" /> {open ? L.fewer : L.more}
      </button>

      {(dated || hasEng) && (
        <>
          <label className="field more">
            <span>{L.dateField}</span>
            <select value={f.date_field || 'i_followed'} onChange={(e) => set({ date_field: e.target.value as Filters['date_field'] })}>
              <option value="i_followed">{L.iFollowed}</option>
              <option value="they_followed">{L.theyFollowed}</option>
              {hasEng && <option value="last_interaction">{L.lastInteraction}</option>}
            </select>
          </label>
          <label className="field more">
            <span>{L.from}</span>
            <input type="text" placeholder={L.fromPh} value={f.since || ''} onChange={(e) => set({ since: e.target.value })} />
          </label>
          <label className="field more">
            <span>{L.until}</span>
            <input type="text" placeholder={L.untilPh} value={f.until || ''} onChange={(e) => set({ until: e.target.value })} />
          </label>
        </>
      )}
      {hasEng && (
        <label className="field more">
          <span>{L.stale}</span>
          <input type="number" min={0} placeholder={L.stalePh} value={f.stale ?? ''} onChange={(e) => set({ stale: num(e.target.value) })} />
        </label>
      )}
      <label className="field more" title={L.maxFollowersTitle}>
        <span>{L.maxFollowers}</span>
        <input type="text" className="count-input" placeholder={L.maxFollowersPh} value={maxText}
          onChange={(e) => { setMaxText(e.target.value); set({ max_followers: parseCount(e.target.value) }); }} />
      </label>
      <label className="field more">
        <span>{L.status}</span>
        <select value={f.status || 'any'} onChange={(e) => set({ status: e.target.value as Filters['status'] })}>
          <option value="any">{L.statusAny}</option>
          <option value="todo">{L.statusTodo}</option>
          <option value="done">{L.statusDone}</option>
          <option value="unfollowed">{t.app.status.unfollowed}</option>
          <option value="keep">{t.app.status.keep}</option>
        </select>
      </label>
      <div className="field more wide">
        <span>{L.onlyShow}</span>
        <div className="checks">
          {hasEng && (
            <>
              <label className="chip-check" title={L.neverInteractedTitle}>
                <input type="checkbox" checked={!!f.no_engagement} onChange={(e) => set({ no_engagement: e.target.checked })} /> {L.neverInteracted}
              </label>
              <label className="chip-check"><input type="checkbox" checked={!!f.engaged} onChange={(e) => set({ engaged: e.target.checked })} /> {L.interacted}</label>
            </>
          )}
          <label className="chip-check"><input type="checkbox" checked={!!f.exclude_close_friends} onChange={(e) => set({ exclude_close_friends: e.target.checked })} /> {L.hideCf}</label>
          <label className="chip-check" title={L.sizedTitle}>
            <input type="checkbox" checked={!!f.known_followers} onChange={(e) => set({ known_followers: e.target.checked })} /> {L.sized}
          </label>
        </div>
      </div>
      <div className="spacer more" />
      <button type="button" className="btn ghost more" onClick={() => { setMaxText(''); onReset(); }}>
        <RotateCcw size={14} aria-hidden="true" /> {L.reset}
      </button>
    </div>
  );
}
