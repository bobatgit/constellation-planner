import { describe, expect, it } from 'vitest';
import { buildZip, crc32, decodeUtf8, readZipDirectory, utf8 } from './zip';

/**
 * W8.5's missing half: a KMZ is a zip archive. The writer is checked against the one published CRC32 vector
 * and against its own directory reader, so an archive that opens in a tool can be listed here.
 */

describe('CRC32', () => {
  it('matches the published vector for "123456789"', () => {
    expect(crc32(utf8('123456789'))).toBe(0xcbf43926);
  });

  it('is zero for no bytes', () => {
    expect(crc32(new Uint8Array())).toBe(0);
  });
});

describe('UTF-8', () => {
  it('round-trips text through its bytes', () => {
    const text = 'Constellation Zürich — 星座';
    expect(decodeUtf8(utf8(text))).toBe(text);
  });
});

describe('an archive', () => {
  const kml = '<kml><Document><name>Design</name></Document></kml>';
  const archive = buildZip([
    { name: 'doc.kml', data: utf8(kml) },
    { name: 'images/legend.png', data: new Uint8Array([1, 2, 3, 4]) },
  ]);

  it('starts with a local file header and ends with the central directory record', () => {
    expect([...archive.slice(0, 4)]).toEqual([0x50, 0x4b, 0x03, 0x04]);
    const end = archive.slice(-22);
    expect([...end.slice(0, 4)]).toEqual([0x50, 0x4b, 0x05, 0x06]);
  });

  it('lists its entries with their sizes and checksums', () => {
    const entries = readZipDirectory(archive);
    expect(entries.map((entry) => entry.name)).toEqual(['doc.kml', 'images/legend.png']);
    expect(entries[0]?.size).toBe(utf8(kml).length);
    expect(entries[0]?.crc).toBe(crc32(utf8(kml)));
  });

  it('refuses an empty archive rather than writing a file no tool opens', () => {
    expect(() => buildZip([])).toThrow(/at least one/);
  });

  it('carries a non-ASCII entry name', () => {
    const named = buildZip([{ name: 'café/doc.kml', data: utf8(kml) }]);
    expect(readZipDirectory(named)[0]?.name).toBe('café/doc.kml');
  });
});
