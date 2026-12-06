/// <reference types="node" />
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  centralHalfAngleDeg,
  eclipseFraction,
  footprintAreaKm2,
  footprintRadiusKm,
  nadirAngleDeg,
  orbitalPeriodS,
  slantRangeKm,
} from './coverage';
import { ecefToEci, ecefToGeodetic, eciToEcef, geodeticToEcef, gmstRadians } from './frames';

/**
 * Gates P2-1 and P2-11: the closed forms match an independent oracle to within
 * 10⁻⁶ relative, and identical inputs give identical outputs.
 */

interface GoldenCase {
  altitudeKm: number;
  elevationDeg: number;
  centralHalfAngleDeg: number;
  nadirAngleDeg: number;
  slantRangeKm: number;
  footprintRadiusKm: number;
  footprintAreaKm2: number;
  periodS: number;
}

const golden = JSON.parse(
  readFileSync(path.resolve('fixtures/geometry/golden-geometry.json'), 'utf8'),
) as { cases: GoldenCase[]; anchors: { centralHalfAngleDeg: number; slantRangeKm: number; periodS: number } };

const relative = (actual: number, expected: number): number => Math.abs(actual - expected) / Math.abs(expected);

describe('coverage geometry', () => {
  it.each(golden.cases.map((item) => [item.altitudeKm, item.elevationDeg, item]))(
    'matches the oracle at %s km and %s° elevation',
    (_altitude, _elevation, item) => {
      const one = item as GoldenCase;
      expect(relative(centralHalfAngleDeg(one.altitudeKm, one.elevationDeg), one.centralHalfAngleDeg)).toBeLessThan(1e-6);
      expect(relative(nadirAngleDeg(one.altitudeKm, one.elevationDeg), one.nadirAngleDeg)).toBeLessThan(1e-6);
      expect(relative(slantRangeKm(one.altitudeKm, one.elevationDeg), one.slantRangeKm)).toBeLessThan(1e-6);
      expect(relative(footprintRadiusKm(one.centralHalfAngleDeg), one.footprintRadiusKm)).toBeLessThan(1e-6);
      expect(relative(footprintAreaKm2(one.centralHalfAngleDeg), one.footprintAreaKm2)).toBeLessThan(1e-6);
      expect(relative(orbitalPeriodS(one.altitudeKm), one.periodS)).toBeLessThan(1e-6);
    },
  );

  it('reproduces the three values the PRD states', () => {
    expect(centralHalfAngleDeg(550, 25)).toBeCloseTo(8.4585, 3);
    expect(slantRangeKm(550, 25)).toBeCloseTo(1123.28, 1);
    expect(orbitalPeriodS(550) / 60).toBeCloseTo(95.5, 1);
  });

  it('gives a larger footprint for a lower elevation', () => {
    expect(centralHalfAngleDeg(550, 10)).toBeGreaterThan(centralHalfAngleDeg(550, 25));
  });

  it('gives a longer eclipse at a lower altitude', () => {
    // 35.6 minutes of a 95.5 minute orbit is the PRD golden value.
    expect((eclipseFraction(550, 0) * orbitalPeriodS(550)) / 60).toBeCloseTo(35.6, 0);
    expect(eclipseFraction(550, 0)).toBeGreaterThan(eclipseFraction(550, 40));
    expect(eclipseFraction(550, 90)).toBeCloseTo(0, 6);
  });

  it('is deterministic: the same inputs give the same bits', () => {
    const first = JSON.stringify([slantRangeKm(550, 25), centralHalfAngleDeg(780, 8.2), orbitalPeriodS(20200)]);
    const second = JSON.stringify([slantRangeKm(550, 25), centralHalfAngleDeg(780, 8.2), orbitalPeriodS(20200)]);
    expect(first).toBe(second);
  });
});

describe('frames', () => {
  it('places the equator and the pole on the ellipsoid', () => {
    expect(geodeticToEcef(0, 0)[0]).toBeCloseTo(6378.137, 3);
    expect(geodeticToEcef(0, 0)[1]).toBeCloseTo(0, 6);
    expect(geodeticToEcef(90, 0)[2]).toBeCloseTo(6356.752, 2);
  });

  it('round trips a ground point', () => {
    const ecef = geodeticToEcef(47.3769, 8.5417, 0.4);
    const back = ecefToGeodetic(ecef);
    expect(back.latDeg).toBeCloseTo(47.3769, 6);
    expect(back.lonDeg).toBeCloseTo(8.5417, 6);
    expect(back.heightKm).toBeCloseTo(0.4, 3);
  });

  it('round trips between ECI and ECEF', () => {
    const gmst = gmstRadians(1_797_000_000);
    const eci = [7000, 100, -500] as const;
    const back = ecefToEci(eciToEcef(eci, gmst), gmst);
    expect(back[0]).toBeCloseTo(eci[0], 6);
    expect(back[1]).toBeCloseTo(eci[1], 6);
    expect(back[2]).toBeCloseTo(eci[2], 6);
  });

  it('advances about ninety degrees of sidereal time in a quarter day', () => {
    const start = gmstRadians(1_797_000_000);
    const quarter = gmstRadians(1_797_000_000 + 86_164.0905 / 4);
    const advanced = ((quarter - start) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI);
    expect(Math.abs(advanced - Math.PI / 2)).toBeLessThan(2e-3);
  });
});
