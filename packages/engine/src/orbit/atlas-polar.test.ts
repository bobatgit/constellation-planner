import { describe, expect, it } from 'vitest';
import { cheapestSplit, polarRows, splitsFor } from './atlas-polar';
import { lambdaForStreets } from './sizing';

/**
 * The polar atlas rows come from the streets criterion, so they are right by
 * construction. These tests check the construction: whole splits only, the
 * cheapest split chosen, and every row consistent with the criterion.
 */

describe('splits', () => {
  it('lists only whole splits with at least two planes of three', () => {
    expect(splitsFor(66)).toEqual([
      { planes: 2, perPlane: 33 },
      { planes: 3, perPlane: 22 },
      { planes: 6, perPlane: 11 },
      { planes: 11, perPlane: 6 },
      { planes: 22, perPlane: 3 },
    ]);
    expect(splitsFor(24).every((split) => 24 % split.planes === 0)).toBe(true);
  });

  it('picks the split needing the least half-angle', () => {
    const split = cheapestSplit(66);
    expect(split).toBeDefined();
    const lambda = lambdaForStreets(split?.perPlane as number, split?.planes as number);
    for (const other of splitsFor(66)) {
      expect(lambda).toBeLessThanOrEqual(lambdaForStreets(other.perPlane, other.planes) + 1e-9);
    }
  });
});

describe('polar rows', () => {
  const rows = polarRows([24, 66, 96], 86, [45, 60, 75]);

  it('makes one row per total and bin', () => {
    expect(rows).toHaveLength(9);
    expect(new Set(rows.map((row) => row.latitudeBinDeg))).toEqual(new Set([45, 60, 75]));
  });

  it('keeps every row consistent with the criterion', () => {
    for (const row of rows) {
      const perPlane = row.totalSatellites / row.planes;
      const lambda = lambdaForStreets(perPlane, row.planes);
      // The stored value is quantised upwards by at most one hundredth.
      expect(row.halfAngleDeg).toBeGreaterThanOrEqual(lambda - 0.006);
      expect(row.halfAngleDeg).toBeLessThanOrEqual(lambda + 0.006);
    }
  });

  it('needs a smaller half-angle for more satellites', () => {
    const byTotal = new Map<number, number>();
    for (const row of rows) {
      byTotal.set(row.totalSatellites, row.halfAngleDeg);
    }
    expect(byTotal.get(96) as number).toBeLessThan(byTotal.get(66) as number);
    expect(byTotal.get(66) as number).toBeLessThan(byTotal.get(24) as number);
  });
});
