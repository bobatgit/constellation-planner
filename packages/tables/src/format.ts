import { sha256 } from './sha256';

/**
 * CBT1 table container, decision D5.
 *
 *   offset 0    char[4]  magic "CBT1"
 *   offset 4    u32 LE   header length N
 *   offset 8    u32 LE   format version
 *   offset 12   bytes    JSON header, UTF-8, length N
 *   offset 12+N bytes    flat little-endian payload
 */

export const TABLE_MAGIC = 'CBT1';
export const TABLE_FORMAT_VERSION = 1;

const MAGIC_BYTES = [0x43, 0x42, 0x54, 0x31];
const HEADER_OFFSET = 12;

/** Column storage type of the payload. */
export type TableDtype = 'f32' | 'f64' | 'i32' | 'u32';

/** Header stored in front of the payload. */
export interface TableHeader {
  id: string;
  version: string;
  source: string;
  generatorCommit: string;
  checksumSha256: string;
  rows: number;
  dtype: TableDtype;
  layout: string;
}

/** A table file in memory. */
export interface TableFile {
  header: TableHeader;
  payload: Uint8Array;
}

/** The bytes are not a CBT1 table. */
export class TableFormatError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'TableFormatError';
  }
}

/** The payload does not match its recorded checksum. */
export class TableChecksumError extends Error {
  constructor(expected: string, actual: string) {
    super(`Table payload checksum ${actual} does not match the recorded ${expected}`);
    this.name = 'TableChecksumError';
  }
}

/**
 * Serialise a table, computing the payload checksum.
 * @param header header fields other than the checksum
 * @param payload flat little-endian payload
 * @returns the file bytes
 */
export function encodeTable(header: Omit<TableHeader, 'checksumSha256'>, payload: Uint8Array): Uint8Array {
  const complete: TableHeader = { ...header, checksumSha256: sha256(payload) };
  const headerBytes = new TextEncoder().encode(JSON.stringify(complete));
  const out = new Uint8Array(HEADER_OFFSET + headerBytes.length + payload.length);
  out.set(MAGIC_BYTES, 0);
  const view = new DataView(out.buffer);
  view.setUint32(4, headerBytes.length, true);
  view.setUint32(8, TABLE_FORMAT_VERSION, true);
  out.set(headerBytes, HEADER_OFFSET);
  out.set(payload, HEADER_OFFSET + headerBytes.length);
  return out;
}

/**
 * Parse a table file and verify its checksum.
 * @param bytes the file bytes
 * @returns header and payload
 */
export function decodeTable(bytes: Uint8Array): TableFile {
  if (bytes.length < HEADER_OFFSET) {
    throw new TableFormatError(`Table file is ${bytes.length} bytes, too short for a header`);
  }
  for (let index = 0; index < MAGIC_BYTES.length; index += 1) {
    if (bytes[index] !== MAGIC_BYTES[index]) {
      throw new TableFormatError(`Table file does not start with ${TABLE_MAGIC}`);
    }
  }

  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const headerLength = view.getUint32(4, true);
  const formatVersion = view.getUint32(8, true);
  if (formatVersion !== TABLE_FORMAT_VERSION) {
    throw new TableFormatError(`Table format version ${formatVersion} is not ${TABLE_FORMAT_VERSION}`);
  }
  if (HEADER_OFFSET + headerLength > bytes.length) {
    throw new TableFormatError('Table header length runs past the end of the file');
  }

  const headerText = new TextDecoder().decode(bytes.subarray(HEADER_OFFSET, HEADER_OFFSET + headerLength));
  let header: TableHeader;
  try {
    header = JSON.parse(headerText) as TableHeader;
  } catch (error) {
    throw new TableFormatError(`Table header is not valid JSON: ${String(error)}`);
  }

  const payload = bytes.subarray(HEADER_OFFSET + headerLength);
  const actual = sha256(payload);
  if (actual !== header.checksumSha256) {
    throw new TableChecksumError(header.checksumSha256, actual);
  }
  return { header, payload };
}
