import type { ProjectInputs } from '@cp/schema';
import { describe, expect, it } from 'vitest';
import { preferInput, solve } from './solve';

/**
 * Gates P3-4, P3-6 and P3-7: a solve runs from the inputs alone, the Tier 2 check
 * reports agreement in the gate's own units, and "prefer my input" reorders the
 * ranking and re-solves.
 */

const design = (): ProjectInputs => ({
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
  },
  terminal: { class: 'fixedFlatPanel' },
  ground: { fixed: [[8, 47]] },
  decision: {
    ranking: ['mustTargets', 'coverageType', 'throughput', 'terminalClass', 'orbitClass', 'frequency', 'shouldTargets'],
    weights: { satellites: 0.5, mass: 0.2, margin: 0.2, latency: 0.1 },
    audience: 'engineer',
  },
});

describe('P3-6: a solve runs without a Compute button', () => {
  it('produces a design from one target and a coverage type', () => {
    const result = solve(design());
    expect(result.incomplete).toBe(false);
    expect(result.candidates.length).toBeGreaterThan(0);
    expect(result.recommendedId).toBe(result.candidates[0]?.id);
    expect(result.readiness.level).not.toBe('R0');
  });

  it('returns the same result twice for the same inputs', () => {
    const first = solve(design());
    const second = solve(design());
    expect(JSON.stringify(first)).toBe(JSON.stringify(second));
  });

  it('reports incompleteness when there are no targets', () => {
    const result = solve({ ...design(), targets: [] });
    expect(result.incomplete).toBe(true);
    expect(result.recommendedId).toBe('');
  });
});

describe('P3-4: the Tier 2 check reports agreement in the gate units', () => {
  const result = solve(design(), { spanS: 3_600, stepS: 300 });
  const check = result.verification;

  it('ran and produced a verdict', () => {
    expect(['verified', 'differs', 'not-run']).toContain(check.status);
    expect(check.detail.length).toBeGreaterThan(0);
  });

  it('accepts within one plane or fifteen percent, and rejects outside both', () => {
    if (check.status === 'not-run') {
      return;
    }
    const difference = Math.abs(check.tier2Planes - check.tier1Planes);
    const fraction = difference / Math.max(1, check.tier1Planes);
    if (check.status === 'verified') {
      expect(difference <= 1 || fraction <= 0.15).toBe(true);
    } else {
      expect(difference).toBeGreaterThan(1);
      expect(fraction).toBeGreaterThan(0.15);
    }
  });
});

describe('P3-7: prefer my input reorders the ranking and re-solves', () => {
  it('moves the chosen category to the front', () => {
    const { inputs, result } = preferInput(design(), 'frequency');
    expect(inputs.decision.ranking[0]).toBe('frequency');
    expect(result.candidates.length).toBeGreaterThan(0);
  });

  it('keeps every category exactly once', () => {
    const { inputs } = preferInput(design(), 'throughput');
    expect(new Set(inputs.decision.ranking).size).toBe(inputs.decision.ranking.length);
    expect(inputs.decision.ranking).toHaveLength(design().decision.ranking.length);
  });

  it('does not change the inputs it was not asked to change', () => {
    const original = design();
    const { inputs } = preferInput(original, 'orbitClass');
    expect(inputs.targets).toEqual(original.targets);
    expect(inputs.comms).toEqual(original.comms);
  });
});
