/// <reference types="node" />
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { decodeAtlas } from './atlas';
import { altitudeForHalfAngle } from './atlas-build';
import { buildWalker, runCoverage } from './coverage-run';

/**
 * Gate P2-8, second leg: the committed atlas is checked against a sampler that
 * did not build it.
 *
 * The builder evaluates each row on 12 points and four instants. This checks the
 * first fifty rows on 60 points over an hour at a two minute step, which is a
 * different grid, a different window and a different step. It is still the same
 * propagator, so it is an independent sampler rather than independent physics.
 */

const ELEVATION_DEG = 8.2;

const TABLE = path.resolve('fixtures/atlas/walker-atlas-v1.cbt1');
const atlas = existsSync(TABLE) ? decodeAtlas(new Uint8Array(readFileSync(TABLE))) : undefined;

/**
 * A denser sample of one latitude bin.
 * @param latitudeBinDeg centre of the bin
 * @returns grid points
 */
function densePoints(latitudeBinDeg: number): Array<{ lonLat: [number, number]; exact: boolean }> {
  const points: Array<{ lonLat: [number, number]; exact: boolean }> = [];
  // Deliberately offset from the builder's lattice in both latitude and
  // longitude, so a row is checked on places it was not decided on.
  for (let latitude = latitudeBinDeg - 2.25; latitude <= latitudeBinDeg + 2.25; latitude += 1.5) {
    for (let longitude = -165; longitude < 180; longitude += 30) {
      points.push({
        lonLat: [longitude, Math.max(-89.9, Math.min(89.9, latitude))],
        exact: false,
      });
    }
  }
  return points;
}

describe('P2-8: committed atlas against a denser sampler', () => {
  it('has no table until one survives this check', () => {
    // Two commits have now failed here. The first was decided on four instants
    // and failed 50 of 50 rows; the second used a dense block sampler and failed
    // 5 of 50 on the points between its longitudes. Nothing is published until a
    // table survives, and sampling alone may not be enough to produce one.
    expect(atlas).toBeUndefined();
  });

  it.fails('meets its own in-view promise on 50 rows', { timeout: 600_000 }, () => {
    if (atlas === undefined) {
      throw new Error('no atlas table to check');
    }
    const rows = atlas.rows.slice(0, 50);
    const failures: string[] = [];

    for (const row of rows) {
      const altitudeKm = altitudeForHalfAngle(row.halfAngleDeg, ELEVATION_DEG);
      if (altitudeKm === undefined) {
        failures.push(`${row.totalSatellites}/${row.planes} at ${row.halfAngleDeg}: no altitude`);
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
        points: densePoints(row.latitudeBinDeg),
        epochUnixSeconds: 1_797_000_000,
        spanS: 3_600,
        stepS: 120,
        minElevationDeg: ELEVATION_DEG,
      });
      if (summary.worstInView < row.nInView) {
        failures.push(
          `${row.totalSatellites}/${row.planes} at ${row.inclinationDeg} deg, bin ${row.latitudeBinDeg}, N ${row.nInView}: worst ${summary.worstInView}`,
        );
      }
    }

    expect(failures).toEqual([]);
  });
});
