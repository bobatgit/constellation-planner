/// <reference types="node" />
import { readFileSync } from 'node:fs';
import { describe, expect, test } from 'vitest';
import {
  TableChecksumError,
  TableFormatError,
  TableNotInManifestError,
  decodeTable,
  loadTable,
  parseManifest,
  sha256,
} from './index';

const TABLE_PATH = 'fixtures/tables/sample-table.bin';
const MANIFEST_PATH = 'fixtures/tables/manifest.json';

/**
 * Read the committed sample table.
 * @returns file bytes
 */
function tableBytes(): Uint8Array {
  return new Uint8Array(readFileSync(TABLE_PATH));
}

/**
 * Read the committed manifest.
 * @returns the parsed manifest
 */
function manifest() {
  return parseManifest(JSON.parse(readFileSync(MANIFEST_PATH, 'utf8')) as unknown);
}

describe('table pipeline @gate-P0', () => {
  test('SHA-256 matches the FIPS 180-4 vectors', () => {
    const encoder = new TextEncoder();
    expect(sha256(encoder.encode(''))).toBe('e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855');
    expect(sha256(encoder.encode('abc'))).toBe('ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
  });

  test('P0-5: the committed sample table loads and checks against the manifest', () => {
    const table = loadTable(tableBytes(), manifest());
    expect(table.header.id).toBe('sample.constants');
    expect(table.header.dtype).toBe('f64');
    expect(table.header.rows).toBe(4);
    expect(table.payload.byteLength).toBe(32);
    const view = new DataView(table.payload.buffer, table.payload.byteOffset, table.payload.byteLength);
    expect(view.getFloat64(0, true)).toBeCloseTo(6378.137, 6);
  });

  test('P0-5: one flipped payload byte is rejected', () => {
    const bytes = tableBytes();
    const last = bytes.length - 1;
    bytes[last] = (bytes[last] ?? 0) ^ 0xff;
    expect(() => decodeTable(bytes)).toThrow(TableChecksumError);
  });

  test('P0-5: a table missing from the manifest is rejected', () => {
    const empty = parseManifest({ schemaVersion: 1, tables: {} });
    expect(() => loadTable(tableBytes(), empty)).toThrow(TableNotInManifestError);
  });

  test('a file with the wrong magic is rejected', () => {
    const bytes = tableBytes();
    bytes[0] = 0x58;
    expect(() => decodeTable(bytes)).toThrow(TableFormatError);
  });

  test('a manifest entry with a different checksum is rejected', () => {
    const manifestValue = manifest();
    manifestValue.tables['sample.constants'] = {
      ...manifestValue.tables['sample.constants'],
      checksumSha256: '0'.repeat(64),
    } as (typeof manifestValue.tables)[string];
    expect(() => loadTable(tableBytes(), manifestValue)).toThrow(/manifest/i);
  });
});
