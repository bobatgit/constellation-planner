import { describe, expect, it } from 'vitest';
import { simulateStoreForward } from './store-forward';

/**
 * Gate P5-5: the time-stepped engine against hand-worked cases. Storage is the peak
 * backlog, latency is the wait a user sees, and overflow is reported rather than hidden.
 */

describe('W5.7: a satellite with one contact per hour', () => {
  it('holds data for the gap and delivers it when the contact opens', () => {
    // 1 Mbit/s arriving for 3,600 s is 3.6 Gbit, but the contact opens at 3,540 s, so the
    // backlog peaks at 59 minutes of arrivals before the drain begins.
    const result = simulateStoreForward({
      stepS: 60,
      horizonS: 3_600,
      arrivalBps: 1_000_000,
      contacts: [{ startS: 3_540, endS: 3_600, capacityBps: 100_000_000 }],
    });
    expect(result.peakStorageBits).toBeCloseTo(3.54e9, -6);
    expect(result.overflowed).toBe(false);
    // Data arriving at the start waited nearly the whole hour.
    expect(result.latencyMaxS).toBeGreaterThan(3_000);
    expect(result.latencyMeanS).toBeGreaterThan(1_500);
  });

  it('delivers immediately when the contact is always open', () => {
    const result = simulateStoreForward({
      stepS: 60,
      horizonS: 600,
      arrivalBps: 1_000_000,
      contacts: [{ startS: 0, endS: 600, capacityBps: 10_000_000 }],
    });
    expect(result.peakStorageBits).toBeLessThan(2e9);
    expect(result.latencyMaxS).toBeLessThanOrEqual(120);
  });

  it('drops the oldest data when storage overflows, and says so', () => {
    const result = simulateStoreForward({
      stepS: 60,
      horizonS: 3_600,
      arrivalBps: 1_000_000,
      contacts: [],
      storageBits: 1e9,
    });
    expect(result.overflowed).toBe(true);
    expect(result.droppedBits).toBeGreaterThan(0);
    expect(result.peakStorageBits).toBeLessThanOrEqual(1e9);
  });

  it('delivers nothing without a contact', () => {
    const result = simulateStoreForward({ stepS: 60, horizonS: 600, arrivalBps: 1_000_000, contacts: [] });
    expect(result.deliveredBits).toBe(0);
    expect(result.latencyMeanS).toBe(0);
  });

  it('never delivers more than the contacts provide', () => {
    const result = simulateStoreForward({
      stepS: 60,
      horizonS: 600,
      arrivalBps: 10_000_000,
      contacts: [{ startS: 0, endS: 120, capacityBps: 1_000_000 }],
    });
    // Two minutes at 1 Mbit/s is 120 Mbit, whatever the arrivals were.
    expect(result.deliveredBits).toBeLessThanOrEqual(120_000_000);
  });

  it('refuses a scenario it cannot simulate', () => {
    expect(() => simulateStoreForward({ stepS: 0, horizonS: 600, arrivalBps: 1, contacts: [] })).toThrow(/positive/);
    expect(() => simulateStoreForward({ stepS: 60, horizonS: 0, arrivalBps: 1, contacts: [] })).toThrow(/positive/);
    expect(() => simulateStoreForward({ stepS: 60, horizonS: 60, arrivalBps: -1, contacts: [] })).toThrow(/negative/);
  });
});
