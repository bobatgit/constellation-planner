import { describe, expect, it } from 'vitest';
import {
  activeUsers,
  bandwidthRequiredMHz,
  capacityOverRegionBps,
  capacityPerBeamBps,
  capacityPerSatelliteBps,
  fixedPoint,
  peakDemandBps,
  perUserRateSupportedBps,
  satellitesRequired,
  shannonLimitBps,
  usersSupported,
  type CapacityModel,
} from './index';

/**
 * Gate P4-5: every solve-for is the inverse of the forward relation, so a round trip
 * returns the original within 1e-9 relative. Gate P4-6: the Shannon limit is a ceiling,
 * and a fixed point that does not settle says so.
 */

const model: CapacityModel = {
  users: 20_000,
  activity: 0.2,
  perUserBps: 2_000_000,
  bandwidthMHz: 500,
  reuseFactor: 4,
  beams: 8,
  efficiencyBpsPerHz: 2.5,
  meanSatellites: 12,
  geo: false,
};

const relative = (a: number, b: number): number => Math.abs(a - b) / Math.max(1e-12, Math.abs(b));

describe('P4-5: forward relations', () => {
  it('computes active users and peak demand from the PRD rows', () => {
    expect(activeUsers(model)).toBeCloseTo(4_000, 9);
    expect(peakDemandBps(model)).toBeCloseTo(8_000_000_000, 3);
  });

  it('computes per-beam and per-satellite capacity', () => {
    // (500 MHz / 4) * 2.5 bits/s/Hz = 312.5 Mbit/s per beam; eight beams is 2.5 Gbit/s.
    expect(capacityPerBeamBps(model) / 1e6).toBeCloseTo(312.5, 6);
    expect(capacityPerSatelliteBps(model) / 1e9).toBeCloseTo(2.5, 9);
  });

  it('takes the power limit when it binds', () => {
    const limited = { ...model, powerLimitedBps: 1e9 };
    expect(capacityPerSatelliteBps(limited)).toBe(1e9);
  });

  it('scales by satellites unless the design is GEO', () => {
    expect(capacityOverRegionBps(model) / 1e9).toBeCloseTo(30, 9);
    expect(capacityOverRegionBps({ ...model, geo: true }) / 1e9).toBeCloseTo(2.5, 9);
  });
});

describe('P4-5: solve-for round trips', () => {
  it('recovers the users count', () => {
    const supported = usersSupported(model);
    const roundTrip = { ...model, users: supported };
    expect(relative(usersSupported(roundTrip), supported)).toBeLessThan(1e-9);
    // And the demand of that many users is exactly the region capacity.
    expect(relative(peakDemandBps(roundTrip), capacityOverRegionBps(model))).toBeLessThan(1e-9);
  });

  it('recovers the per-user rate', () => {
    const rate = perUserRateSupportedBps(model);
    const roundTrip = { ...model, perUserBps: rate };
    expect(relative(perUserRateSupportedBps(roundTrip), rate)).toBeLessThan(1e-9);
  });

  it('recovers the bandwidth', () => {
    const required = capacityOverRegionBps(model);
    const bandwidth = bandwidthRequiredMHz(model, required);
    expect(relative(bandwidthRequiredMHz({ ...model, bandwidthMHz: bandwidth }, required), bandwidth)).toBeLessThan(1e-12);
    expect(relative(bandwidth, model.bandwidthMHz)).toBeLessThan(1e-9);
  });

  it('recovers the satellite count', () => {
    const required = capacityOverRegionBps(model);
    const satellites = satellitesRequired(model, required);
    expect(relative(satellites, model.meanSatellites)).toBeLessThan(1e-9);
  });

  it('cannot scale a GEO design by satellites', () => {
    expect(satellitesRequired({ ...model, geo: true }, 1e9)).toBe(1);
  });
});

describe('P4-6: limits and non-convergence are reported', () => {
  it('gives the Shannon limit of a channel', () => {
    // 1 MHz at 10 dB gives about 3.46 Mbit/s: log2(11) = 3.459.
    expect(shannonLimitBps(1, 10) / 1e6).toBeCloseTo(3.459, 2);
  });

  it('settles a contraction in a few iterations', () => {
    const result = fixedPoint((value) => 10 - 0.5 * value, 0, { maxIterations: 20 });
    expect(result.converged).toBe(true);
    expect(result.value).toBeCloseTo(6.667, 2);
  });

  it('reports non-convergence instead of a last iterate dressed as an answer', () => {
    const result = fixedPoint((value) => value + 1, 0, { maxIterations: 5 });
    expect(result.converged).toBe(false);
    expect(result.iterations).toBe(5);
  });

  it('under-relaxes, so an oscillation narrows rather than repeating', () => {
    const result = fixedPoint((value) => 10 - value, 0, { maxIterations: 30, relaxation: 0.5 });
    expect(result.converged).toBe(true);
    expect(result.value).toBeCloseTo(5, 3);
  });
});
