import { useRef, useState, type DragEvent } from 'react';
import { fromDataTransfer, fromFileList, type PickedFile } from '../../lib/source.ts';

interface Props {
  onFiles: (files: PickedFile[]) => void;
  onDemo: () => void;
  busy: string | null;
  error: string | null;
}

export default function DropZone({ onFiles, onDemo, busy, error }: Props) {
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
          <strong>{busy}</strong>
          <span className="hint">Reading on your device — nothing is being uploaded.</span>
        </div>
      ) : (
        <div className="dz-inner">
          <svg className="dz-icon" viewBox="0 0 48 48" aria-hidden="true">
            <path d="M14 6h14l10 10v24a2 2 0 0 1-2 2H14a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2z" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinejoin="round" />
            <path d="M28 6v10h10" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinejoin="round" />
            <path d="M24 34V22m-5 5 5-5 5 5" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          <strong className="dz-title">Drop your Instagram .zip here</strong>
          <span className="hint">or the unzipped folder · multiple zip parts are fine</span>
          <div className="dz-buttons">
            <button type="button" className="primary big" onClick={() => fileInput.current?.click()}>Choose .zip file</button>
            <button type="button" className="big" onClick={() => dirInput.current?.click()}>Choose folder</button>
          </div>
          <span className="dz-lock">
            <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M4.5 7V5a3.5 3.5 0 0 1 7 0v2M3.5 7h9v7h-9z" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" /></svg>
            Opened in this tab only. Your file is never uploaded.
          </span>
          {error && <p className="err dz-error" role="alert">{error}</p>}
          <button type="button" className="linklike" onClick={onDemo}>No file yet? Try it with sample data →</button>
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
