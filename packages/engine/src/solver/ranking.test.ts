import type { ProjectInputs } from '@cp/schema';
import { describe, expect, it } from 'vitest';
import { resolveConflicts } from './conflicts';
import { solve } from './solve';

/**
 * Gates P3-2 and P3-5: the ranking rules hold on the overrides the engine
 * actually produces, and a solve is fast enough to run on every edit.
 */

const base = (): ProjectInputs => ({
  targets: [{ id: 't', name: 'Site', kind: 'point', position: [8.6, 47], priority: 'must' }],
  coverage: { mode: 'continuous', nInView: 1 },
  orbit: { class: 'auto' },
  minElevationDeg: 10,
  comms: {
    downlinkMHz: 12_000,
    channelMHz: 40,
    linkType: 'bentPipe',
    availabilityPct: 99.5,
    throughput: { bps: 1e6, basis: 'terminal' },
    users: 100,
  },
  terminal: { class: 'fixedFlatPanel' },
  ground: { fixed: [[8, 47]] },
  decision: {
    ranking: ['mustTargets', 'coverageType', 'throughput', 'terminalClass', 'orbitClass', 'frequency', 'shouldTargets'],
    weights: { satellites: 0.5, mass: 0.2, margin: 0.2, latency: 0.1 },
    audience: 'engineer',
  },
});

/** Rank of the category each overridable input belongs to, PRD 5.3. */
const RANK: Record<string, number> = {
  'targets.demand': 3,
  'orbit.class': 5,
  'orbit.altitudeKm': 5,
  'orbit.inclinationDeg': 5,
  'comms.channelMHz': 6,
  'comms.linkType': 2,
  'comms.availabilityPct': 6,
  minElevationDeg: 1,
};

describe('P3-2: the ranking rules hold on real overrides', () => {
  it('never relaxes physics and never moves a must-cover target', () => {
    const fixtures: ProjectInputs[] = [
      { ...base(), orbit: { class: 'GEO' }, targets: [{ id: 'p', name: 'P', kind: 'point', position: [0, 80], priority: 'must' }] },
      { ...base(), orbit: { class: 'LEO', altitudeKm: 20_000 } },
      { ...base(), orbit: { class: 'LEO', altitudeKm: 2000 } },
      { ...base(), orbit: { class: 'LEO', altitudeKm: 700, sunSync: true, inclinationDeg: 45 } },
      { ...base(), ground: undefined },
      { ...base(), comms: { ...base().comms!, channelMHz: 900 } },
    ];

    for (const inputs of fixtures) {
      const result = resolveConflicts(inputs);
      for (const item of result.overrides) {
        // Nothing may change a target's position or priority: those sit at rank 1
        // and the PRD forbids relaxing them, only re-running.
        expect(item.input.startsWith('targets.position')).toBe(false);
        expect(item.input.startsWith('targets.priority')).toBe(false);
        if (item.input === 'targets.demand') {
          continue;
        }
        // Every overridden input belongs to a ranked category below physics.
        const rank = RANK[item.input];
        expect(rank, item.input).toBeDefined();
        expect(rank as number).toBeGreaterThan(0);
      }
    }
  });

  it('lets a specific number beat a category', () => {
    // C10: the altitude is a number and the orbit class is a category, so the
    // class follows the altitude rather than the altitude being forced upward.
    const result = resolveConflicts({ ...base(), orbit: { class: 'LEO', altitudeKm: 20_000 } });
    const change = result.overrides.find((item) => item.ruleId === 'C10');
    expect(change?.input).toBe('orbit.class');
    expect(result.inputs.orbit.altitudeKm).toBe(20_000);
  });

  it('makes the smallest change that resolves the conflict', () => {
    // C04 clamps to the allocation exactly, not below it.
    const result = resolveConflicts({ ...base(), comms: { ...base().comms!, downlinkMHz: 12_000, channelMHz: 900 } });
    expect(result.inputs.comms?.channelMHz).toBe(500);
  });

  it('records the input, both values, a reason and an alternative', () => {
    const result = resolveConflicts({ ...base(), orbit: { class: 'LEO', altitudeKm: 20_000 } });
    for (const item of result.overrides) {
      expect(item.input.length).toBeGreaterThan(0);
      expect(item.from.length).toBeGreaterThan(0);
      expect(item.to.length).toBeGreaterThan(0);
      expect(item.reason.length).toBeGreaterThan(10);
      expect(item.alternative.length).toBeGreaterThan(10);
    }
  });
});

describe('P3-5: a solve is fast enough to run on every edit', () => {
  it('answers inside 100 ms at p95 over 100 solves', () => {
    const inputs = base();
    const timings: number[] = [];
    for (let index = 0; index < 100; index += 1) {
      const started = performance.now();
      solve(inputs, { spanS: 1_800, stepS: 300 });
      timings.push(performance.now() - started);
    }
    timings.sort((a, b) => a - b);
    const p95 = timings[Math.floor(timings.length * 0.95)] as number;
    console.log(`bench: solve p95 ${p95.toFixed(1)} ms, median ${(timings[50] as number).toFixed(1)} ms`);
    expect(p95).toBeLessThan(100);
  });
});
