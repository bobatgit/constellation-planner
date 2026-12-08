import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { slantRangeKm } from '../orbit/coverage';
import { capacityOverRegionBps, usersSupported, type CapacityModel } from '../capacity';
import { computeLinkBudget } from './budget';

/**
 * Gate P4-8: the margin does not rise as the elevation mask falls, and capacity does not
 * fall as its inputs grow. Ten thousand generated cases each, per plan W4.9.
 *
 * The atmospheric loss is a test parameter here, not a default: the tables that would
 * supply it are not in the repository, and this gate is about monotonicity, not magnitude.
 */

/** C/N0 at one elevation, in dBHz. */
function cnoAt(altitudeKm: number, elevationDeg: number, atmosphericLossDb: number): number {
  return computeLinkBudget({
    frequencyMHz: 12_000,
    distanceKm: slantRangeKm(altitudeKm, elevationDeg),
    transmitPowerDbW: 10,
    transmitGainDbi: 30,
    receiveGainDbi: 35,
    atmosphericLossDb,
    systemNoiseK: 500,
  }).cnoDbHz;
}

const model = (overrides: Partial<CapacityModel>): CapacityModel => ({
  users: 10_000,
  activity: 0.2,
  perUserBps: 1_000_000,
  bandwidthMHz: 250,
  reuseFactor: 4,
  beams: 8,
  efficiencyBpsPerHz: 2,
  meanSatellites: 10,
  geo: false,
  ...overrides,
});

describe('P4-8: margin does not rise as the elevation mask falls @gate-P4', () => {
  it('holds over 10,000 cases', () => {
    fc.assert(
      fc.property(
        fc.double({ min: 300, max: 2_000, noNaN: true }),
        fc.double({ min: 5, max: 85, noNaN: true }),
        fc.double({ min: 0, max: 40, noNaN: true }),
        fc.double({ min: 0, max: 20, noNaN: true }),
        (altitudeKm, lowElevationDeg, elevationGapDeg, atmosphericLossDb) => {
          const highElevationDeg = Math.min(90, lowElevationDeg + elevationGapDeg);
          const high = cnoAt(altitudeKm, highElevationDeg, atmosphericLossDb);
          const low = cnoAt(altitudeKm, lowElevationDeg, atmosphericLossDb);
          // A higher elevation is a shorter path, so it cannot carry less margin.
          expect(high).toBeGreaterThanOrEqual(low - 1e-9);
        },
      ),
      { numRuns: 10_000, seed: 20261206 },
    );
    // Ten thousand cases take about twenty seconds alone and longer beside every other suite;
    // the budget is stated so a loaded machine cannot report a slow host as a wrong answer.
  }, 180_000);
});

describe('P4-8: capacity does not fall as its inputs grow', () => {
  it('holds over 10,000 cases for every term', () => {
    fc.assert(
      fc.property(
        fc.double({ min: 1, max: 2_000, noNaN: true }),
        fc.double({ min: 0.1, max: 8, noNaN: true }),
        fc.integer({ min: 1, max: 64 }),
        fc.double({ min: 1, max: 200, noNaN: true }),
        (bandwidthMHz, efficiencyBpsPerHz, beams, meanSatellites) => {
          const base = model({ bandwidthMHz, efficiencyBpsPerHz, beams, meanSatellites });
          const wider = model({ bandwidthMHz: bandwidthMHz * 1.5, efficiencyBpsPerHz, beams, meanSatellites });
          const denser = model({ bandwidthMHz, efficiencyBpsPerHz: efficiencyBpsPerHz * 1.2, beams, meanSatellites });
          const moreBeams = model({ bandwidthMHz, efficiencyBpsPerHz, beams: beams + 1, meanSatellites });
          const moreSatellites = model({ bandwidthMHz, efficiencyBpsPerHz, beams, meanSatellites: meanSatellites * 1.2 });

          expect(capacityOverRegionBps(wider)).toBeGreaterThanOrEqual(capacityOverRegionBps(base));
          expect(capacityOverRegionBps(denser)).toBeGreaterThanOrEqual(capacityOverRegionBps(base));
          expect(capacityOverRegionBps(moreBeams)).toBeGreaterThanOrEqual(capacityOverRegionBps(base));
          expect(capacityOverRegionBps(moreSatellites)).toBeGreaterThanOrEqual(capacityOverRegionBps(base));
          expect(usersSupported(moreBeams)).toBeGreaterThanOrEqual(usersSupported(base));
        },
      ),
      { numRuns: 10_000, seed: 20261206 },
    );
  });
});
