import { describe, expect, it } from 'vitest';
import { C_KM_S } from '../orbit/constants';
import { dopplerShiftHz, geoLookAngles, oneWayDelayS, rangeRateMs, roundTripDelayS } from './terminal';

/**
 * W5.8: look angles, Doppler and delay against values a reader can recompute, including
 * the geostationary case where the satellite is straight overhead.
 */

describe('geostationary look angles', () => {
  it('puts a satellite straight overhead when it shares the target longitude on the equator', () => {
    const angles = geoLookAngles(0, 0, 0);
    expect(angles.elevationDeg).toBeCloseTo(90, 6);
    expect(angles.rangeKm).toBeCloseTo(35_786, 0);
  });

  it('puts the satellite on the horizon at the edge of coverage', () => {
    // At 81.3 degrees of central angle the elevation is zero; 70 degrees is still positive.
    const angles = geoLookAngles(0, 70, 0);
    expect(angles.elevationDeg).toBeGreaterThan(0);
    expect(angles.elevationDeg).toBeLessThan(45);
  });

  it('reports a negative elevation beyond the visible arc', () => {
    const angles = geoLookAngles(0, 120, 0);
    expect(angles.elevationDeg).toBeLessThan(0);
  });

  it('points due south when the satellite is on the equator and the target is north', () => {
    const angles = geoLookAngles(0, 0, 45);
    expect(angles.azimuthDeg).toBeCloseTo(180, 0);
  });

  it('rises with latitude for a fixed satellite longitude', () => {
    const low = geoLookAngles(0, 0, 0).elevationDeg;
    const mid = geoLookAngles(0, 0, 30).elevationDeg;
    expect(mid).toBeLessThan(low);
  });
});

describe('Doppler', () => {
  it('raises the carrier on a closing path', () => {
    // 1 GHz with a 100 m/s closing rate shifts up by about 333 Hz.
    expect(dopplerShiftHz(1e9, -100)).toBeCloseTo(333.56, 1);
  });

  it('lowers the carrier on a receding path', () => {
    expect(dopplerShiftHz(1e9, 100)).toBeCloseTo(-333.56, 1);
  });

  it('is zero when the range is not changing', () => {
    expect(dopplerShiftHz(1e9, 0)).toBe(0);
  });

  it('computes the rate from samples', () => {
    const rate = rangeRateMs([
      { timeS: 0, rangeKm: 1_000 },
      { timeS: 10, rangeKm: 999 },
    ]);
    expect(rate).toBeCloseTo(-100, 9);
  });

  it('refuses a rate it cannot compute', () => {
    expect(() => rangeRateMs([{ timeS: 0, rangeKm: 1 }])).toThrow(/at least two/);
    expect(() =>
      rangeRateMs([
        { timeS: 10, rangeKm: 1 },
        { timeS: 0, rangeKm: 2 },
      ]),
    ).toThrow(/time order/);
  });
});

describe('delay', () => {
  it('takes about 119 ms to reach geostationary altitude', () => {
    expect(oneWayDelayS(35_786)).toBeCloseTo(35_786 / C_KM_S, 9);
    expect(oneWayDelayS(35_786)).toBeGreaterThan(0.119);
    expect(oneWayDelayS(35_786)).toBeLessThan(0.12);
  });

  it('doubles for the round trip', () => {
    expect(roundTripDelayS(1_000)).toBeCloseTo(2 * oneWayDelayS(1_000), 12);
  });

  it('refuses a negative range', () => {
    expect(() => oneWayDelayS(-1)).toThrow(/negative/);
  });
});
