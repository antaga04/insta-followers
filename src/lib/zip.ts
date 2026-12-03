/**
 * A minimal, read-only ZIP reader that runs entirely in the browser.
 *
 * Why not a library? Two reasons:
 *  1. Auditability - this file is everything that touches your .zip. No
 *     third-party code, nothing hidden, ~150 lines you can read.
 *  2. Memory - Instagram exports that include messages can be several GB of
 *     photos and videos. This reader jumps straight to the zip's table of
 *     contents and only ever reads (and decompresses) the small .json/.html
 *     files we ask for. Media files are never read.
 *
 * Decompression uses the browser's built-in DecompressionStream. Nothing is
 * uploaded: Blob.slice() reads bytes from the file on your own disk.
 */

export interface ZipEntry {
  name: string;
  method: number; // 0 = stored, 8 = deflate
  compressedSize: number;
  size: number;
  localHeaderOffset: number;
  encrypted: boolean;
}

const SIG_EOCD = 0x06054b50;
const SIG_ZIP64_LOCATOR = 0x07064b50;
const SIG_ZIP64_EOCD = 0x06064b50;
const SIG_CENTRAL = 0x02014b50;
const SIG_LOCAL = 0x04034b50;

async function bytes(blob: Blob, start: number, end: number): Promise<DataView> {
  const buf = await blob.slice(start, end).arrayBuffer();
  return new DataView(buf);
}

function u64(view: DataView, at: number): number {
  // Safe up to 2^53 bytes, which is a few petabytes - fine for exports.
  return Number(view.getBigUint64(at, true));
}

const utf8 = new TextDecoder('utf-8');

export type ZipErrorCode = 'not-zip' | 'damaged' | 'encrypted' | 'unsupported';
export class ZipError extends Error {
  readonly code: ZipErrorCode;
  constructor(code: ZipErrorCode, detail = '') { super(`${code}${detail ? `: ${detail}` : ''}`); this.code = code; }
}

export class ZipFile {
  readonly blob: Blob;
  readonly entries: Map<string, ZipEntry>;

  private constructor(blob: Blob, entries: Map<string, ZipEntry>) {
    this.blob = blob;
    this.entries = entries;
  }

  static async open(blob: Blob): Promise<ZipFile> {
    // The "end of central directory" record sits in the last 22 bytes,
    // followed by an optional comment of up to 64 KB.
    const tailLen = Math.min(blob.size, 22 + 0xffff + 20);
    const tailStart = blob.size - tailLen;
    const tail = await bytes(blob, tailStart, blob.size);

    let eocd = -1;
    for (let i = tail.byteLength - 22; i >= 0; i--) {
      if (tail.getUint32(i, true) === SIG_EOCD) { eocd = i; break; }
    }
    if (eocd < 0) throw new ZipError('not-zip');

    let count = tail.getUint16(eocd + 10, true);
    let cdSize = tail.getUint32(eocd + 12, true);
    let cdOffset = tail.getUint32(eocd + 16, true);

    // ZIP64: big archives (> 4 GB or > 65535 files) store the real values elsewhere.
    if (count === 0xffff || cdSize === 0xffffffff || cdOffset === 0xffffffff) {
      const loc = eocd - 20;
      if (loc >= 0 && tail.getUint32(loc, true) === SIG_ZIP64_LOCATOR) {
        const z64Offset = u64(tail, loc + 8);
        const z64 = await bytes(blob, z64Offset, z64Offset + 56);
        if (z64.getUint32(0, true) !== SIG_ZIP64_EOCD) throw new ZipError('damaged', 'zip64');
        count = u64(z64, 32);
        cdSize = u64(z64, 40);
        cdOffset = u64(z64, 48);
      }
    }

    const cd = await bytes(blob, cdOffset, cdOffset + cdSize);
    const entries = new Map<string, ZipEntry>();
    let p = 0;
    for (let n = 0; n < count && p + 46 <= cd.byteLength; n++) {
      if (cd.getUint32(p, true) !== SIG_CENTRAL) break;
      const flags = cd.getUint16(p + 8, true);
      const method = cd.getUint16(p + 10, true);
      let compressedSize = cd.getUint32(p + 20, true);
      let size = cd.getUint32(p + 24, true);
      const nameLen = cd.getUint16(p + 28, true);
      const extraLen = cd.getUint16(p + 30, true);
      const commentLen = cd.getUint16(p + 32, true);
      let localHeaderOffset = cd.getUint32(p + 42, true);
      const name = utf8.decode(new Uint8Array(cd.buffer, cd.byteOffset + p + 46, nameLen));

      // ZIP64 extra field carries the 64-bit values that overflowed.
      let e = p + 46 + nameLen;
      const extraEnd = e + extraLen;
      while (e + 4 <= extraEnd) {
        const id = cd.getUint16(e, true);
        const len = cd.getUint16(e + 2, true);
        if (id === 0x0001) {
          let q = e + 4;
          if (size === 0xffffffff) { size = u64(cd, q); q += 8; }
          if (compressedSize === 0xffffffff) { compressedSize = u64(cd, q); q += 8; }
          if (localHeaderOffset === 0xffffffff) { localHeaderOffset = u64(cd, q); }
        }
        e += 4 + len;
      }

      if (!name.endsWith('/')) {
        entries.set(name, { name, method, compressedSize, size, localHeaderOffset, encrypted: (flags & 1) === 1 });
      }
      p = extraEnd + commentLen;
    }
    return new ZipFile(blob, entries);
  }

  /** Decompress one file from the archive. */
  async read(name: string): Promise<Uint8Array> {
    const entry = this.entries.get(name);
    if (!entry) throw new Error(`not in zip: ${name}`);
    if (entry.encrypted) throw new ZipError('encrypted');

    const local = await bytes(this.blob, entry.localHeaderOffset, entry.localHeaderOffset + 30);
    if (local.getUint32(0, true) !== SIG_LOCAL) throw new ZipError('damaged', name);
    const dataStart = entry.localHeaderOffset + 30 + local.getUint16(26, true) + local.getUint16(28, true);
    const raw = this.blob.slice(dataStart, dataStart + entry.compressedSize);

    if (entry.method === 0) return new Uint8Array(await raw.arrayBuffer());
    if (entry.method !== 8) throw new ZipError('unsupported', `method ${entry.method} in ${name}`);
    const stream = raw.stream().pipeThrough(new DecompressionStream('deflate-raw'));
    return new Uint8Array(await new Response(stream).arrayBuffer());
  }
}
