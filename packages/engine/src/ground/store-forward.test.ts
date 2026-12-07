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

describe('P5-5: the engine against an independent fine-grained simulation', () => {
  /**
   * A deliberately separate implementation: one-second steps, no shared code with the
   * engine under test, so agreement is evidence rather than tautology.
   */
  const oracle = (input: {
    stepS: number;
    horizonS: number;
    arrivalBps: number;
    contacts: ReadonlyArray<{ startS: number; endS: number; capacityBps: number }>;
  }): { deliveredBits: number; latencyMeanS: number; peakStorageBits: number } => {
    const step = 1;
    const steps = Math.floor(input.horizonS / step);
    const queue: Array<{ arrivedAtS: number; bits: number }> = [];
    let deliveredBits = 0;
    let weighted = 0;
    let peakStorageBits = 0;
    for (let index = 0; index < steps; index += 1) {
      const now = index * step;
      if (input.arrivalBps > 0) {
        queue.push({ arrivedAtS: now, bits: input.arrivalBps * step });
      }
      peakStorageBits = Math.max(peakStorageBits, queue.reduce((sum, chunk) => sum + chunk.bits, 0));
      const capacity = input.contacts
        .filter((contact) => now >= contact.startS && now < contact.endS)
        .reduce((sum, contact) => sum + contact.capacityBps * step, 0);
      let left = capacity;
      while (left > 0 && queue.length > 0) {
        const head = queue[0]!;
        const take = Math.min(head.bits, left);
        head.bits -= take;
        left -= take;
        deliveredBits += take;
        weighted += (now - head.arrivedAtS) * take;
        if (head.bits <= 0) {
          queue.shift();
        }
      }
    }
    return { deliveredBits, latencyMeanS: deliveredBits === 0 ? 0 : weighted / deliveredBits, peakStorageBits };
  };

  it('agrees on delivered bits within one percent and latency within one step', () => {
    for (let seed = 1; seed <= 6; seed += 1) {
      const arrivalBps = 500_000 * seed;
      const contacts = [
        { startS: 1_200, endS: 1_800, capacityBps: 4_000_000 },
        { startS: 3_000, endS: 4_200, capacityBps: 8_000_000 },
      ];
      const input = { stepS: 60, horizonS: 3_600, arrivalBps, contacts };
      const fine = oracle(input);
      const coarse = simulateStoreForward(input);

      if (fine.deliveredBits === 0) {
        expect(coarse.deliveredBits).toBe(0);
        continue;
      }
      const deliveredGap = Math.abs(coarse.deliveredBits - fine.deliveredBits) / fine.deliveredBits;
      expect(deliveredGap).toBeLessThanOrEqual(0.01);
      expect(Math.abs(coarse.latencyMeanS - fine.latencyMeanS)).toBeLessThanOrEqual(input.stepS);
      expect(Math.abs(coarse.latencyMedianS - fine.latencyMeanS)).toBeLessThanOrEqual(input.stepS * 2);
      expect(coarse.latencyP95S).toBeGreaterThanOrEqual(coarse.latencyMedianS);
      expect(coarse.latencyMaxS).toBeGreaterThanOrEqual(coarse.latencyP95S);
      const storageGap = Math.abs(coarse.peakStorageBits - fine.peakStorageBits) / Math.max(1, fine.peakStorageBits);
      expect(storageGap).toBeLessThanOrEqual(0.01);
    }
  });
});
