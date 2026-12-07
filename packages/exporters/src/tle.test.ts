import { describe, expect, it } from 'vitest';
import { formatTle, formatTleEpoch, meanMotionRevPerDay, readTle, tleChecksum } from './tle';

/**
 * P8-1's writer half: fixed-width lines with valid checksums whose fields read back as the design's
 * own elements. The python-sgp4 comparison is the other half and needs the harness.
 */

const input = {
  satelliteNumber: 42,
  epochUnixSeconds: Date.UTC(2026, 11, 7, 12, 0, 0) / 1_000,
  inclinationDeg: 53,
  raanDeg: 120,
  argLatDeg: 45,
  altitudeKm: 550,
};

describe('mean motion', () => {
  it('is about 15.1 revolutions a day at 550 km', () => {
    // a = 6,921 km gives a period near 95.5 minutes, which is 15.08 revolutions a day.
    const motion = meanMotionRevPerDay(550);
    expect(motion).toBeGreaterThan(15.0);
    expect(motion).toBeLessThan(15.2);
  });

  it('falls with altitude', () => {
    expect(meanMotionRevPerDay(20_200)).toBeLessThan(meanMotionRevPerDay(550));
  });

  it('refuses a non-physical altitude', () => {
    expect(() => meanMotionRevPerDay(0)).toThrow(/positive/);
  });
});

describe('epoch format', () => {
  it('gives two-digit year and day of year with eight decimals', () => {
    const epoch = formatTleEpoch(Date.UTC(2026, 11, 7, 12, 0, 0) / 1_000);
    expect(epoch).toHaveLength(14);
    expect(epoch.slice(0, 2)).toBe('26');
    // 7 December is day 341 of a non-leap year; noon is .5.
    expect(epoch.slice(2, 5)).toBe('341');
    // The day field carries its decimal point: DDD.DDDDDDDD.
    expect(epoch.slice(5)).toBe('.50000000');
  });
});

describe('written lines', () => {
  const tle = formatTle(input);

  it('is sixty-nine characters per line', () => {
    expect(tle.line1).toHaveLength(69);
    expect(tle.line2).toHaveLength(69);
  });

  it('carries a checksum that matches its own line', () => {
    expect(tle.line1.slice(68)).toBe(String(tleChecksum(tle.line1)));
    expect(tle.line2.slice(68)).toBe(String(tleChecksum(tle.line2)));
  });

  it('starts each line with its number', () => {
    expect(tle.line1.startsWith('1 00042U')).toBe(true);
    expect(tle.line2.startsWith('2 00042')).toBe(true);
  });

  it('reads back as the elements it was given', () => {
    const read = readTle(tle);
    expect(read.satelliteNumber).toBe(42);
    expect(read.inclinationDeg).toBeCloseTo(53, 4);
    expect(read.raanDeg).toBeCloseTo(120, 4);
    expect(read.meanAnomalyDeg).toBeCloseTo(45, 4);
    expect(read.meanMotionRevPerDay).toBeCloseTo(meanMotionRevPerDay(550), 6);
  });

  it('wraps a negative or over-full angle rather than printing it', () => {
    const wrapped = readTle(formatTle({ ...input, raanDeg: 480, argLatDeg: -30 }));
    expect(wrapped.raanDeg).toBeCloseTo(120, 4);
    expect(wrapped.meanAnomalyDeg).toBeCloseTo(330, 4);
  });
});
