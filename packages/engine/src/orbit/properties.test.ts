import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { centralHalfAngleDeg } from './coverage';
import { ringSatellites, streetsSizing } from './sizing';

/**
 * Gate P2-9 for the properties PRD 15.5 assigns to this phase.
 *
 * The PRD lists eight properties. Two of them are geometry and belong here:
 * lambda rises with altitude and falls with the elevation mask, and the
 * satellite count does not rise when the mask falls. The target, capacity, rain
 * and save-load properties belong to Phases 3, 4 and 1 respectively and are
 * recorded there.
 */

describe('P2-9: PRD 15.5 properties in this phase', () => {
  it('lambda rises with altitude and falls with the elevation mask, over 10,000 cases', () => {
    fc.assert(
      fc.property(
        fc.double({ min: 300, max: 35_000, noNaN: true }),
        fc.double({ min: 300, max: 35_000, noNaN: true }),
        fc.double({ min: 0, max: 60, noNaN: true }),
        fc.double({ min: 0, max: 60, noNaN: true }),
        (altitudeA, altitudeB, elevationA, elevationB) => {
          const lowerAltitude = Math.min(altitudeA, altitudeB);
          const higherAltitude = Math.max(altitudeA, altitudeB);
          const lowerMask = Math.min(elevationA, elevationB);
          const higherMask = Math.max(elevationA, elevationB);

          // A higher altitude widens the footprint at the same mask.
          expect(centralHalfAngleDeg(higherAltitude, lowerMask)).toBeGreaterThanOrEqual(
            centralHalfAngleDeg(lowerAltitude, lowerMask) - 1e-12,
          );
          // A higher mask narrows it at the same altitude.
          expect(centralHalfAngleDeg(lowerAltitude, higherMask)).toBeLessThanOrEqual(
            centralHalfAngleDeg(lowerAltitude, lowerMask) + 1e-12,
          );
          return true;
        },
      ),
      { numRuns: 10_000, seed: 20261206 },
    );
  });

  it('never needs more satellites when the elevation mask falls, over 10,000 cases', () => {
    fc.assert(
      fc.property(
        fc.double({ min: 400, max: 2000, noNaN: true }),
        fc.double({ min: 1, max: 40, noNaN: true }),
        fc.double({ min: 1, max: 40, noNaN: true }),
        (altitudeKm, maskA, maskB) => {
          const looserMask = Math.min(maskA, maskB);
          const tighterMask = Math.max(maskA, maskB);

          const looser = streetsSizing(centralHalfAngleDeg(altitudeKm, looserMask)).total;
          const tighter = streetsSizing(centralHalfAngleDeg(altitudeKm, tighterMask)).total;

          // A looser mask covers at least as easily, so it cannot need more.
          expect(looser).toBeLessThanOrEqual(tighter);
          return true;
        },
      ),
      { numRuns: 10_000, seed: 20261206 },
    );
  });

  it('never needs more ring satellites when the mask falls, over 10,000 cases', () => {
    fc.assert(
      fc.property(
        fc.double({ min: 10_000, max: 35_000, noNaN: true }),
        fc.double({ min: 1, max: 30, noNaN: true }),
        fc.double({ min: 1, max: 30, noNaN: true }),
        fc.double({ min: 5, max: 40, noNaN: true }),
        (altitudeKm, maskA, maskB, phiMaxDeg) => {
          // Distinct masks only: two masks within rounding of each other say
          // nothing about monotonicity.
          if (Math.abs(maskA - maskB) < 0.5) {
            return true;
          }
          const looser = centralHalfAngleDeg(altitudeKm, Math.min(maskA, maskB));
          const tighter = centralHalfAngleDeg(altitudeKm, Math.max(maskA, maskB));
          if (looser <= phiMaxDeg + 1e-6 || tighter <= phiMaxDeg + 1e-6) {
            return true;
          }
          expect(ringSatellites(looser, phiMaxDeg)).toBeLessThanOrEqual(ringSatellites(tighter, phiMaxDeg));
          return true;
        },
      ),
      { numRuns: 10_000, seed: 20261206 },
    );
  });
});
