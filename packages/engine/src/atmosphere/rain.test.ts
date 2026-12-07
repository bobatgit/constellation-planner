import { describe, expect, it } from 'vitest';
import { lookupRain, specificRainAttenuationDbPerKm, type RainCoefficients } from './rain';

/**
 * W4.2's certain half: P.838 specific attenuation, and a missing table reported as missing.
 * The monotonicity gate P4-8 is checked here for the part that exists.
 */

const ku: RainCoefficients = { k: 0.0367, alpha: 1.0 };

describe('P.838 specific attenuation', () => {
  it('is linear in rain rate when alpha is one', () => {
    expect(specificRainAttenuationDbPerKm(ku, 10)).toBeCloseTo(0.367, 9);
    expect(specificRainAttenuationDbPerKm(ku, 20)).toBeCloseTo(0.734, 9);
  });

  it('rises with rain rate for any positive alpha', () => {
    const ka: RainCoefficients = { k: 0.2, alpha: 0.9 };
    expect(specificRainAttenuationDbPerKm(ka, 50)).toBeGreaterThan(specificRainAttenuationDbPerKm(ka, 20));
  });

  it('gives zero at zero rain', () => {
    expect(specificRainAttenuationDbPerKm(ku, 0)).toBe(0);
  });

  it('refuses coefficients or a rate that cannot be physical', () => {
    expect(() => specificRainAttenuationDbPerKm({ k: 0, alpha: 1 }, 10)).toThrow(/positive/);
    expect(() => specificRainAttenuationDbPerKm({ k: 1, alpha: 0 }, 10)).toThrow(/positive/);
    expect(() => specificRainAttenuationDbPerKm(ku, -1)).toThrow(/negative/);
  });
});

describe('P4-8: rain loss does not fall as the requirement tightens', () => {
  it('gives a higher rain rate, and so a higher loss, at higher availability', () => {
    // A stand-in lookup shaped like P.837: rarer rain is stronger rain.
    const tables = {
      rainRateMmPerH: (_lat: number, _lon: number, availabilityPct: number) => {
        const exceedance = 100 - availabilityPct;
        // Rain rate rises as the exceedance percentage falls, which is why the loss rises
        // with availability. The first version had this the wrong way round, and the
        // monotonicity test caught it.
        return 5 + 200 / Math.sqrt(Math.max(0.001, exceedance));
      },
      rainHeightKm: () => 4,
    };
    const losses = [99, 99.5, 99.9, 99.99].map((availabilityPct) => {
      const lookup = lookupRain(tables, { latitudeDeg: 47, longitudeDeg: 8, availabilityPct });
      if (lookup.status !== 'ready') {
        throw new Error('the stand-in table should answer');
      }
      return specificRainAttenuationDbPerKm(ku, lookup.rainRateMmPerH);
    });
    for (let index = 1; index < losses.length; index += 1) {
      expect(losses[index]).toBeGreaterThanOrEqual(losses[index - 1] as number);
    }
  });
});

describe('a missing table is a status, not a zero', () => {
  it('reports both missing tables', () => {
    const lookup = lookupRain(undefined, { latitudeDeg: 47, longitudeDeg: 8, availabilityPct: 99.9 });
    expect(lookup.status).toBe('table-missing');
    if (lookup.status === 'table-missing') {
      expect(lookup.detail).toMatch(/P\.837/);
    }
  });

  it('reports a site the tables do not cover', () => {
    const lookup = lookupRain(
      { rainRateMmPerH: () => undefined, rainHeightKm: () => 4 },
      { latitudeDeg: 0, longitudeDeg: 0, availabilityPct: 99.9 },
    );
    expect(lookup.status).toBe('table-missing');
  });

  it('returns the values when the tables answer', () => {
    const lookup = lookupRain(
      { rainRateMmPerH: () => 42, rainHeightKm: () => 3.5 },
      { latitudeDeg: 47, longitudeDeg: 8, availabilityPct: 99.9 },
    );
    expect(lookup).toEqual({ status: 'ready', rainRateMmPerH: 42, rainHeightKm: 3.5 });
  });
});
