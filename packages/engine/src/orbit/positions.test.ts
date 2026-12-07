import { describe, expect, it } from 'vitest';
import { positionsAt } from './positions';

/**
 * W6.3's sampling: the positions both views draw. The assertions are the properties a viewer
 * depends on, not the propagator's own numbers, which Phase 2 already covers.
 */

const query = {
  planes: 6,
  perPlane: 11,
  altitudeKm: 550,
  inclinationDeg: 53,
  epochUnixSeconds: 1_797_000_000,
};

describe('positions at an instant', () => {
  it('returns one entry per satellite, in Walker order', () => {
    const positions = positionsAt({ ...query, offsetS: 0 });
    expect(positions).toHaveLength(66);
    expect(positions[0]?.id).toBe('S101');
    expect(positions[0]?.plane).toBe(0);
  });

  it('keeps every satellite inside its inclination band', () => {
    const positions = positionsAt({ ...query, offsetS: 1_234 });
    for (const position of positions) {
      expect(Math.abs(position.latDeg)).toBeLessThanOrEqual(query.inclinationDeg + 0.5);
    }
  });

  it('keeps longitudes in range and altitudes near the design value', () => {
    const positions = positionsAt({ ...query, offsetS: 3_600 });
    for (const position of positions) {
      expect(position.lonDeg).toBeGreaterThanOrEqual(-180);
      expect(position.lonDeg).toBeLessThanOrEqual(180);
      // A circular orbit holds its altitude to within the flattening of the Earth.
      expect(Math.abs(position.altitudeKm - query.altitudeKm)).toBeLessThan(25);
    }
  });

  it('moves the constellation as the clock moves', () => {
    const first = positionsAt({ ...query, offsetS: 0 });
    const second = positionsAt({ ...query, offsetS: 3_600 });
    // An hour is most of a low-orbit revolution, so the sub-points cannot be identical.
    expect(second[0]?.lonDeg).not.toBeCloseTo(first[0]?.lonDeg ?? 0, 3);
  });

  it('is deterministic for the same instant', () => {
    const first = JSON.stringify(positionsAt({ ...query, offsetS: 600 }));
    const second = JSON.stringify(positionsAt({ ...query, offsetS: 600 }));
    expect(first).toBe(second);
  });

  it('refuses a design with no satellites', () => {
    expect(() => positionsAt({ ...query, planes: 0, offsetS: 0 })).toThrow(/at least one plane/);
  });
});
