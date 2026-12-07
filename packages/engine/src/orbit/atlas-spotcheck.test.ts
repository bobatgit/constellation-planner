import { describe, expect, it } from 'vitest';
import { decodeAtlas, encodeAtlas, type AtlasRow } from './atlas';
import { altitudeForHalfAngle, meetsRequirement, requiredHalfAngleDeg, type AtlasRequest } from './atlas-build';
import { EARTH_RADIUS_KM } from './constants';

/**
 * Gate P2-8: fifty atlas entries are checked against a coverage run, and each
 * stored half-angle is the smallest that works to within the 0.01 degree
 * quantum.
 *
 * The check is self-consistent rather than independent: the same coverage
 * engine builds the row and verifies it at its value and one quantum lower. An
 * independent brute force needs the full generator run, which is the data job.
 */

const TOTALS = [24, 36, 48, 60, 72, 96, 120];
const BINS = [70, 75, 80];
const INCLINATIONS = [70, 86];
const N_LEVELS = [1, 2];

/**
 * Requests, in a fixed order so the test is reproducible.
 * @returns up to fifty distinct requests
 */
function requests(): AtlasRequest[] {
  const list: AtlasRequest[] = [];
  for (const inclinationDeg of INCLINATIONS) {
    for (const totalSatellites of TOTALS) {
      for (const latitudeBinDeg of BINS) {
        for (const nInView of N_LEVELS) {
          list.push({
            totalSatellites,
            planes: inclinationDeg === 86 ? 6 : 12,
            inclinationDeg,
            latitudeBinDeg,
            nInView,
            elevationDeg: 8.2,
          });
        }
      }
    }
  }
  return list;
}

describe('P2-8: atlas spot check', () => {
  it('treats altitude and half-angle as one fact', () => {
    for (const angle of [10, 30, 60, 75]) {
      const altitude = altitudeForHalfAngle(angle, 10);
      expect(altitude, String(angle)).toBeDefined();
      const back =
        Math.acos((EARTH_RADIUS_KM * Math.cos(10 * (Math.PI / 180))) / (EARTH_RADIUS_KM + (altitude as number))) /
          (Math.PI / 180) -
        10;
      expect(back).toBeCloseTo(angle, 9);
    }
  });

  it('checks fifty entries, each the smallest that works', { timeout: 600_000 }, () => {
    const rows: AtlasRow[] = [];
    const resolved: AtlasRequest[] = [];
    for (const request of requests()) {
      if (resolved.length === 50) {
        break;
      }
      const halfAngleDeg = requiredHalfAngleDeg(request);
      if (halfAngleDeg === undefined) {
        continue;
      }
      resolved.push(request);
      rows.push({
        totalSatellites: request.totalSatellites,
        planes: request.planes,
        inclinationDeg: request.inclinationDeg,
        latitudeBinDeg: request.latitudeBinDeg,
        nInView: request.nInView,
        halfAngleDeg,
      });
    }

    expect(resolved, 'entries with a solution').toHaveLength(50);

    const table = decodeAtlas(
      encodeAtlas(rows, { id: 'walker-atlas', version: '1.0.0', source: 'test', generatorCommit: 'test' }),
    );
    expect(table.rowCount).toBe(50);

    let checked = 0;
    for (let index = 0; index < resolved.length; index += 1) {
      const request = resolved[index] as AtlasRequest;
      const row = rows[index] as AtlasRow;
      const stored = table.lookup(request);
      expect(stored, 'lookup ' + JSON.stringify(request)).toBeCloseTo(row.halfAngleDeg, 9);
      expect(meetsRequirement(request, stored as number), 'stored ' + String(stored)).toBe(true);
      if ((stored as number) > 0.02) {
        const lower = Number(((stored as number) - 0.01).toFixed(2));
        expect(meetsRequirement(request, lower), 'lower ' + String(lower)).toBe(false);
      }
      checked += 1;
    }
    expect(checked).toBe(50);
  });
});
