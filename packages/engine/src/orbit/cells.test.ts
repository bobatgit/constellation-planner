import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import {
  buildCellIndex,
  candidatesFor,
  collectCandidates,
  createCellWorkspace,
  directionToLatLon,
  fillCells,
  reachDegFor,
} from './cells';

/**
 * The cell index must never miss a satellite in reach, and must not repeat one.
 * Superset correctness is what the coverage run depends on, so it is tested
 * directly: every satellite within reach of the point appears in the candidate
 * list.
 */

const EARTH_RADIUS_KM = 6371.0088;

/**
 * A random direction on the unit sphere, scaled to a radius.
 * @param latDeg latitude in degrees
 * @param lonDeg longitude in degrees
 * @param radiusKm distance from the centre
 * @returns the position vector
 */
function directionAt(latDeg: number, lonDeg: number, radiusKm: number): [number, number, number] {
  const lat = (latDeg * Math.PI) / 180;
  const lon = (lonDeg * Math.PI) / 180;
  const horizontal = radiusKm * Math.cos(lat);
  return [horizontal * Math.cos(lon), horizontal * Math.sin(lon), radiusKm * Math.sin(lat)];
}

/**
 * Angular separation between two position vectors, in degrees.
 * @param a first vector
 * @param b second vector
 * @returns the angle in degrees
 */
function separation(a: readonly [number, number, number], b: readonly [number, number, number]): number {
  const dot = a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const lengths = Math.hypot(a[0], a[1], a[2]) * Math.hypot(b[0], b[1], b[2]);
  return Math.acos(Math.max(-1, Math.min(1, dot / lengths))) / (Math.PI / 180);
}

describe('cell index', () => {
  it('reads a direction back to its latitude and longitude', () => {
    const { latDeg, lonDeg } = directionToLatLon(directionAt(47.3769, 8.5417, 6921));
    expect(latDeg).toBeCloseTo(47.3769, 9);
    expect(lonDeg).toBeCloseTo(8.5417, 9);
  });

  it('keeps every satellite in reach, over 2,000 random cases', () => {
    fc.assert(
      fc.property(
        fc.double({ min: 300, max: 40_000, noNaN: true }),
        fc.double({ min: 0, max: 60, noNaN: true }),
        fc.double({ min: -89, max: 89, noNaN: true }),
        fc.double({ min: -179, max: 179, noNaN: true }),
        fc.array(fc.tuple(fc.double({ min: -89, max: 89, noNaN: true }), fc.double({ min: -179, max: 179, noNaN: true })), {
          minLength: 1,
          maxLength: 40,
        }),
        (altitudeKm, maskDeg, latDeg, lonDeg, satellites) => {
          const radius = EARTH_RADIUS_KM + altitudeKm;
          const positions = satellites.map(([lat, lon]) => directionAt(lat, lon, radius));
          const groundPoint = directionAt(latDeg, lonDeg, EARTH_RADIUS_KM);
          const reachDeg = reachDegFor(radius, maskDeg);
          const index = buildCellIndex(positions, reachDeg);
          const candidates = new Set(candidatesFor(index, groundPoint, reachDeg));

          for (let satelliteIndex = 0; satelliteIndex < positions.length; satelliteIndex += 1) {
            const satellite = positions[satelliteIndex] as [number, number, number];
            if (separation(satellite, groundPoint) <= reachDeg) {
              // Every satellite in reach must be offered as a candidate.
              expect(candidates.has(satelliteIndex), `satellite ${satelliteIndex}`).toBe(true);
            }
          }
          return true;
        },
      ),
      { numRuns: 2_000, seed: 20261206 },
    );
  });

  it('returns each candidate once', () => {
    const radius = 6921;
    const positions = Array.from({ length: 200 }, (_, index) =>
      directionAt(-80 + (160 * index) / 200, -180 + (360 * index) / 200, radius),
    );
    const reachDeg = reachDegFor(radius, 10);
    const index = buildCellIndex(positions, reachDeg);
    const candidates = candidatesFor(index, directionAt(10, 20, EARTH_RADIUS_KM), reachDeg);
    expect(new Set(candidates).size).toBe(candidates.length);
  });

  it('covers the whole row near a pole, where longitudes crowd together', () => {
    const radius = 6921;
    const positions = Array.from({ length: 36 }, (_, index) => directionAt(89, -180 + index * 10, radius));
    const reachDeg = reachDegFor(radius, 10);
    const index = buildCellIndex(positions, reachDeg);
    const candidates = candidatesFor(index, directionAt(89.5, 0, EARTH_RADIUS_KM), 30);
    expect(candidates.length).toBeGreaterThan(0);
    expect(new Set(candidates).size).toBe(candidates.length);
  });
});

describe('allocation-free workspace', () => {
  it('keeps every satellite in reach and never repeats one, over 1,000 cases', () => {
    fc.assert(
      fc.property(
        fc.double({ min: 300, max: 40_000, noNaN: true }),
        fc.double({ min: 0, max: 60, noNaN: true }),
        fc.double({ min: -89, max: 89, noNaN: true }),
        fc.double({ min: -179, max: 179, noNaN: true }),
        fc.array(
          fc.tuple(fc.double({ min: -89, max: 89, noNaN: true }), fc.double({ min: -179, max: 179, noNaN: true })),
          { minLength: 1, maxLength: 40 },
        ),
        (altitudeKm, maskDeg, latDeg, lonDeg, satellites) => {
          const radius = EARTH_RADIUS_KM + altitudeKm;
          const positions = satellites.map(([lat, lon]) => directionAt(lat, lon, radius));
          const groundPoint = directionAt(latDeg, lonDeg, EARTH_RADIUS_KM);
          const reachDeg = reachDegFor(radius, maskDeg);

          const workspace = createCellWorkspace(positions.length, reachDeg);
          fillCells(workspace, positions);
          const count = collectCandidates(workspace, groundPoint, reachDeg);
          const offered = new Set<number>();
          for (let index = 0; index < count; index += 1) {
            offered.add(workspace.buffer[index] as number);
          }
          expect(offered.size, 'no duplicates').toBe(count);

          for (let satelliteIndex = 0; satelliteIndex < positions.length; satelliteIndex += 1) {
            const satellite = positions[satelliteIndex] as [number, number, number];
            if (separation(satellite, groundPoint) <= reachDeg) {
              expect(offered.has(satelliteIndex), `satellite ${satelliteIndex}`).toBe(true);
            }
          }
          return true;
        },
      ),
      { numRuns: 1_000, seed: 20261206 },
    );
  });

  it('returns the same candidates as the allocating version', () => {
    const radius = 6921;
    const positions = Array.from({ length: 120 }, (_, index) =>
      directionAt(-85 + (170 * index) / 120, -180 + (360 * index) / 120, radius),
    );
    const reachDeg = reachDegFor(radius, 10);
    const index = buildCellIndex(positions, reachDeg);
    const workspace = createCellWorkspace(positions.length, reachDeg);
    fillCells(workspace, positions);

    for (const [lat, lon] of [
      [0, 0],
      [45, 90],
      [-60, -120],
      [88, 10],
    ] as const) {
      const groundPoint = directionAt(lat, lon, EARTH_RADIUS_KM);
      const allocating = new Set(candidatesFor(index, groundPoint, reachDeg));
      const count = collectCandidates(workspace, groundPoint, reachDeg);
      const reused = new Set<number>();
      for (let at = 0; at < count; at += 1) {
        reused.add(workspace.buffer[at] as number);
      }
      expect(reused).toEqual(allocating);
    }
  });
});
