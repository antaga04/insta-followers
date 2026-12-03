import { useRef, useState, type DragEvent } from 'react';
import { FileArchive, FolderOpen, Lock, Sparkles, Upload } from 'lucide-react';
import { fromDataTransfer, fromFileList, type PickedFile } from '../../lib/source.ts';
import { useT } from './context.ts';

interface Props {
  onFiles: (files: PickedFile[]) => void;
  onDemo: () => void;
  busy: string | null;
  error: string | null;
}

export default function DropZone({ onFiles, onDemo, busy, error }: Props) {
  const { t } = useT();
  const [over, setOver] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);
  const dirInput = useRef<HTMLInputElement>(null);

  const onDrop = async (e: DragEvent) => {
    e.preventDefault();
    setOver(false);
    onFiles(await fromDataTransfer(e.dataTransfer));
  };

  return (
    <div
      className={`dropzone${over ? ' over' : ''}${busy ? ' busy' : ''}`}
      onDragOver={(e) => { e.preventDefault(); setOver(true); }}
      onDragLeave={(e) => { if (e.currentTarget === e.target) setOver(false); }}
      onDrop={onDrop}
    >
      {busy ? (
        <div className="dz-inner" role="status" aria-live="polite">
          <div className="spinner" aria-hidden="true" />
          <strong className="dz-title">{busy}</strong>
          <span className="hint">{t.drop.busyNote}</span>
        </div>
      ) : (
        <div className="dz-inner">
          <span className="dz-icon" aria-hidden="true"><Upload size={30} strokeWidth={2.2} /></span>
          <strong className="dz-title">{t.drop.title}</strong>
          <span className="hint">{t.drop.sub}</span>
          <div className="dz-buttons">
            <button type="button" className="btn primary big" onClick={() => fileInput.current?.click()}>
              <FileArchive size={18} aria-hidden="true" /> {t.drop.chooseZip}
            </button>
            <button type="button" className="btn big" onClick={() => dirInput.current?.click()}>
              <FolderOpen size={18} aria-hidden="true" /> {t.drop.chooseFolder}
            </button>
          </div>
          <span className="dz-lock"><Lock size={14} aria-hidden="true" /> {t.drop.lock}</span>
          {error && <p className="dz-error" role="alert">{error}</p>}
          <button type="button" className="btn ghost demo-btn" onClick={onDemo}>
            <Sparkles size={16} aria-hidden="true" /> {t.drop.demo}
          </button>
        </div>
      )}
      <input
        ref={fileInput} type="file" hidden multiple accept=".zip,.json,.html,application/zip"
        onChange={(e) => { if (e.target.files) onFiles(fromFileList(e.target.files)); e.target.value = ''; }}
      />
      <input
        ref={dirInput} type="file" hidden
        // non-standard but supported by every major browser
        {...({ webkitdirectory: '', directory: '' } as Record<string, string>)}
        onChange={(e) => { if (e.target.files) onFiles(fromFileList(e.target.files)); e.target.value = ''; }}
      />
    </div>
  );
}
