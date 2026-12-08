import { describe, expect, it } from 'vitest';
import { runCoverageInverted } from './coverage-inverted';
import { buildWalker, elevationDeg, runCoverage, separationDeg } from './coverage-run';
import { raanForSubPointLon } from './propagate';

/**
 * Gate P2-6 and P2-7 groundwork: the coverage run counts what it should, a
 * never-visible point has a gap equal to the span, and the run is deterministic.
 */

// RAAN is inertial, so the geostationary satellite is placed over Greenwich
// through the Greenwich sidereal time at the epoch.
const GEO = { altitudeKm: 35_786, inclinationDeg: 0, raanDeg: raanForSubPointLon(0, 0), argLatDeg: 0 };
const EPOCH = 0;

const point = (lon: number, lat: number) => ({ lonLat: [lon, lat] as [number, number], exact: true });

describe('geometry helpers', () => {
  it('reads a satellite overhead as ninety degrees', () => {
    expect(elevationDeg([7000, 0, 0], [6371, 0, 0])).toBeCloseTo(90, 0);
  });

  it('reads a satellite on the horizon as near zero', () => {
    const elevation = elevationDeg([0, 7000, 0], [6371, 0, 0]);
    expect(elevation).toBeLessThan(10);
  });

  it('measures separation between directions', () => {
    expect(separationDeg([1, 0, 0], [1, 0, 0])).toBeCloseTo(0, 6);
    expect(separationDeg([1, 0, 0], [0, 1, 0])).toBeCloseTo(90, 6);
    expect(separationDeg([1, 0, 0], [-1, 0, 0])).toBeCloseTo(180, 6);
  });
});

describe('Walker construction @gate-P2', () => {
  it('splits 66 satellites into 6 planes of 11', () => {
    const walker = buildWalker({ totalSatellites: 66, planes: 6, phasing: 1, altitudeKm: 780, inclinationDeg: 86.4 });
    expect(walker).toHaveLength(66);
    expect(new Set(walker.map((satellite) => satellite.id)).size).toBe(66);
    expect(walker.filter((satellite) => satellite.plane === 0)).toHaveLength(11);
    expect(walker.at(-1)?.raanDeg).toBeCloseTo(300, 6);
  });

  it('refuses a split that is not whole', () => {
    expect(() =>
      buildWalker({ totalSatellites: 10, planes: 3, phasing: 1, altitudeKm: 550, inclinationDeg: 53 }),
    ).toThrow('cannot be split into 3 planes');
  });
});

describe('coverage run', () => {
  it('keeps a geostationary point covered for a day', () => {
    const summary = runCoverage({
      satellites: [{ ...GEO, id: 'G1', plane: 0, indexInPlane: 0 }],
      points: [point(0, 0)],
      epochUnixSeconds: EPOCH,
      spanS: 86_400,
      stepS: 120,
      minElevationDeg: 10,
    });
    expect(summary.points[0]?.coveredFraction).toBeGreaterThan(0.98);
    expect(summary.worstInView).toBe(1);
  });

  it('reports a full-span gap for a point an equatorial satellite never reaches', () => {
    const summary = runCoverage({
      satellites: [{ ...GEO, id: 'G1', plane: 0, indexInPlane: 0 }],
      points: [point(0, 80)],
      epochUnixSeconds: EPOCH,
      spanS: 86_400,
      stepS: 120,
      minElevationDeg: 10,
    });
    expect(summary.points[0]?.coveredFraction).toBe(0);
    expect(summary.points[0]?.maxGapS).toBe(86_400);
    expect(summary.worstGapS).toBe(86_400);
  });

  it('covers a polar point part of the day with one polar satellite', () => {
    const summary = runCoverage({
      satellites: [{ id: 'P1', plane: 0, indexInPlane: 0, altitudeKm: 780, inclinationDeg: 90, raanDeg: 0, argLatDeg: 0 }],
      points: [point(0, 85)],
      epochUnixSeconds: EPOCH,
      spanS: 86_400,
      stepS: 60,
      minElevationDeg: 5,
    });
    const coverage = summary.points[0];
    expect(coverage?.coveredFraction).toBeGreaterThan(0.05);
    expect(coverage?.coveredFraction).toBeLessThan(0.6);
    expect(coverage?.maxGapS).toBeLessThan(86_400);
    // The point is covered for part of the span only, so at some instant it has
    // nothing in view: the smallest in-view count is zero, by definition.
    expect(coverage?.minInView).toBe(0);
  });

  it.each(['band', 'cell'] as const)('agrees with brute force using the %s strategy', (strategy) => {
    const configurations = [
      {
        satellites: buildWalker({ totalSatellites: 24, planes: 4, phasing: 1, altitudeKm: 1200, inclinationDeg: 60 }),
        points: [point(8, 47), point(-70, -30), point(150, 70), point(0, 0)],
      },
      {
        // A polar constellation and points near the pole: the case where a
        // longitude window is widest and an index is easiest to get wrong.
        satellites: buildWalker({ totalSatellites: 12, planes: 3, phasing: 1, altitudeKm: 780, inclinationDeg: 90 }),
        points: [point(0, 85), point(179, -85), point(90, 89), point(-120, 60)],
      },
    ];

    for (const configuration of configurations) {
      const shared = {
        satellites: configuration.satellites,
        points: configuration.points,
        epochUnixSeconds: 1_797_000_000,
        spanS: 3_600,
        stepS: 120,
        minElevationDeg: 10,
      };
      const indexed = runCoverage({ ...shared, strategy });
      const brute = runCoverage({ ...shared, strategy: 'brute' });
      expect(JSON.stringify(indexed), strategy).toBe(JSON.stringify(brute));
    }
  });

  it('agrees with the inverted loop on every field', () => {
    const satellites = buildWalker({ totalSatellites: 24, planes: 4, phasing: 1, altitudeKm: 1200, inclinationDeg: 60 });
    const points = [point(8, 47), point(-70, -30), point(150, 70), point(0, 0)];
    const shared = {
      satellites,
      points,
      epochUnixSeconds: 1_797_000_000,
      spanS: 3_600,
      stepS: 120,
      minElevationDeg: 10,
    };
    const direct = runCoverage({ ...shared, strategy: 'brute' });
    const inverted = runCoverageInverted(shared);
    expect(JSON.stringify(inverted.points)).toBe(JSON.stringify(direct.points));
    expect(inverted.worstGapS).toBeCloseTo(direct.worstGapS, 9);
    expect(inverted.meanCoveredFraction).toBeCloseTo(direct.meanCoveredFraction, 9);
    expect(inverted.worstInView).toBe(direct.worstInView);
  });

  it('is deterministic', () => {
    const run = (): string =>
      JSON.stringify(
        runCoverage({
          satellites: buildWalker({ totalSatellites: 12, planes: 3, phasing: 1, altitudeKm: 1200, inclinationDeg: 60 }),
          points: [point(8, 47), point(-70, -30)],
          epochUnixSeconds: 1_797_000_000,
          spanS: 7_200,
          stepS: 60,
          minElevationDeg: 10,
        }),
      );
    expect(run()).toBe(run());
  });
});
