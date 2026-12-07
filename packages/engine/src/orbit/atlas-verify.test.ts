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

describe('P2-8: polar atlas against an independent sampler', () => {
  it('has no table until one survives this check', () => {
    // Four tables have failed here and been withdrawn: sampled on four instants
    // (50 of 50 rows), sampled densely (5 of 50), built from the streets
    // inequality (every row at bin 45), and searched over phasing and half-angle
    // (3 of 12, at latitudes between the builder's samples). Nothing ships until
    // a table survives a lattice it was not built on.
    expect(atlas).toBeUndefined();
  });

  it.fails('keeps at least one satellite in view on a different lattice', { timeout: 900_000 }, () => {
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
