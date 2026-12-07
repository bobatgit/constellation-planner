import { describe, expect, it } from 'vitest';
import { tradeoffRows } from './tradeoff';

/**
 * The trade-off table shows every candidate and marks the chosen one, PRD 3.9.
 */

const result = {
  recommendedId: 'LEO-550-53',
  candidates: [
    {
      id: 'LEO-550-53',
      orbitClass: 'LEO' as const,
      altitudeKm: 550,
      inclinationDeg: 53,
      planes: 6,
      perPlane: 11,
      totalSatellites: 66,
      binding: 'coverage' as const,
    },
    {
      id: 'MEO-10355-50',
      orbitClass: 'MEO' as const,
      altitudeKm: 10355,
      inclinationDeg: 50,
      planes: 3,
      perPlane: 4,
      totalSatellites: 12,
      binding: 'capacity' as const,
    },
  ],
};

describe('trade-off rows', () => {
  it('shows one row per candidate', () => {
    expect(tradeoffRows(result)).toHaveLength(2);
  });

  it('marks only the recommended design', () => {
    const rows = tradeoffRows(result);
    expect(rows.filter((row) => row.selected).map((row) => row.id)).toEqual(['LEO-550-53']);
  });

  it('states the design and the count a reader compares', () => {
    const [first] = tradeoffRows(result);
    expect(first?.headline).toBe('LEO 550 km, 53°');
    expect(first?.satellites).toBe('6 × 11 = 66');
  });

  it('returns nothing when the solver offers nothing', () => {
    expect(tradeoffRows({ recommendedId: '', candidates: [] })).toEqual([]);
  });
});
