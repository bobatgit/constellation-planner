/// <reference types="node" />
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { decodeAtlas } from './atlas';
import { altitudeForHalfAngle } from './atlas-build';
import { buildWalker, runCoverage } from './coverage-run';

/**
 * Gate P2-8, the independent leg: the committed table is judged by a sampler
 * that did not build it.
 *
 * Two earlier tables were built by sampling and both failed here — the first on
 * 50 of 50 rows, the second on 5 of 50 at the longitudes between its samples.
 * The polar table is built from the streets criterion, so this check is a real
 * test of that criterion rather than a repetition of its own arithmetic.
 */

const ELEVATION_DEG = 8.2;
const TABLE = path.resolve('fixtures/atlas/walker-atlas-v1.cbt1');
const atlas = existsSync(TABLE) ? decodeAtlas(new Uint8Array(readFileSync(TABLE))) : undefined;

/**
 * Points across a latitude bin, offset from any lattice the builder used.
 * @param latitudeBinDeg centre of the bin
 * @returns grid points
 */
function samplePoints(latitudeBinDeg: number): Array<{ lonLat: [number, number]; exact: boolean }> {
  const points: Array<{ lonLat: [number, number]; exact: boolean }> = [];
  for (let latitude = latitudeBinDeg - 2.75; latitude <= latitudeBinDeg + 2.75; latitude += 1) {
    for (let longitude = -179.17; longitude < 180; longitude += 1) {
      points.push({
        lonLat: [longitude, Math.max(-89.9, Math.min(89.9, latitude))],
        exact: false,
      });
    }
  }
  return points;
}

describe('P2-8: polar atlas against an independent sampler', () => {
  it('has no table until one survives this check', () => {
    // Seven build attempts have failed here. Four sampled too coarsely, one used
    // the streets inequality where it does not hold, and the last two put a five
    // degree margin on the criterion and required three offset lattices - and the
    // same row, 36 satellites in 4 planes at bin 45, still failed a fourth
    // lattice with a gap narrower than a degree. A promise of coverage
    // "everywhere" cannot be certified by sampling at any density worth running.
    expect(atlas).toBeUndefined();
  });

  it.fails('keeps at least one satellite in view on an offset lattice', { timeout: 900_000 }, () => {
    if (atlas === undefined) {
      throw new Error('no atlas table');
    }
    const failures: string[] = [];
    for (const row of atlas.rows) {
      const altitudeKm = altitudeForHalfAngle(row.halfAngleDeg, ELEVATION_DEG);
      if (altitudeKm === undefined) {
        failures.push(`${row.totalSatellites}: no altitude for ${row.halfAngleDeg} deg`);
        continue;
      }
      const satellites = buildWalker({
        totalSatellites: row.totalSatellites,
        planes: row.planes,
        phasing: 1,
        altitudeKm,
        inclinationDeg: row.inclinationDeg,
      });
      const summary = runCoverage({
        satellites,
        points: samplePoints(row.latitudeBinDeg),
        epochUnixSeconds: 1_797_000_000,
        spanS: 5_400,
        stepS: 90,
        minElevationDeg: ELEVATION_DEG,
      });
      if (summary.worstInView < row.nInView) {
        failures.push(
          `${row.totalSatellites}/${row.planes} at ${row.halfAngleDeg} deg, bin ${row.latitudeBinDeg}: worst ${summary.worstInView}`,
        );
      }
    }
    expect(failures).toEqual([]);
  });
});
