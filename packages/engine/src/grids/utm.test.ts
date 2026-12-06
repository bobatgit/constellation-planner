/// <reference types="node" />
import { createRequire } from 'node:module';
import { describe, expect, it } from 'vitest';
import { distanceKm } from '../geodesy';
import { latLonToUtm, utmToLatLon } from './utm';

/**
 * Gate P1-10, UTM half: within one metre of the reference library over 1,000
 * random points, and a round trip that returns the same point.
 */

const require = createRequire(import.meta.url);
const utmLib = require('utm') as {
  fromLatLon: (lat: number, lon: number) => { easting: number; northing: number; zoneNum: number };
};

/** Deterministic pseudo-random numbers, so a failure is reproducible. */
function mulberry32(seed: number): () => number {
  let state = seed;
  return () => {
    state |= 0;
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const random = mulberry32(20261206);
const POINTS: Array<[number, number]> = Array.from({ length: 1000 }, () => [
  Number((-78 + random() * 160).toFixed(6)),
  Number((-179 + random() * 358).toFixed(6)),
]);

const metresApart = (a: [number, number], b: [number, number]): number =>
  distanceKm([a[1], a[0]], [b[1], b[0]]) * 1000;

describe('UTM', () => {
  it('round trips 1,000 random points to within a metre', () => {
    for (const [lat, lon] of POINTS) {
      const back = utmToLatLon(latLonToUtm(lat, lon));
      expect(metresApart([lat, lon], back), `${lat},${lon}`).toBeLessThan(1);
    }
  });

  it('agrees with the reference library to within a metre', () => {
    for (const [lat, lon] of POINTS) {
      const mine = latLonToUtm(lat, lon);
      const theirs = utmLib.fromLatLon(lat, lon);
      expect(mine.zone, `${lat},${lon}`).toBe(theirs.zoneNum);
      expect(Math.abs(mine.easting - theirs.easting), `${lat},${lon}`).toBeLessThan(1);
      expect(Math.abs(mine.northing - theirs.northing), `${lat},${lon}`).toBeLessThan(1);
    }
  });

  it('uses the south flag below the equator', () => {
    const south = latLonToUtm(-33.868, 151.209);
    expect(south.south).toBe(true);
    expect(south.northing).toBeGreaterThan(6_000_000);
    expect(south.northing).toBeLessThan(10_000_000);
  });

  it('rejects nothing inside the UTM band but cannot go past the poles', () => {
    const polar = latLonToUtm(83.5, 20);
    expect(Number.isFinite(polar.northing)).toBe(true);
  });
});
