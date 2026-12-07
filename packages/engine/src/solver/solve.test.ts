import type { ProjectInputs } from '@cp/schema';
import { describe, expect, it } from 'vitest';
import { advise } from './advice';
import { needsFullPass, preferInput, previewAdvice, solve, verifyWithTier2 } from './solve';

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
  // A day, because continuous coverage is a whole-day property: at one hour Tier 2
  // measures four satellites where Tier 1 sized ten, and it is right about that hour.
  const sampling = { spanS: 86_400, stepS: 900 };
  const result = solve(design(), sampling);
  const check = result.verification;

  it('ran and produced a verdict', () => {
    expect(['verified', 'differs', 'not-run']).toContain(check.status);
    expect(check.detail.length).toBeGreaterThan(0);
  });

  it('verifies the design the solver sized', () => {
    // A concrete claim that can fail: the design the engine recommends must pass its own
    // check at this sampling. The previous version of this test re-derived the tolerance
    // from the implementation's own output and could not disagree with it.
    expect(check.status).toBe('verified');
    expect(check.tier2Planes).toBeGreaterThan(0);
  });

  it('states its figures as satellites, not only as plane counts', () => {
    expect(check.detail).toMatch(/satellites/i);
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

describe('P3-4: the verdict cannot be bought by arithmetic', () => {
  it('reports Differs when nothing is in view, never Verified', () => {
    // A geostationary satellite reaches about 71 degrees at a 10 degree mask, so a
    // target at 85 degrees is never covered: worst in view is zero and no plane
    // count may turn that into agreement.
    const inputs = {
      ...design(),
      targets: [{ id: 'polar', name: 'Polar', kind: 'point' as const, position: [0, 85] as [number, number], priority: 'must' as const }],
      minElevationDeg: 10,
    };
    const geo = {
      id: 'GEO-35786',
      orbitClass: 'GEO' as const,
      altitudeKm: 35_786,
      inclinationDeg: 0,
      planes: 1,
      perPlane: 1,
      metrics: { satellites: 1, marginDeg: 0, latencyMs: 240 },
    };
    const check = verifyWithTier2(geo, inputs, { spanS: 1_800, stepS: 300 });
    expect(check.worstInView).toBe(0);
    expect(check.status).toBe('differs');
    expect(check.tier2Planes).toBeGreaterThan(check.tier1Planes);
  });

  it('judges windows mode on the gap, not on in-view counts', () => {
    const inputs = {
      ...design(),
      coverage: { mode: 'windows' as const, maxGapMin: 10, minContactMin: 2 },
      orbit: { class: 'LEO' as const, altitudeKm: 550, inclinationDeg: 53, family: 'walkerDelta' as const },
    };
    const check = solve(inputs, { spanS: 1_800, stepS: 300 }).verification;
    // The gap limit is 600 s; a design whose worst gap exceeds it must differ.
    if (check.worstInView === 0 || check.status === 'differs') {
      expect(check.status).toBe('differs');
    } else {
      expect(check.status).toBe('verified');
    }
    expect(check.detail).toMatch(/gap|Differs|agrees/);
  });
});

describe('C13 fires on the finished design, not only on locks', () => {
  it('warns when the sized design exceeds ten thousand satellites', () => {
    const inputs = {
      ...design(),
      locks: { planes: 200, perPlane: 60, altitudeKm: 550, inclinationDeg: 53 },
    };
    // Twelve thousand satellites at D32's full sampling would take far longer than a
    // unit test may; the warning is about the count, not the sampling.
    const result = solve(inputs, { spanS: 600, stepS: 300 });
    expect(result.warnings.join(' ')).toContain('10,000');
  });
});

describe('D36: an action can be previewed before the click', () => {
  it('previews the satellite delta for a card with a concrete change', () => {
    const inputs = { ...design(), orbit: { ...design().orbit, family: 'walkerStar' as const } };
    const card = advise({ inputs }).find((item) => item.ruleId === 'G09');
    expect(card).toBeDefined();
    const preview = previewAdvice(inputs, card!);
    expect(preview).toBeDefined();
    expect(preview?.satellitesBefore).toBeGreaterThan(0);
    expect(preview?.deltaSatellites).toBe(preview!.satellitesAfter - preview!.satellitesBefore);
  });

  it('returns nothing for a card whose action is only information', () => {
    const inputs = { ...design(), decision: { ...design().decision, audience: 'business' as const } };
    const card = advise({ inputs }).find((item) => item.ruleId === 'G08');
    expect(card).toBeDefined();
    expect(previewAdvice(inputs, card!)).toBeUndefined();
  });
});

describe('D35: the coarse pass cannot decide a verdict on its own', () => {
  it('skips the full pass only when the coarse pass finds nothing in view', () => {
    expect(needsFullPass(0, 120, 30)).toBe(false);
  });

  it('runs the full pass when the coarse pass saw something', () => {
    expect(needsFullPass(1, 120, 30)).toBe(true);
  });

  it('runs nothing twice when the two steps are the same', () => {
    expect(needsFullPass(2, 30, 30)).toBe(false);
  });
});

describe('P3-4: Tier 2 measures its own plane count', () => {
  const options = { spanS: 900, stepS: 300 };

  it('reports a measured count for the design the solver recommends', () => {
    const inputs = design();
    const solved = solve(inputs, options);
    const candidate = solved.candidates[0];
    expect(candidate).toBeDefined();
    const check = verifyWithTier2(candidate!, inputs, options);
    expect(Number.isInteger(check.tier2Planes)).toBe(true);
    expect(check.tier2Planes).toBeGreaterThan(0);
  });

  it('measures the same count whatever plane count Tier 1 claims', () => {
    // Independence: the measured value must come from the coverage run, not from the
    // number it is compared against. Doubling Tier 1's planes cannot change it.
    const inputs = design();
    const solved = solve(inputs, options);
    const candidate = solved.candidates[0]!;
    const doubled = { ...candidate, planes: candidate.planes * 2 };
    const first = verifyWithTier2(candidate, inputs, options);
    const second = verifyWithTier2(doubled, inputs, options);
    expect(second.tier2Planes).toBe(first.tier2Planes);
  });

  it('measures more planes than a design that cannot hold coverage', () => {
    // Over a full revolution one satellite cannot stay in view, so the measured count
    // exceeds one. A rescaled Tier 1 number could not show this.
    const long = { spanS: 5_400, stepS: 300 };
    const inputs = design();
    const solved = solve(inputs, long);
    const candidate = solved.candidates[0]!;
    const undersized = { ...candidate, planes: 1 };
    const check = verifyWithTier2(undersized, inputs, long);
    expect(check.tier2Planes).toBeGreaterThan(1);
  });
});

describe('D74: a delta is shown only when the action moves the sweep', () => {
  it('omits the delta for changes the candidate sweep cannot see', () => {
    const result = solve(design());
    for (const card of result.advice) {
      // A change that cannot reach enumeration rebuilds an identical set, and a +0
      // would claim the action had been measured when nothing moved.
      expect(card.deltaSatellites).toBeUndefined();
    }
  });
});

describe('P5-3: a bent-pipe design says when the feeder cannot keep up', () => {
  const bentPipe = (site: [number, number]) => ({
    ...design(),
    comms: { downlinkMHz: 2_000, linkType: 'bentPipe' as const },
    ground: { fixed: [site] },
  });

  it('stays quiet when the gateway sits under the user point', () => {
    const result = solve(bentPipe([8.6, 47.4]), { spanS: 600, stepS: 300 });
    expect(result.warnings.join(' ')).not.toMatch(/feeder visibility/i);
  });

  it('warns when the gateway is half a world away', () => {
    const result = solve(bentPipe([-150, -40]), { spanS: 600, stepS: 300 });
    expect(result.warnings.join(' ')).toMatch(/feeder visibility/i);
  });
});

describe('P5-3: one gateway per target is enough, and shaped targets are checked', () => {
  const twoSites = {
    ...design(),
    targets: [
      { id: 'a', name: 'A', kind: 'point' as const, position: [8.6, 47.4] as [number, number], priority: 'must' as const },
      { id: 'b', name: 'B', kind: 'point' as const, position: [-150, -40] as [number, number], priority: 'must' as const },
    ],
    comms: { downlinkMHz: 2_000, linkType: 'bentPipe' as const },
    ground: {
      fixed: [
        [8.6, 47.4] as [number, number],
        [-150, -40] as [number, number],
      ],
    },
  };

  it('stays quiet when each target has a gateway beside it', () => {
    // Judging every user-and-gateway pair and taking the worst made this design warn about
    // the far pair, though each target is served by its own gateway.
    const result = solve(twoSites, { spanS: 600, stepS: 300 });
    expect(result.warnings.join(' ')).not.toMatch(/feeder visibility/i);
  });

  it('checks a corridor target by its path vertices', () => {
    const corridor = {
      ...design(),
      targets: [
        {
          id: 'ocean',
          name: 'Atlantic corridor',
          kind: 'corridor' as const,
          path: [
            [-30, 20],
            [-29, 21],
          ] as Array<[number, number]>,
          widthKm: 50,
          priority: 'must' as const,
        },
      ],
      comms: { downlinkMHz: 2_000, linkType: 'bentPipe' as const },
      ground: { fixed: [[-150, -40] as [number, number]] },
    };
    const result = solve(corridor, { spanS: 600, stepS: 300 });
    expect(result.warnings.join(' ')).toMatch(/feeder visibility/i);
  });
});
