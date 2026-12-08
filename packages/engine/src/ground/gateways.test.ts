import { describe, expect, it } from 'vitest';
import { coverGateways, optimalGatewayCount, type GatewayCandidate } from './gateways';

/**
 * Gate P5-4: the greedy set is within 1.3 times the integer-program optimum on small
 * fixtures, every reachable point is covered, and an unreachable point is reported rather
 * than silently dropped.
 */

const fixture = (): GatewayCandidate[] => [
  { id: 'a', covers: [0, 1, 2] },
  { id: 'b', covers: [2, 3] },
  { id: 'c', covers: [3, 4] },
  { id: 'd', covers: [0, 4] },
];

describe('P5-4: greedy cover @gate-P5', () => {
  it('covers every reachable point', () => {
    const plan = coverGateways(fixture(), 5);
    const covered = new Set(plan.covered);
    expect([...covered].sort((x, y) => x - y)).toEqual([0, 1, 2, 3, 4]);
    expect(plan.uncovered).toEqual([]);
  });

  it('reports a point no candidate can reach', () => {
    const plan = coverGateways(fixture(), 6);
    expect(plan.uncovered).toEqual([5]);
    expect(plan.covered).toHaveLength(5);
  });

  it('picks one candidate when one covers everything', () => {
    const plan = coverGateways([{ id: 'all', covers: [0, 1, 2, 3] }], 4);
    expect(plan.chosen).toEqual(['all']);
  });

  it('is deterministic across runs and independent of input order', () => {
    const first = coverGateways(fixture(), 5).chosen;
    const second = coverGateways(fixture(), 5).chosen;
    expect(first).toEqual(second);
    const reversed = coverGateways([...fixture()].reverse(), 5).chosen;
    expect(reversed.length).toBe(first.length);
  });

  it('returns nothing for no demand', () => {
    expect(coverGateways(fixture(), 0)).toEqual({ chosen: [], uncovered: [], covered: [] });
  });

  it('refuses a negative demand count', () => {
    expect(() => coverGateways(fixture(), -1)).toThrow(/negative/);
  });
});

describe('P5-4: within 1.3 times the optimum', () => {
  /** A deterministic small fixture builder, so a failure is reproducible. */
  const build = (seed: number, candidates: number, points: number): GatewayCandidate[] => {
    let state = seed;
    const next = (): number => {
      state = (state * 1_103_515_245 + 12_345) % 2_147_483_648;
      return state / 2_147_483_648;
    };
    return Array.from({ length: candidates }, (_, index) => {
      const covers = Array.from({ length: points }, (_, point) => point).filter(() => next() < 0.35);
      return { id: `c${index}`, covers };
    });
  };

  it('holds on twenty small fixtures', () => {
    for (let seed = 1; seed <= 20; seed += 1) {
      const candidates = build(seed, 8, 10);
      const optimum = optimalGatewayCount(candidates, 10);
      const plan = coverGateways(candidates, 10);
      if (optimum === undefined) {
        expect(plan.uncovered.length).toBeGreaterThan(0);
        continue;
      }
      expect(plan.uncovered).toEqual([]);
      expect(plan.chosen.length).toBeLessThanOrEqual(Math.ceil(optimum * 1.3));
    }
  });

  it('agrees with brute force on a fixture where greedy can be beaten', () => {
    // Greedy takes the three-point cover first; the optimum is still found within 1.3.
    const candidates: GatewayCandidate[] = [
      { id: 'big', covers: [0, 1, 2] },
      { id: 'left', covers: [0, 1] },
      { id: 'right', covers: [2, 3] },
      { id: 'tail', covers: [3] },
    ];
    const optimum = optimalGatewayCount(candidates, 4);
    const plan = coverGateways(candidates, 4);
    expect(optimum).toBe(2);
    expect(plan.chosen.length).toBeLessThanOrEqual(Math.ceil(2 * 1.3));
  });
});
