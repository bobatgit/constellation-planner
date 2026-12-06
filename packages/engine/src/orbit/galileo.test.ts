import type { Target } from '@cp/schema';
import { describe, expect, it } from 'vitest';
import { buildWalker, runCoverage } from './coverage-run';
import { buildGrid } from './grid';

/**
 * Gate P2-7: a Galileo-like Walker 24/3/1 at 23,222 km and 56 degrees shows at
 * least four satellites in view everywhere at a 10 degree elevation mask.
 *
 * The check samples a global grid over a six hour window at 300 s, which covers
 * the constellation's geometry without costing minutes in CI. The window and
 * step are recorded here so the claim matches what ran.
 */

const WORLD: Target = {
  id: 'w',
  name: 'World',
  kind: 'region',
  regionCode: 'WLD',
  priority: 'must',
};

const SATELLITES = buildWalker({
  totalSatellites: 24,
  planes: 3,
  phasing: 1,
  altitudeKm: 23_222,
  inclinationDeg: 56,
});

const GRID = buildGrid([WORLD], 20);

describe('P2-7: Galileo-like coverage', () => {
  it('builds a global grid of the expected size', () => {
    expect(GRID.points.length).toBeGreaterThan(1_000);
    expect(GRID.points.length).toBeLessThanOrEqual(5_000);
  });

  it('keeps at least four satellites in view everywhere', { timeout: 180_000 }, () => {
    const started = performance.now();
    const summary = runCoverage({
      satellites: SATELLITES,
      points: GRID.points,
      epochUnixSeconds: 1_797_000_000,
      spanS: 6 * 3_600,
      stepS: 300,
      minElevationDeg: 10,
    });
    const elapsed = performance.now() - started;
    console.log(
      'P2-7: ' +
        GRID.points.length +
        ' points over 6 h at 300 s took ' +
        elapsed.toFixed(0) +
        ' ms; worst in view ' +
        summary.worstInView +
        '; mean covered ' +
        summary.meanCoveredFraction.toFixed(4),
    );

    expect(summary.points).toHaveLength(GRID.points.length);
    expect(summary.worstInView).toBeGreaterThanOrEqual(4);
    expect(summary.meanCoveredFraction).toBeCloseTo(1, 2);
  });
});
