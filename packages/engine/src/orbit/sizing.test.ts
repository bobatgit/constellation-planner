import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { centralHalfAngleDeg } from './coverage';
import {
  dwellDensity,
  geoCoverageLatitudeDeg,
  geoLambdaDeg,
  geoSlotCovers,
  ringSatellites,
  streetHalfWidthDeg,
  streetsPlanes,
  streetsSizing,
} from './sizing';

/**
 * Gates P2-2, P2-3, P2-4 and P2-9: the three golden cases from PRD section 14,
 * and the properties over 10,000 generated cases each.
 */

describe('golden sizing cases', () => {
  it('P2-2 reproduces the Iridium-like case: 6 planes of 11', () => {
    const lambda = centralHalfAngleDeg(780, 8.2);
    const sizing = streetsSizing(lambda);
    expect(sizing.perPlane).toBe(11);
    expect(sizing.planes).toBe(6);
    expect(sizing.total).toBe(66);
    // The oracle warned the margin is under a degree, so record it here.
    expect(sizing.marginDeg).toBeGreaterThan(0);
    expect(sizing.marginDeg).toBeLessThan(1);
  });

  it('P2-3 needs six satellites for an equatorial ring at 8,062 km altitude', () => {
    const lambda = centralHalfAngleDeg(8062, 10);
    expect(lambda).toBeCloseTo(54.233, 2);
    expect(ringSatellites(lambda, 45)).toBe(6);
  });

  it('P2-4 covers to 50.46° with three slots 120° apart', () => {
    const lambdaGeo = geoLambdaDeg(10);
    expect(lambdaGeo).toBeCloseTo(71.4409, 3);
    const latitude = geoCoverageLatitudeDeg(lambdaGeo, 120);
    expect(Math.abs(latitude - 50.4)).toBeLessThanOrEqual(0.2);
    expect(geoSlotCovers(50, 60, lambdaGeo)).toBe(true);
    expect(geoSlotCovers(55, 60, lambdaGeo)).toBe(false);
  });
});

describe('sizing properties', () => {
  it('keeps the street half-width below the satellite half-angle, over 10,000 cases', () => {
    fc.assert(
      fc.property(
        fc.double({ min: 5, max: 80, noNaN: true }),
        fc.integer({ min: 3, max: 40 }),
        (lambdaDeg, perPlane) => {
          if (Math.PI / perPlane >= lambdaDeg * (Math.PI / 180)) {
            return true;
          }
          // At the limit lambda = pi/s the half-width is legitimately zero.
          const c = streetHalfWidthDeg(lambdaDeg, perPlane);
          return c >= 0 && c < lambdaDeg + 1e-9;
        },
      ),
      { numRuns: 10_000, seed: 20261206 },
    );
  });

  it('always reports a total equal to per-plane times planes, over 10,000 cases', () => {
    fc.assert(
      fc.property(fc.double({ min: 5, max: 80, noNaN: true }), (lambdaDeg) => {
        const sizing = streetsSizing(lambdaDeg);
        return sizing.total === sizing.perPlane * sizing.planes && sizing.marginDeg >= -1e-9;
      }),
      { numRuns: 10_000, seed: 20261206 },
    );
  });

  it('needs fewer ring satellites as the half-angle grows, over 10,000 pairs', () => {
    fc.assert(
      fc.property(
        fc.double({ min: 10, max: 89, noNaN: true }),
        fc.double({ min: 0, max: 80, noNaN: true }),
        (lambdaDeg, phiMaxDeg) => {
          if (lambdaDeg <= phiMaxDeg + 0.5) {
            return true;
          }
          const wider = ringSatellites(lambdaDeg, phiMaxDeg);
          const narrower = ringSatellites(Math.max(phiMaxDeg + 0.6, lambdaDeg - 5), phiMaxDeg);
          return wider >= 3 && narrower >= 3 && wider <= narrower;
        },
      ),
      { numRuns: 10_000, seed: 20261206 },
    );
  });

  it('integrates the dwell density to one over the reachable band', () => {
    const inclination = 53;
    const samples = 4000;
    let integral = 0;
    for (let index = 0; index < samples; index += 1) {
      const lat = -inclination + ((index + 0.5) * 2 * inclination) / samples;
      integral += dwellDensity(lat, inclination) * ((2 * inclination) / samples) * (Math.PI / 180);
    }
    // The integrand is singular at the band edges, so the sum is slightly under
    // one; the analytic result is exactly one.
    expect(integral).toBeGreaterThan(0.99);
    expect(integral).toBeLessThan(1.01);
  });

  it('gives no dwell time outside the inclination band', () => {
    expect(dwellDensity(60, 53)).toBe(0);
    expect(dwellDensity(-60, 53)).toBe(0);
  });
});

describe('edge cases', () => {
  it('refuses a ring that is asked for latitudes it cannot reach', () => {
    expect(() => ringSatellites(40, 45)).toThrow('needs lambda');
  });

  it('refuses a street width when the satellites are too far apart', () => {
    expect(() => streetHalfWidthDeg(10, 4)).toThrow('No street half-width');
  });

  it('reports the planes and margin for a known pair', () => {
    const sizing = streetsPlanes(19.9378, 11.5501);
    expect(sizing.planes).toBe(6);
    expect(sizing.marginDeg).toBeGreaterThan(0);
  });
});
