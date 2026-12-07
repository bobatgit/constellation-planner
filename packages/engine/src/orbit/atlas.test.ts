import { encodeTable } from '@cp/tables';
import { describe, expect, it } from 'vitest';
import { ATLAS_LAYOUT, decodeAtlas, encodeAtlas, latitudeBin, quantiseHalfAngle, type AtlasRow } from './atlas';

/**
 * Gate P2-8's runtime half: the atlas is a CBT1 table, lookup is an exact match
 * on a quantised key, and a missing key is a miss rather than an interpolation.
 */

const IDENTITY = { id: 'walker-atlas', version: '1.0.0', source: 'generated', generatorCommit: 'test' };

const ROWS: AtlasRow[] = [
  { totalSatellites: 66, planes: 6, inclinationDeg: 86.4, latitudeBinDeg: 80, nInView: 1, halfAngleDeg: 19.94 },
  { totalSatellites: 66, planes: 6, inclinationDeg: 86.4, latitudeBinDeg: 75, nInView: 1, halfAngleDeg: 19.94 },
  { totalSatellites: 24, planes: 3, inclinationDeg: 56, latitudeBinDeg: 45, nInView: 4, halfAngleDeg: 71.44 },
];

describe('quantisation', () => {
  it('stores half-angles to a hundredth of a degree', () => {
    expect(quantiseHalfAngle(19.9378)).toBeCloseTo(19.94, 9);
    expect(quantiseHalfAngle(71.4409)).toBeCloseTo(71.44, 9);
  });

  it('puts a latitude on its five degree bin', () => {
    expect(latitudeBin(47.4)).toBe(45);
    expect(latitudeBin(48.1)).toBe(50);
    expect(latitudeBin(-33.9)).toBe(-35);
  });
});

describe('atlas table', () => {
  it('round trips through CBT1 with its identity and layout', () => {
    const table = decodeAtlas(encodeAtlas(ROWS, IDENTITY));
    expect(table.header.id).toBe('walker-atlas');
    expect(table.header.version).toBe('1.0.0');
    expect(table.header.generatorCommit).toBe('test');
    expect(table.header.layout).toBe(ATLAS_LAYOUT);
    expect(table.rowCount).toBe(3);
  });

  it('returns the stored half-angle for an exact key', () => {
    const table = decodeAtlas(encodeAtlas(ROWS, IDENTITY));
    expect(
      table.lookup({ totalSatellites: 66, planes: 6, inclinationDeg: 86.4, latitudeBinDeg: 80, nInView: 1 }),
    ).toBeCloseTo(19.94, 9);
  });

  it('does not interpolate: a nearby key is a miss', () => {
    const table = decodeAtlas(encodeAtlas(ROWS, IDENTITY));
    expect(
      table.lookup({ totalSatellites: 65, planes: 6, inclinationDeg: 86.4, latitudeBinDeg: 80, nInView: 1 }),
    ).toBeUndefined();
    expect(
      table.lookup({ totalSatellites: 66, planes: 6, inclinationDeg: 86.4, latitudeBinDeg: 78, nInView: 1 }),
    ).toBeUndefined();
  });

  it('refuses a table with a different layout', () => {
    // A valid CBT1 table whose header claims another layout must be rejected.
    const payload = new Uint8Array(new Float64Array([1, 2, 3, 4]).buffer);
    const bytes = encodeTable(
      {
        id: 'walker-atlas',
        version: '1.0.0',
        source: 'generated',
        generatorCommit: 'test',
        rows: 1,
        dtype: 'f64',
        layout: 'f64[4]:a,b,c,d',
      },
      payload,
    );
    expect(() => decodeAtlas(bytes)).toThrow('Atlas layout');
  });
});
