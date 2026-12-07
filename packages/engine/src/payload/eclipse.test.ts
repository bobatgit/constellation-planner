import { describe, expect, it } from 'vitest';
import { criticalBetaDeg, eclipseDurationMin, eclipseFraction, orbitalPeriodS, sunlitFraction } from './eclipse';

/**
 * W5.3: the cylindrical shadow model against values a reader can check, and the two
 * behaviours that matter for sizing: no eclipse above the critical beta, and the longest
 * eclipse at beta zero.
 */

describe('orbital period', () => {
  it('is about 96 minutes at 550 km', () => {
    // 2 pi sqrt(a^3/mu) with a = 6,921 km gives roughly 5,760 s.
    expect(orbitalPeriodS(550) / 60).toBeGreaterThan(94);
    expect(orbitalPeriodS(550) / 60).toBeLessThan(98);
  });

  it('is about a sidereal day at geostationary altitude', () => {
    expect(orbitalPeriodS(35_786) / 3_600).toBeCloseTo(23.93, 1);
  });
});

describe('eclipse fraction', () => {
  it('is about 36 percent at beta zero in low orbit', () => {
    const fraction = eclipseFraction(550, 0);
    expect(fraction).toBeGreaterThan(0.34);
    expect(fraction).toBeLessThan(0.38);
  });

  it('falls as the beta angle rises', () => {
    const zero = eclipseFraction(550, 0);
    const mid = eclipseFraction(550, 30);
    const high = eclipseFraction(550, 60);
    expect(mid).toBeLessThan(zero);
    expect(high).toBeLessThanOrEqual(mid);
  });

  it('is zero above the critical beta', () => {
    const critical = criticalBetaDeg(550);
    expect(eclipseFraction(550, critical + 1)).toBe(0);
    expect(eclipseFraction(550, 90)).toBe(0);
  });

  it('is the same for both signs of beta', () => {
    expect(eclipseFraction(550, 40)).toBeCloseTo(eclipseFraction(550, -40), 12);
  });

  it('is never more than half the orbit', () => {
    for (const altitude of [300, 550, 2_000, 20_200]) {
      expect(eclipseFraction(altitude, 0)).toBeLessThanOrEqual(0.5);
    }
  });
});

describe('durations and sunlit fractions', () => {
  it('gives the duration in minutes and a matching sunlit fraction', () => {
    const minutes = eclipseDurationMin(550, 0);
    expect(minutes).toBeGreaterThan(30);
    expect(minutes).toBeLessThan(40);
    expect(sunlitFraction(550, 0) + eclipseFraction(550, 0)).toBeCloseTo(1, 12);
  });

  it('refuses a non-physical altitude', () => {
    expect(() => orbitalPeriodS(0)).toThrow(/positive/);
  });
});
