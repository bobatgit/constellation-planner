import type { ProjectInputs } from '@cp/schema';
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { buildWalker, runCoverage } from '../orbit/coverage-run';
import {
  buildCandidates,
  dominates,
  paretoFrontier,
  scoreCandidate,
  selectTradeoffSet,
} from './candidates';

/**
 * Gate P3-3: the Pareto set has no dominated member, its size is 3 to 5 where the
 * engine can find that many, the recommendation has the top weighted score, and
 * all of it holds over 1,000 generated scenarios.
 */

const inputs = (latitude: number, mask: number): ProjectInputs => ({
  targets: [{ id: 't', name: 'Site', kind: 'point', position: [8.6, latitude], priority: 'must' }],
  coverage: { mode: 'continuous', nInView: 1 },
  orbit: { class: 'auto' },
  minElevationDeg: mask,
  decision: {
    ranking: ['mustTargets', 'coverageType', 'throughput', 'terminalClass', 'orbitClass', 'frequency', 'shouldTargets'],
    weights: { satellites: 0.25, mass: 0.25, margin: 0.25, latency: 0.25 },
    audience: 'engineer',
  },
});

describe('P3-3: Pareto properties over 1,000 scenarios', () => {
  it('never keeps a dominated candidate', () => {
    fc.assert(
      fc.property(
        fc.double({ min: -80, max: 80, noNaN: true }),
        fc.double({ min: 0, max: 60, noNaN: true }),
        (latitude, mask) => {
          const set = selectTradeoffSet(inputs(latitude, mask));
          for (const candidate of set.candidates) {
            for (const other of set.candidates) {
              if (candidate.id === other.id) {
                continue;
              }
              expect(dominates(other, candidate), `${other.id} dominates ${candidate.id}`).toBe(false);
            }
          }
          return true;
        },
      ),
      { numRuns: 1_000, seed: 20261206 },
    );
  });

  it('keeps at most five candidates and puts the recommendation first', () => {
    fc.assert(
      fc.property(
        fc.double({ min: -80, max: 80, noNaN: true }),
        fc.double({ min: 0, max: 60, noNaN: true }),
        (latitude, mask) => {
          const set = selectTradeoffSet(inputs(latitude, mask));
          if (set.candidates.length === 0) {
            // Emptiness is only allowed when nothing is feasible at all.
            expect(buildCandidates(inputs(latitude, mask))).toEqual([]);
            return true;
          }
          // The gate asks for 3 to 5 designs, and the ladders now cover LEO, MEO and
          // GEO, so the generated scenarios must reach three rather than merely one.
          expect(set.candidates.length).toBeGreaterThanOrEqual(3);
          expect(set.candidates.length).toBeLessThanOrEqual(5);
          expect(set.candidates[0]?.id).toBe(set.recommendedId);
          return true;
        },
      ),
      { numRuns: 1_000, seed: 20261206 },
    );
  });

  it('recommends the candidate with the top weighted score', () => {
    fc.assert(
      fc.property(
        fc.double({ min: -80, max: 80, noNaN: true }),
        fc.double({ min: 0, max: 60, noNaN: true }),
        fc.double({ min: 0, max: 1, noNaN: true }),
        (latitude, mask, satelliteWeight) => {
          const weights = { satellites: satelliteWeight, mass: 0, margin: 1 - satelliteWeight, latency: 0 };
          const set = selectTradeoffSet(inputs(latitude, mask), weights);
          if (set.candidates.length === 0) {
            return true;
          }
          // Score against the frontier the selection used, not the kept subset.
          const scores = set.frontier.map((candidate) => scoreCandidate(candidate, set.frontier, weights));
          const best = Math.max(...scores);
          expect(scoreCandidate(set.candidates[0]!, set.frontier, weights)).toBeCloseTo(best, 9);
          return true;
        },
      ),
      { numRuns: 1_000, seed: 20261206 },
    );
  });
});

describe('P3-3: the engine reaches the PRD set size where geometry allows', () => {
  it('offers at least three candidates for a mid-latitude target', () => {
    const set = selectTradeoffSet(inputs(47, 10));
    expect(set.candidates.length).toBeGreaterThanOrEqual(3);
  });

  it('reports the weights that have no metric in this phase', () => {
    const set = selectTradeoffSet(inputs(47, 10));
    expect(set.unusedWeights).toEqual(['mass']);
  });

  it('produces one frontier entry per non-dominated candidate', () => {
    const all = buildCandidates(inputs(47, 10));
    const frontier = paretoFrontier(all);
    expect(frontier.length).toBeLessThanOrEqual(all.length);
    expect(frontier.length).toBeGreaterThan(0);
  });

  it('excludes an orbit that cannot reach the target latitude', () => {
    // A 53 degree inclination cannot reach 85 degrees at a 5 degree mask, so that
    // candidate must not appear even though its altitude is valid.
    const polar = buildCandidates(inputs(85, 5));
    expect(polar.some((candidate) => candidate.inclinationDeg === 53)).toBe(false);
  });
});

describe('candidates follow the inputs', () => {
  it('filters to the chosen orbit class', () => {
    const variant = { ...inputs(47, 10), orbit: { class: 'MEO' as const } };
    const candidates = buildCandidates(variant);
    expect(candidates.length).toBeGreaterThan(0);
    expect(candidates.every((candidate) => candidate.orbitClass === 'MEO')).toBe(true);
  });

  it('uses a typed altitude instead of the table value', () => {
    const variant = { ...inputs(47, 10), orbit: { class: 'LEO' as const, altitudeKm: 900 } };
    const candidates = buildCandidates(variant);
    expect(candidates.some((candidate) => candidate.altitudeKm === 900)).toBe(true);
  });

  it('offers a locked layout exactly as locked', () => {
    const variant = {
      ...inputs(47, 10),
      locks: { planes: 12, perPlane: 2, altitudeKm: 550, inclinationDeg: 53 },
    };
    const candidates = buildCandidates(variant);
    const locked = candidates.find((candidate) => candidate.planes === 12 && candidate.perPlane === 2);
    expect(locked).toBeDefined();
    expect(locked?.metrics.satellites).toBe(24);
  });
});

describe('coverage type reaches sizing', () => {
  const base = inputs(48, 10);
  const points = [{ lonLat: [8.6, 48] as [number, number], exact: true }];

  it('recommends a different design when three satellites must stay in view', () => {
    const one = selectTradeoffSet({ ...base, coverage: { mode: 'continuous', nInView: 1 } });
    const three = selectTradeoffSet({ ...base, coverage: { mode: 'continuous', nInView: 3 } });
    const totalOf = (set: typeof one): number => {
      const chosen = set.candidates.find((candidate) => candidate.id === set.recommendedId);
      return chosen === undefined ? 0 : chosen.planes * chosen.perPlane;
    };
    // The id encodes orbit geometry, not size, so the size is what proves the request
    // reached the sizing.
    expect(`${totalOf(three)}`).not.toBe(`${totalOf(one)}`);
  });

  it('the three-in-view design really keeps three in view', () => {
    const three = selectTradeoffSet({ ...base, coverage: { mode: 'continuous', nInView: 3 } });
    const design = three.candidates.find((c) => c.id === three.recommendedId);
    expect(design).toBeDefined();
    const summary = runCoverage({
      satellites: buildWalker({
        totalSatellites: design!.planes * design!.perPlane,
        planes: design!.planes,
        phasing: 1,
        altitudeKm: design!.altitudeKm,
        inclinationDeg: design!.inclinationDeg,
      }),
      points,
      epochUnixSeconds: 1_797_000_000,
      spanS: 5_400,
      stepS: 30,
      minElevationDeg: 10,
    });
    expect(summary.worstInView).toBeGreaterThanOrEqual(3);
  });
});

describe('P3-3: 3 to 5 designs where the geometry allows', () => {
  const forClass = (orbitClass: 'LEO' | 'MEO' | 'GEO'): ProjectInputs => ({
    ...inputs(47, 10),
    orbit: { class: orbitClass },
  });

  it('offers 3 to 5 designs for LEO', () => {
    const set = selectTradeoffSet(forClass('LEO'));
    expect(set.candidates.length).toBeGreaterThanOrEqual(3);
    expect(set.candidates.length).toBeLessThanOrEqual(5);
  });

  it('offers 3 to 5 designs for MEO', () => {
    const set = selectTradeoffSet(forClass('MEO'));
    expect(set.candidates.length).toBeGreaterThanOrEqual(3);
    expect(set.candidates.length).toBeLessThanOrEqual(5);
  });

  it('offers the one GEO design there is, because a GEO has a single geometry', () => {
    // One altitude, one inclination and no split choice leaves nothing to trade
    // off; the gate's 3 to 5 cannot apply to a class with one geometry.
    const set = selectTradeoffSet(forClass('GEO'));
    expect(set.candidates.length).toBe(1);
  });
});

describe('P3-3: the coverage type reaches shaped targets too', () => {
  const polygon: ProjectInputs = {
    ...inputs(47, 10),
    targets: [
      {
        id: 'area',
        name: 'Area',
        kind: 'polygon' as const,
        polygon: [
          [
            [8.4, 47.2],
            [8.9, 47.2],
            [8.9, 47.7],
            [8.4, 47.7],
            [8.4, 47.2],
          ],
        ],
        priority: 'must' as const,
      },
    ],
  };

  it('sizes differently for three in view over a polygon', () => {
    const one = selectTradeoffSet({ ...polygon, coverage: { mode: 'continuous', nInView: 1 } });
    const three = selectTradeoffSet({ ...polygon, coverage: { mode: 'continuous', nInView: 3 } });
    const totalOf = (set: typeof one): number => {
      const chosen = set.candidates.find((candidate) => candidate.id === set.recommendedId);
      return chosen === undefined ? 0 : chosen.planes * chosen.perPlane;
    };
    // The measurement comes from the evaluation grid, so a target with no anchor point
    // still reaches the sizing; before this it silently returned the one-in-view design.
    expect(totalOf(three)).not.toBe(totalOf(one));
  });
});
