/**
 * A store-only zip writer, PRD section 12.2, work package W8.5.
 *
 * A KMZ is a zip archive containing `doc.kml` and its resources, and no zip writer existed, so the export
 * shipped a bare KML with a name that promised an archive. This writes the format by hand because it is
 * small and fixed: stored entries, a central directory and the end record, with CRC32 per entry. Nothing
 * here compresses, which keeps the bytes and the code auditable.
 */

/** One entry in the archive. */
export interface ZipEntry {
  /** Path inside the archive, for example `doc.kml`. */
  name: string;
  /** Its bytes. */
  data: Uint8Array;
}

/** The CRC32 table, built once. */
const CRC_TABLE: Uint32Array = (() => {
  const table = new Uint32Array(256);
  for (let index = 0; index < 256; index += 1) {
    let value = index;
    for (let bit = 0; bit < 8; bit += 1) {
      value = (value & 1) === 1 ? 0xedb88320 ^ (value >>> 1) : value >>> 1;
    }
    table[index] = value >>> 0;
  }
  return table;
})();

/**
 * CRC32 of a byte array, as zip defines it.
 * @param data the bytes
 * @returns the checksum
 */
export function crc32(data: Uint8Array): number {
  let crc = 0xffffffff;
  for (const byte of data) {
    crc = CRC_TABLE[(crc ^ byte) & 0xff]! ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

/** Encode text as UTF-8 without depending on a platform encoder. */
export function utf8(text: string): Uint8Array {
  const bytes: number[] = [];
  for (const character of text) {
    const code = character.codePointAt(0) ?? 0;
    if (code < 0x80) {
      bytes.push(code);
      continue;
    }
    if (code < 0x800) {
      bytes.push(0xc0 | (code >> 6), 0x80 | (code & 0x3f));
      continue;
    }
    if (code < 0x10000) {
      bytes.push(0xe0 | (code >> 12), 0x80 | ((code >> 6) & 0x3f), 0x80 | (code & 0x3f));
      continue;
    }
    bytes.push(0xf0 | (code >> 18), 0x80 | ((code >> 12) & 0x3f), 0x80 | ((code >> 6) & 0x3f), 0x80 | (code & 0x3f));
  }
  return new Uint8Array(bytes);
}

/** Write a little-endian 16-bit value into a buffer. */
function writeU16(target: number[], value: number): void {
  target.push(value & 0xff, (value >>> 8) & 0xff);
}

/** Write a little-endian 32-bit value into a buffer. */
function writeU32(target: number[], value: number): void {
  target.push(value & 0xff, (value >>> 8) & 0xff, (value >>> 16) & 0xff, (value >>> 24) & 0xff);
}

/**
 * Build a zip archive with stored entries.
 * @param entries the entries, in the order they should appear
 * @returns the archive bytes
 */
export function buildZip(entries: readonly ZipEntry[]): Uint8Array {
  if (entries.length === 0) {
    throw new Error('An archive needs at least one entry');
  }
  const body: number[] = [];
  const directory: number[] = [];
  let offset = 0;

  for (const entry of entries) {
    const name = utf8(entry.name);
    const crc = crc32(entry.data);
    const size = entry.data.length;

    writeU32(body, 0x04034b50); // local file header
    writeU16(body, 20); // version needed
    writeU16(body, 0x0800); // flags: UTF-8 names
    writeU16(body, 0); // method: stored
    writeU16(body, 0); // modification time
    writeU16(body, 0); // modification date
    writeU32(body, crc);
    writeU32(body, size); // compressed size
    writeU32(body, size); // uncompressed size
    writeU16(body, name.length);
    writeU16(body, 0); // extra field length
    body.push(...name);
    body.push(...entry.data);

    writeU32(directory, 0x02014b50); // central directory header
    writeU16(directory, 20); // version made by
    writeU16(directory, 20); // version needed
    writeU16(directory, 0x0800);
    writeU16(directory, 0);
    writeU16(directory, 0);
    writeU16(directory, 0);
    writeU32(directory, crc);
    writeU32(directory, size);
    writeU32(directory, size);
    writeU16(directory, name.length);
    writeU16(directory, 0); // extra
    writeU16(directory, 0); // comment
    writeU16(directory, 0); // disk number
    writeU16(directory, 0); // internal attributes
    writeU32(directory, 0); // external attributes
    writeU32(directory, offset);
    directory.push(...name);

    offset = body.length;
  }

  const centralStart = body.length;
  const end: number[] = [];
  writeU32(end, 0x06054b50); // end of central directory
  writeU16(end, 0);
  writeU16(end, 0);
  writeU16(end, entries.length);
  writeU16(end, entries.length);
  writeU32(end, directory.length);
  writeU32(end, centralStart);
  writeU16(end, 0);

  return new Uint8Array([...body, ...directory, ...end]);
}

/**
 * Read the entry names and sizes back out of an archive.
 *
 * A reader is here for the tests and for a caller that wants to check what it wrote: an archive nobody can
 * list is an archive nobody can verify.
 * @param archive the zip bytes
 * @returns one record per entry
 */
export function readZipDirectory(archive: Uint8Array): Array<{ name: string; crc: number; size: number }> {
  const view = new DataView(archive.buffer, archive.byteOffset, archive.byteLength);
  const entries: Array<{ name: string; crc: number; size: number }> = [];
  let offset = 0;
  while (offset + 4 <= archive.length) {
    const signature = view.getUint32(offset, true);
    if (signature !== 0x04034b50) {
      break;
    }
    const crc = view.getUint32(offset + 14, true);
    const size = view.getUint32(offset + 18, true);
    const nameLength = view.getUint16(offset + 26, true);
    const extraLength = view.getUint16(offset + 28, true);
    const name = decodeUtf8(archive.slice(offset + 30, offset + 30 + nameLength));
    entries.push({ name, crc, size });
    offset += 30 + nameLength + extraLength + size;
  }
  return entries;
}

/**
 * Decode UTF-8 bytes without an ambient decoder.
 * @param bytes the bytes
 * @returns the text
 */
export function decodeUtf8(bytes: Uint8Array): string {
  let text = '';
  let index = 0;
  while (index < bytes.length) {
    const first = bytes[index] as number;
    if (first < 0x80) {
      text += String.fromCodePoint(first);
      index += 1;
      continue;
    }
    if (first < 0xe0) {
      const second = bytes[index + 1] as number;
      text += String.fromCodePoint(((first & 0x1f) << 6) | (second & 0x3f));
      index += 2;
      continue;
    }
    if (first < 0xf0) {
      const second = bytes[index + 1] as number;
      const third = bytes[index + 2] as number;
      text += String.fromCodePoint(((first & 0x0f) << 12) | ((second & 0x3f) << 6) | (third & 0x3f));
      index += 3;
      continue;
    }
    const second = bytes[index + 1] as number;
    const third = bytes[index + 2] as number;
    const fourth = bytes[index + 3] as number;
    text += String.fromCodePoint(
      ((first & 0x07) << 18) | ((second & 0x3f) << 12) | ((third & 0x3f) << 6) | (fourth & 0x3f),
    );
    index += 4;
  }
  return text;
}
