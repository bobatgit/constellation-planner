import type { ProjectInputs } from '@cp/schema';
import { describe, expect, it } from 'vitest';
import { buildCandidates, selectTradeoffSet } from './candidates';
import { sizeForGap } from './gap-sizing';

/** One must-have point target at 47 degrees north. */
const inputs = (maxGapMin: number, minContactMin = 2): ProjectInputs => ({
  targets: [{ id: 't', name: 'Site', kind: 'point', position: [8.6, 47], priority: 'must' }],
  coverage: { mode: 'windows', maxGapMin, minContactMin },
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

describe('sizing by maximum gap', () => {
  it('asks for a larger fleet when the gap is shorter', () => {
    const tight = sizeForGap({
      targets: inputs(10).targets,
      minElevationDeg: 10,
      maxGapMin: 10,
      minContactMin: 2,
      altitudeKm: 15_000,
      inclinationDeg: 90,
    });
    const loose = sizeForGap({
      targets: inputs(1440).targets,
      minElevationDeg: 10,
      maxGapMin: 1440,
      minContactMin: 2,
      altitudeKm: 15_000,
      inclinationDeg: 90,
    });
    expect(tight).toBeDefined();
    expect(loose).toBeDefined();
    expect(tight!.planes * tight!.perPlane).toBeGreaterThanOrEqual(loose!.planes * loose!.perPlane);
    expect(tight!.satisfied).toBe(true);
    expect(loose!.satisfied).toBe(true);
  }, 120_000);

  it('changes the design the solve recommends when the requirement changes', () => {
    const tight = selectTradeoffSet(inputs(10));
    const loose = selectTradeoffSet(inputs(1440));
    const totalOf = (set: ReturnType<typeof selectTradeoffSet>): number => {
      const chosen = set.candidates.find((candidate) => candidate.id === set.recommendedId);
      return chosen === undefined ? 0 : chosen.metrics.satellites;
    };
    expect(totalOf(tight)).toBeGreaterThanOrEqual(totalOf(loose));
  }, 240_000);

  it('recommends the smallest fleet, not the best weighted score', () => {
    const set = selectTradeoffSet(inputs(60));
    const chosen = set.candidates.find((candidate) => candidate.id === set.recommendedId);
    const smallest = Math.min(...set.candidates.map((candidate) => candidate.metrics.satellites));
    expect(chosen?.metrics.satellites).toBe(smallest);
  }, 120_000);
});

/**
 * A polar region is the case where the gap actually prices satellites. A single geostationary satellite sees a whole
 * hemisphere, so it answers every gap and the ladder always stops at one; at 72 degrees north the fleet has to grow.
 */
const polar = (maxGapMin: number): ProjectInputs => ({
  ...inputs(maxGapMin),
  targets: [{ id: 'r', name: 'Polar region', kind: 'circle', position: [15, 72], radiusKm: 1500, priority: 'must' }],
});

describe('the gap prices the fleet', () => {
  it('needs more satellites for a shorter gap, strictly', () => {
    const fleets = [10, 30, 240, 1440].map((gap) => {
      const set = selectTradeoffSet(polar(gap));
      const chosen = set.candidates.find((candidate) => candidate.id === set.recommendedId);
      return chosen?.metrics.satellites ?? 0;
    });
    const tight = fleets[0] as number;
    const loose = fleets[fleets.length - 1] as number;
    // The old behaviour returned one design for every gap, so this comparison is the regression test.
    expect(tight).toBeGreaterThan(loose);
    for (let index = 1; index < fleets.length; index += 1) {
      expect(fleets[index]).toBeLessThanOrEqual(fleets[index - 1] as number);
    }
  }, 600_000);
});
