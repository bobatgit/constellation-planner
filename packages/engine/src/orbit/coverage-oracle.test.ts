/// <reference types="node" />
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { buildWalker, runCoverage } from './coverage-run';

/**
 * Gate P2-6: coverage statistics within the PRD tolerances of an independent
 * implementation over ten scenarios.
 *
 * The oracle reimplements the same closed-form model in Python, so this checks
 * the evaluation machinery — grid handling, elevation, gap counting — and not
 * the propagation model, which P2-5 covers.
 */

interface OraclePoint {
  lon: number;
  lat: number;
  coveredFraction: number;
  maxGapS: number;
}

interface OracleCase {
  name: string;
  altitudeKm: number;
  inclinationDeg: number;
  planes: number;
  perPlane: number;
  phasing: number;
  minElevationDeg: number;
  points: Array<{ lon: number; lat: number }>;
  results: OraclePoint[];
}

const oracle = JSON.parse(
  readFileSync(path.resolve('fixtures/geometry/coverage-oracle.json'), 'utf8'),
) as { cases: OracleCase[]; stepS: number; spanS: number; epochUnixSeconds: number };

describe('P2-6: coverage statistics against the oracle', () => {
  it('runs ten scenarios', () => {
    expect(oracle.cases).toHaveLength(10);
  });

  it.each(oracle.cases.map((item) => [item.name, item]))(
    'matches the oracle for %s',
    { timeout: 600_000 },
    (_name, item) => {
      const scenario = item as OracleCase;
      const satellites = buildWalker({
        totalSatellites: scenario.planes * scenario.perPlane,
        planes: scenario.planes,
        phasing: scenario.phasing,
        altitudeKm: scenario.altitudeKm,
        inclinationDeg: scenario.inclinationDeg,
      });
      const summary = runCoverage({
        satellites,
        points: scenario.points.map((point) => ({ lonLat: [point.lon, point.lat] as [number, number], exact: false })),
        epochUnixSeconds: oracle.epochUnixSeconds,
        spanS: oracle.spanS,
        stepS: oracle.stepS,
        minElevationDeg: scenario.minElevationDeg,
      });

      const gapToleranceS = Math.max(30, 0.02 * oracle.spanS);
      scenario.results.forEach((expected, index) => {
        const actual = summary.points[index];
        expect(actual, `${scenario.name} point ${index}`).toBeDefined();
        expect(
          Math.abs((actual as { maxGapS: number }).maxGapS - expected.maxGapS),
          `${scenario.name} point ${index} max gap`,
        ).toBeLessThanOrEqual(gapToleranceS);
        expect(
          Math.abs((actual as { coveredFraction: number }).coveredFraction - expected.coveredFraction),
          `${scenario.name} point ${index} covered fraction`,
        ).toBeLessThanOrEqual(0.005);
      });
    },
  );
});
