import { describe, expect, it } from 'vitest';
import {
  MASS_BAND_FRACTION,
  STANDARD_GRAVITY,
  busMassKg,
  massBand,
  massChain,
  propellantMassKg,
} from './mass';

/**
 * W5.4: the rocket equation against values that can be computed by hand, the chain order
 * that D42 fixes, and the PRD's ±30 percent band.
 */

describe('rocket equation', () => {
  it('needs no propellant for no delta-v', () => {
    expect(propellantMassKg(500, 0, 300)).toBe(0);
  });

  it('doubles the mass at the delta-v that makes the exponent one', () => {
    // exp(dv / (Isp g0)) - 1 = 1 when dv = Isp g0 ln 2.
    const isp = 300;
    const dv = isp * STANDARD_GRAVITY * Math.LN2;
    expect(propellantMassKg(1_000, dv, isp)).toBeCloseTo(1_000, 6);
  });

  it('grows faster than linearly in delta-v', () => {
    const first = propellantMassKg(1_000, 200, 300);
    const second = propellantMassKg(1_000, 400, 300);
    expect(second).toBeGreaterThan(2 * first);
  });

  it('refuses terms it cannot use', () => {
    expect(() => propellantMassKg(0, 100, 300)).toThrow(/positive/);
    expect(() => propellantMassKg(100, 100, 0)).toThrow(/positive/);
    expect(() => propellantMassKg(100, -1, 300)).toThrow(/negative/);
  });
});

describe('bus mass', () => {
  it('gives bus and payload in the ratio the fraction describes', () => {
    // A payload fraction of 0.4 means 40 percent payload, so the bus is 1.5 times it.
    expect(busMassKg(400, 0.4)).toBeCloseTo(600, 9);
  });

  it('refuses a fraction outside the interval', () => {
    expect(() => busMassKg(100, 0)).toThrow(/inside/);
    expect(() => busMassKg(100, 1)).toThrow(/inside/);
  });
});

describe('the chain', () => {
  const input = { payloadMassKg: 400, payloadFraction: 0.4, deltaVmS: 200, specificImpulseS: 300 };

  it('adds up in D42 order', () => {
    const chain = massChain(input);
    expect(chain.busKg).toBeCloseTo(600, 9);
    expect(chain.dryKg).toBeCloseTo(1_000, 9);
    expect(chain.propellantKg).toBeCloseTo(propellantMassKg(1_000, 200, 300), 9);
    expect(chain.wetKg).toBeCloseTo(chain.dryKg + chain.propellantKg, 9);
  });

  it('puts the propellant on the whole dry mass, not the payload alone', () => {
    // A propellant term based on the payload alone would be visibly smaller.
    const chain = massChain(input);
    expect(chain.propellantKg).toBeGreaterThan(propellantMassKg(input.payloadMassKg, 200, 300));
  });
});

describe('the uncertainty band', () => {
  it('is plus or minus thirty percent', () => {
    const band = massBand(1_000);
    expect(band.lowKg).toBeCloseTo(1_000 * (1 - MASS_BAND_FRACTION), 9);
    expect(band.highKg).toBeCloseTo(1_000 * (1 + MASS_BAND_FRACTION), 9);
  });

  it('refuses a negative mass', () => {
    expect(() => massBand(-1)).toThrow(/negative/);
  });
});
