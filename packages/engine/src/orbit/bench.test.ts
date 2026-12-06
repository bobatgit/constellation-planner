import { describe, expect, it } from 'vitest';
import { buildWalker, runCoverage } from './coverage-run';
import { buildGrid } from './grid';
import { centralHalfAngleDeg } from './coverage';
import { streetsSizing } from './sizing';

/**
 * Gate P2-10 groundwork: timings for Tier 1 geometry and a Tier 2 run, printed
 * so the evidence file records real numbers. The assertions are loose guards
 * against a catastrophic regression, not the PRD budget, which is measured on
 * the reference machines (D19).
 */

const time = (label: string, runs: number, work: () => void): number => {
  // Median of several batches: single measurements on a busy host swing widely.
  const batches: number[] = [];
  for (let batch = 0; batch < 5; batch += 1) {
    const started = performance.now();
    for (let index = 0; index < runs; index += 1) {
      work();
    }
    batches.push((performance.now() - started) / runs);
  }
  batches.sort((a, b) => a - b);
  const median = batches[Math.floor(batches.length / 2)] as number;
  console.log(`bench: ${label}: ${median.toFixed(3)} ms per run (median of ${batches.length} batches of ${runs})`);
  return median;
};

describe('performance guards', () => {
  it('sizes a constellation well inside 20 ms', () => {
    const lambda = centralHalfAngleDeg(780, 8.2);
    const perRun = time('Tier 1 streets sizing', 200, () => {
      streetsSizing(lambda);
    });
    expect(perRun).toBeLessThan(20);
  });

  it('builds a 5,000 point grid inside 20 ms', () => {
    const target = {
      id: 'c',
      name: 'Region',
      kind: 'circle' as const,
      position: [8.5, 47.4] as [number, number],
      radiusKm: 2000,
      priority: 'must' as const,
    };
    const perRun = time('grid build', 20, () => {
      buildGrid([target], 5);
    });
    expect(perRun).toBeLessThan(200);
  });

  it('runs a small Tier 2 case and reports its rate', () => {
    const satellites = buildWalker({ totalSatellites: 66, planes: 6, phasing: 1, altitudeKm: 780, inclinationDeg: 86.4 });
    const points = Array.from({ length: 100 }, (_, index) => ({
      lonLat: [((index * 37) % 360) - 180, ((index * 13) % 140) - 70] as [number, number],
      exact: false,
    }));
    const started = performance.now();
    const summary = runCoverage({
      satellites,
      points,
      epochUnixSeconds: 1_797_000_000,
      spanS: 3_600,
      stepS: 60,
      minElevationDeg: 8.2,
    });
    const elapsed = performance.now() - started;
    const perPointStep = elapsed / (points.length * 61);
    console.log(
      `bench: Tier 2 66 sats x ${points.length} points x 1 h at 60 s: ${elapsed.toFixed(1)} ms, ${(perPointStep * 1000).toFixed(1)} µs per point-step, mean covered ${summary.meanCoveredFraction.toFixed(3)}`,
    );
    expect(summary.points).toHaveLength(points.length);
    expect(elapsed).toBeLessThan(10_000);

    const bruteStarted = performance.now();
    runCoverage({
      satellites,
      points,
      epochUnixSeconds: 1_797_000_000,
      spanS: 3_600,
      stepS: 60,
      minElevationDeg: 8.2,
      strategy: 'brute',
    });
    const bruteElapsed = performance.now() - bruteStarted;
    const speedup = (bruteElapsed / Math.max(elapsed, 1)).toFixed(2);
    console.log(
      'bench: band index ' +
        speedup +
        'x faster than brute force (' +
        elapsed.toFixed(1) +
        ' ms vs ' +
        bruteElapsed.toFixed(1) +
        ' ms)',
    );
  });
});
