import { describe, expect, it } from 'vitest';
import { buildWalker } from '../orbit/coverage-run';
import { FEEDER_VISIBILITY_REQUIREMENT, jointFeederVisibility } from './feeder';

/**
 * Gate P5-3: one satellite must see the user point and the gateway at the same step. The
 * tests put the two ends at the same place, where the answer is the constellation's own
 * coverage, and far apart, where a bent-pipe path cannot exist.
 */

const constellation = buildWalker({
  totalSatellites: 264,
  planes: 12,
  phasing: 1,
  altitudeKm: 550,
  inclinationDeg: 53,
});

const base = {
  satellites: constellation,
  epochUnixSeconds: 1_797_000_000,
  spanS: 3_600,
  stepS: 60,
  minElevationDeg: 10,
};

describe('P5-3: joint visibility', () => {
  it('reaches the requirement when both ends are the same point under a dense constellation', () => {
    const visibility = jointFeederVisibility({
      ...base,
      userPoint: [8.6, 47.4],
      gatewayPoint: [8.6, 47.4],
    });
    expect(visibility.steps).toBe(60);
    expect(visibility.fraction).toBeGreaterThanOrEqual(FEEDER_VISIBILITY_REQUIREMENT);
    expect(visibility.meetsRequirement).toBe(true);
  });

  it('fails a bent-pipe path when the two ends are half a world apart', () => {
    const visibility = jointFeederVisibility({
      ...base,
      userPoint: [8.6, 47.4],
      gatewayPoint: [-150, -40],
    });
    expect(visibility.fraction).toBeLessThan(FEEDER_VISIBILITY_REQUIREMENT);
    expect(visibility.meetsRequirement).toBe(false);
  });

  it('counts the steps it examined', () => {
    const visibility = jointFeederVisibility({
      ...base,
      spanS: 600,
      stepS: 100,
      userPoint: [8.6, 47.4],
      gatewayPoint: [8.6, 47.4],
    });
    expect(visibility.steps).toBe(6);
    expect(visibility.jointlyVisibleSteps).toBeLessThanOrEqual(visibility.steps);
    expect(visibility.fraction).toBeCloseTo(visibility.jointlyVisibleSteps / 6, 12);
  });

  it('refuses a check it cannot perform', () => {
    expect(() =>
      jointFeederVisibility({ ...base, spanS: 0, userPoint: [0, 0], gatewayPoint: [0, 0] }),
    ).toThrow(/positive/);
    expect(() =>
      jointFeederVisibility({ ...base, satellites: [], userPoint: [0, 0], gatewayPoint: [0, 0] }),
    ).toThrow(/at least one satellite/);
  });
});
