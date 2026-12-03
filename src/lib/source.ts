/**
 * Turns whatever the user dropped (one or more .zip files, a folder, or loose
 * .json/.html files) into one flat list of paths we can read from.
 *
 * Everything here reads from files on the user's own disk via the File API.
 * No network is involved at any point.
 */
import { ZipFile } from './zip.ts';

export interface Source {
  /** Human label, e.g. "instagram-you-2026-12-01.zip" */
  label: string;
  /** Every readable path, posix style */
  members: string[];
  read(member: string): Promise<Uint8Array>;
}

/** We only ever need text files; photos and videos are skipped entirely. */
const USEFUL = /\.(json|html?)$/i;

export interface PickedFile {
  file: File;
  /** Path inside a dropped folder, if any */
  path: string;
}

export async function openSource(picked: PickedFile[]): Promise<Source> {
  const readers = new Map<string, () => Promise<Uint8Array>>();
  const labels: string[] = [];

  for (const { file, path } of picked) {
    if (/\.zip$/i.test(file.name)) {
      const zip = await ZipFile.open(file);
      labels.push(file.name);
      for (const name of zip.entries.keys()) {
        if (USEFUL.test(name)) readers.set(`${file.name}/${name}`, () => zip.read(name));
      }
    } else if (USEFUL.test(file.name)) {
      const p = path || file.name;
      readers.set(p, async () => new Uint8Array(await file.arrayBuffer()));
    }
  }

  const loose = picked.filter((p) => !/\.zip$/i.test(p.file.name));
  if (loose.length) {
    const top = loose[0].path.split('/')[0];
    labels.push(loose.length === 1 ? loose[0].file.name : (top && loose[0].path.includes('/') ? `${top}/` : `${loose.length} files`));
  }

  return {
    label: labels.join(' + ') || 'nothing',
    members: [...readers.keys()].sort(),
    read: (m) => {
      const r = readers.get(m);
      if (!r) throw new Error(`missing ${m}`);
      return r();
    },
  };
}

/* ── collecting files from <input> and drag-and-drop ─────────────── */

export function fromFileList(list: FileList | File[]): PickedFile[] {
  return [...list].map((file) => ({
    file,
    path: (file as File & { webkitRelativePath?: string }).webkitRelativePath || file.name,
  }));
}

/** Drag-and-drop can carry whole folders; walk them (skipping media). */
export async function fromDataTransfer(dt: DataTransfer): Promise<PickedFile[]> {
  const entries = [...dt.items]
    .map((it) => (it.kind === 'file' ? it.webkitGetAsEntry?.() : null))
    .filter((e): e is FileSystemEntry => !!e);
  if (!entries.length) return fromFileList(dt.files);

  const out: PickedFile[] = [];
  const walk = async (entry: FileSystemEntry, prefix: string): Promise<void> => {
    if (entry.isFile) {
      if (!/\.(zip|json|html?)$/i.test(entry.name)) return;
      const file = await new Promise<File>((res, rej) => (entry as FileSystemFileEntry).file(res, rej));
      out.push({ file, path: prefix + entry.name });
    } else if (entry.isDirectory) {
      const reader = (entry as FileSystemDirectoryEntry).createReader();
      // readEntries returns results in batches until it returns an empty one
      for (;;) {
        const batch = await new Promise<FileSystemEntry[]>((res, rej) => reader.readEntries(res, rej));
        if (!batch.length) break;
        for (const child of batch) await walk(child, `${prefix}${entry.name}/`);
      }
    }
  };
  for (const e of entries) await walk(e, '');
  return out;
}
