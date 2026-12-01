// Minimal ZIP reader for local library archives: stored and deflated entries, no ZIP64 or encryption.
// Entries are decompressed on demand and each is limited by its declared size and CRC-32.
import { LibraryError } from '../project/libraries.js';

const maxEntries = 5000;
const utf8 = new TextDecoder();

const crcTable = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});

export function crc32(bytes) {
  let crc = 0xffffffff;
  for (const byte of bytes) crc = crcTable[(crc ^ byte) & 0xff] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

async function inflate(data, size) {
  const stream = new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
  const reader = stream.getReader();
  const output = new Uint8Array(size);
  let length = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      if (length + value.length > size) throw new LibraryError('libraryArchiveInvalid');
      output.set(value, length);
      length += value.length;
    }
  } catch (error) {
    reader.cancel().catch(() => {});
    if (error instanceof LibraryError) throw error;
    throw new LibraryError('libraryArchiveInvalid');
  }
  if (length !== size) throw new LibraryError('libraryArchiveInvalid');
  return output;
}

// Returns file entries ({path, size, read()}); directory entries are omitted.
export function listZip(bytes) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const invalid = () => new LibraryError('libraryArchiveInvalid');
  let end = -1;
  for (let offset = bytes.length - 22; offset >= Math.max(0, bytes.length - 22 - 0xffff); offset--) {
    if (view.getUint32(offset, true) === 0x06054b50) {
      end = offset;
      break;
    }
  }
  if (end < 0) throw invalid();
  const count = view.getUint16(end + 10, true);
  const directorySize = view.getUint32(end + 12, true);
  const directoryOffset = view.getUint32(end + 16, true);
  if (view.getUint16(end + 4, true) !== 0 || view.getUint16(end + 8, true) !== count ||
      count === 0xffff || directoryOffset === 0xffffffff || directoryOffset + directorySize > end) {
    throw new LibraryError('libraryArchiveUnsupported');
  }
  if (count > maxEntries) throw new LibraryError('libraryArchiveUnsupported');
  const entries = [];
  let offset = directoryOffset;
  for (let index = 0; index < count; index++) {
    if (offset + 46 > end || view.getUint32(offset, true) !== 0x02014b50) throw invalid();
    const flags = view.getUint16(offset + 8, true);
    const method = view.getUint16(offset + 10, true);
    const crc = view.getUint32(offset + 16, true);
    const compressedSize = view.getUint32(offset + 20, true);
    const size = view.getUint32(offset + 24, true);
    const nameLength = view.getUint16(offset + 28, true);
    const extraLength = view.getUint16(offset + 30, true);
    const commentLength = view.getUint16(offset + 32, true);
    const localOffset = view.getUint32(offset + 42, true);
    const path = utf8.decode(bytes.subarray(offset + 46, offset + 46 + nameLength));
    offset += 46 + nameLength + extraLength + commentLength;
    if (offset > end) throw invalid();
    if (path.endsWith('/')) continue;
    const supported = !(flags & 1) && (method === 0 || method === 8) &&
      compressedSize !== 0xffffffff && size !== 0xffffffff && localOffset !== 0xffffffff;
    entries.push({
      path,
      size,
      supported,
      async read() {
        if (!supported) throw new LibraryError('libraryArchiveUnsupported', [path]);
        if (localOffset + 30 > bytes.length || view.getUint32(localOffset, true) !== 0x04034b50) throw invalid();
        const start = localOffset + 30 + view.getUint16(localOffset + 26, true) + view.getUint16(localOffset + 28, true);
        if (start + compressedSize > bytes.length) throw invalid();
        const data = bytes.subarray(start, start + compressedSize);
        if (method === 0 && compressedSize !== size) throw invalid();
        const content = method === 0 ? data.slice() : await inflate(data, size);
        if (crc32(content) !== crc) throw invalid();
        return content;
      },
    });
  }
  return entries;
}
