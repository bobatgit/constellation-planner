import type { ProjectInputs } from '@cp/schema';
import { describe, expect, it } from 'vitest';
import { longestPassS, resolveConflicts, ruleIds } from './conflicts';

/**
 * Gate P3-1: every conflict rule fires on its own fixture with the expected
 * override or warning, and the rule list matches the PRD.
 */

const base = (): ProjectInputs => ({
  targets: [{ id: 't1', name: 'Site', kind: 'point', position: [8.6, 47.37], priority: 'must' }],
  coverage: { mode: 'continuous', nInView: 1 },
  orbit: { class: 'auto' },
  decision: {
    ranking: ['mustTargets', 'coverageType', 'throughput', 'terminalClass', 'orbitClass', 'frequency', 'shouldTargets'],
    weights: { satellites: 0.25, mass: 0.25, margin: 0.25, latency: 0.25 },
    audience: 'engineer',
  },
});

const withComms = (extra: Partial<NonNullable<ProjectInputs['comms']>> = {}): ProjectInputs => ({
  ...base(),
  comms: { downlinkMHz: 2000, linkType: 'bentPipe', ...extra },
  ground: { fixed: [[8, 47]] },
});

describe('P3-1: the rule catalogue is complete', () => {
  it('implements C01 to C13 in order', () => {
    expect(ruleIds()).toEqual([
      'C01',
      'C02',
      'C03',
      'C04',
      'C05',
      'C06',
      'C07',
      'C08',
      'C09',
      'C10',
      'C11',
      'C12',
      'C13',
    ]);
  });
});

describe('P3-1: each rule fires on its fixture', () => {
  it('C01 moves GEO to auto when a target is beyond GEO visibility', () => {
    const inputs = { ...base(), orbit: { class: 'GEO' as const }, minElevationDeg: 10, targets: [{ id: 'p', name: 'Polar', kind: 'point' as const, position: [0, 80] as [number, number], priority: 'must' as const }] };
    const result = resolveConflicts(inputs);
    expect(result.overrides.some((item) => item.ruleId === 'C01')).toBe(true);
    expect(result.inputs.orbit.class).toBe('auto');
    expect(result.overrides[0]?.alternative).toContain('Lower the elevation mask');
  });

  it('C02 warns that GEO is always continuous', () => {
    const inputs = {
      ...base(),
      orbit: { class: 'GEO' as const },
      coverage: { mode: 'windows' as const, maxGapMin: 30, minContactMin: 2 },
    };
    const result = resolveConflicts(inputs);
    expect(result.warnings.join(' ')).toContain('always continuous');
  });

  it('C03 widens the channel past the Shannon limit', () => {
    const result = resolveConflicts(
      withComms({ channelMHz: 1, throughput: { bps: 1e9, basis: 'terminal' } }),
    );
    expect(result.overrides.some((item) => item.ruleId === 'C03')).toBe(true);
    expect(result.inputs.comms?.channelMHz).toBeGreaterThan(1);
  });

  it('C04 clamps the channel to the band allocation', () => {
    const result = resolveConflicts(withComms({ downlinkMHz: 12_000, channelMHz: 900 }));
    const clamp = result.overrides.find((item) => item.ruleId === 'C04');
    expect(clamp?.to).toBe('500');
    expect(result.inputs.comms?.channelMHz).toBe(500);
  });

  it('C05 moves a handheld direct-to-device link to LEO', () => {
    const result = resolveConflicts({
      ...withComms({ linkType: 'd2d' }),
      orbit: { class: 'GEO' as const },
      terminal: { class: 'handheld' },
    });
    expect(result.overrides.some((item) => item.ruleId === 'C05')).toBe(true);
  });

  it('C06 turns bent-pipe with no gateway into store-and-forward', () => {
    const inputs = withComms({ linkType: 'bentPipe' });
    const result = resolveConflicts({ ...inputs, ground: undefined });
    expect(result.inputs.comms?.linkType).toBe('storeForward');
  });

  it('C07 relaxes availability for Ka band at a low mask', () => {
    const result = resolveConflicts(
      withComms({ downlinkMHz: 20_000, availabilityPct: 99.95 }),
    );
    const relax = result.overrides.find((item) => item.ruleId === 'C07');
    expect(relax).toBeDefined();
    expect(result.inputs.comms?.availabilityPct).toBe(99.9);
  });

  it('C08 raises the altitude when the contact time is too long for the pass', () => {
    const inputs = {
      ...base(),
      coverage: { mode: 'windows' as const, maxGapMin: 30, minContactMin: 40 },
      orbit: { class: 'LEO' as const, altitudeKm: 400 },
    };
    const result = resolveConflicts(inputs);
    expect(result.overrides.some((item) => item.ruleId === 'C08')).toBe(true);
    expect(result.inputs.orbit.altitudeKm).toBeGreaterThan(400);
  });

  it('C09 sets the sun-synchronous inclination', () => {
    const inputs = { ...base(), orbit: { class: 'LEO' as const, altitudeKm: 700, sunSync: true, inclinationDeg: 45 } };
    const result = resolveConflicts(inputs);
    expect(result.overrides.some((item) => item.ruleId === 'C09')).toBe(true);
    expect(result.inputs.orbit.inclinationDeg).toBeGreaterThan(90);
  });

  it('C10 lets the altitude reclassify the orbit class', () => {
    const inputs = { ...base(), orbit: { class: 'LEO' as const, altitudeKm: 20_000 } };
    const result = resolveConflicts(inputs);
    expect(result.inputs.orbit.class).toBe('MEO');
  });

  it('C10 keeps a sub-300 km altitude in low Earth orbit', () => {
    const result = resolveConflicts({ ...base(), orbit: { class: 'MEO' as const, altitudeKm: 250 } });
    expect(result.inputs.orbit.class).toBe('LEO');
  });

  it('C11 splits throughput evenly when per-point demand is missing', () => {
    const result = resolveConflicts(
      withComms({ throughput: { bps: 1e6, basis: 'point' } }),
    );
    expect(result.overrides.some((item) => item.ruleId === 'C11')).toBe(true);
    expect(result.inputs.targets[0]?.demand?.value).toBe(1e6);
  });

  it('C12 warns about the inner radiation belt', () => {
    const inputs = { ...base(), orbit: { class: 'LEO' as const, altitudeKm: 2000 } };
    expect(resolveConflicts(inputs).warnings.join(' ')).toContain('radiation belt');
  });

  it('C13 warns above ten thousand satellites', () => {
    const inputs = { ...base(), locks: { planes: 200, perPlane: 60, altitudeKm: 550, inclinationDeg: 53 } };
    expect(resolveConflicts(inputs).warnings.join(' ')).toContain('10,000');
  });
});

describe('P3-1: clean inputs produce no overrides', () => {
  it('leaves a feasible design alone', () => {
    const result = resolveConflicts(withComms({ channelMHz: 40, users: 100 }));
    expect(result.overrides).toEqual([]);
  });
});

describe('P3-1: reordering the ranking flips the outcome', () => {
  const kaHighAvailability = (ranking: ProjectInputs['decision']['ranking']): ProjectInputs => ({
    ...withComms({ downlinkMHz: 20_000, availabilityPct: 99.95 }),
    minElevationDeg: 10,
    decision: { ...base().decision, ranking },
  });

  it('makes availability give way when must-cover targets rank first', () => {
    const inputs = kaHighAvailability([
      'mustTargets',
      'coverageType',
      'throughput',
      'terminalClass',
      'orbitClass',
      'frequency',
      'shouldTargets',
    ]);
    const result = resolveConflicts(inputs);
    const change = result.overrides.find((item) => item.ruleId === 'C07');
    expect(change?.input).toBe('comms.availabilityPct');
  });

  it('makes the elevation mask give way when frequency ranks first', () => {
    const inputs = kaHighAvailability([
      'frequency',
      'mustTargets',
      'coverageType',
      'throughput',
      'terminalClass',
      'orbitClass',
      'shouldTargets',
    ]);
    const result = resolveConflicts(inputs);
    // The mask cannot be resized without the rain model, so the engine warns
    // rather than emitting a no-op override.
    expect(result.overrides.some((item) => item.ruleId === 'C07')).toBe(false);
    expect(result.warnings.join(' ')).toContain('rain model');
    expect(result.inputs.comms?.availabilityPct).toBe(99.95);
  });
});

describe('C08 reaches the requested contact time, not near it', () => {
  it('raises the altitude until the longest pass is long enough', () => {
    const inputs = {
      ...base(),
      coverage: { mode: 'windows' as const, maxGapMin: 30, minContactMin: 30 },
      orbit: { class: 'LEO' as const, altitudeKm: 400 },
      minElevationDeg: 10,
    };
    const result = resolveConflicts(inputs);
    const raised = result.inputs.orbit.altitudeKm as number;
    expect(raised).toBeGreaterThan(400);
    // The pass at the raised altitude must meet the request, which the earlier
    // proportional raise did not guarantee.
    const seconds = longestPassS(raised, 10);
    expect(seconds / 60).toBeGreaterThanOrEqual(30);
  });
});

describe('P3-1: the ranking decides what gives way (PRD 5.3)', () => {
  const ranking = (order: string[]): ProjectInputs['decision']['ranking'] =>
    order as ProjectInputs['decision']['ranking'];

  const defaultOrder = ['mustTargets', 'coverageType', 'throughput', 'terminalClass', 'orbitClass', 'frequency', 'shouldTargets'];
  const orbitFirst = ['mustTargets', 'orbitClass', 'coverageType', 'throughput', 'terminalClass', 'frequency', 'shouldTargets'];

  const d2d = (order: string[]): ProjectInputs => ({
    ...withComms({ linkType: 'd2d' }),
    orbit: { class: 'MEO', altitudeKm: 20_200 },
    terminal: { class: 'handheld' },
    decision: { ...base().decision, ranking: ranking(order) },
  });

  it('C05 changes the orbit class when the orbit is ranked lower', () => {
    const result = resolveConflicts(d2d(defaultOrder));
    expect(result.overrides.find((item) => item.ruleId === 'C05')?.input).toBe('orbit.class');
    expect(result.inputs.orbit.class).toBe('LEO');
    expect(result.inputs.terminal?.class).toBe('handheld');
  });

  it('C05 raises the terminal class when the terminal is ranked lower', () => {
    const result = resolveConflicts(d2d(orbitFirst));
    expect(result.overrides.find((item) => item.ruleId === 'C05')?.input).toBe('terminal.class');
    expect(result.inputs.terminal?.class).toBe('portableFlatPanel');
    expect(result.inputs.orbit.class).toBe('MEO');
  });

  const windows = (order: string[]): ProjectInputs => ({
    ...base(),
    coverage: { mode: 'windows', maxGapMin: 30, minContactMin: 40 },
    orbit: { class: 'LEO', altitudeKm: 300 },
    minElevationDeg: 10,
    decision: { ...base().decision, ranking: ranking(order) },
  });

  it('C08 raises the altitude when the coverage type is ranked higher', () => {
    const result = resolveConflicts(windows(defaultOrder));
    const override = result.overrides.find((item) => item.ruleId === 'C08');
    expect(override?.input).toBe('orbit.altitudeKm');
    expect(result.inputs.orbit.altitudeKm ?? 0).toBeGreaterThan(300);
  });

  it('C08 warns instead when the altitude is ranked higher', () => {
    const result = resolveConflicts(windows(orbitFirst));
    expect(result.overrides.some((item) => item.ruleId === 'C08')).toBe(false);
    expect(result.warnings.join(' ')).toMatch(/shorten the contact/i);
  });
});

describe('P3-1: the ranking decides the demand-and-basis conflict too', () => {
  const throughputPoint = (order: string[]): ProjectInputs => ({
    ...withComms({ throughput: { basis: 'point', bps: 1_000_000 } }),
    decision: {
      ...base().decision,
      ranking: order as ProjectInputs['decision']['ranking'],
    },
  });

  it('C11 fills the missing demand when the demand is ranked lower', () => {
    const result = resolveConflicts(
      throughputPoint(['mustTargets', 'coverageType', 'throughput', 'terminalClass', 'orbitClass', 'frequency', 'shouldTargets']),
    );
    expect(result.overrides.find((item) => item.ruleId === 'C11')?.input).toBe('targets.demand');
    expect(result.inputs.targets[0]?.demand).toBeDefined();
  });

  it('C11 warns instead when the throughput is ranked lower', () => {
    const result = resolveConflicts(
      throughputPoint(['mustTargets', 'shouldTargets', 'coverageType', 'throughput', 'terminalClass', 'orbitClass', 'frequency']),
    );
    expect(result.overrides.some((item) => item.ruleId === 'C11')).toBe(false);
    expect(result.warnings.join(' ')).toMatch(/change the basis/i);
  });
});

describe('P5-8: an ocean corridor with bent-pipe switches to store-and-forward', () => {
  it('fires C06 when no gateway site exists', () => {
    const inputs: ProjectInputs = {
      ...base(),
      targets: [
        {
          id: 'ocean',
          name: 'Atlantic corridor',
          kind: 'corridor',
          path: [
            [-30, 20],
            [-29, 21],
          ],
          widthKm: 50,
          priority: 'must',
        },
      ],
      comms: { downlinkMHz: 2_000, linkType: 'bentPipe' },
      ground: undefined,
    };
    const result = resolveConflicts(inputs);
    const override = result.overrides.find((item) => item.ruleId === 'C06');
    expect(override).toBeDefined();
    expect(override?.to).toBe('storeForward');
    expect(result.inputs.comms?.linkType).toBe('storeForward');
    expect(result.warnings.join(' ')).toMatch(/gateway/i);
  });

  it('leaves a bent-pipe design alone when a gateway is given', () => {
    const inputs: ProjectInputs = {
      ...base(),
      targets: [
        {
          id: 'ocean',
          name: 'Atlantic corridor',
          kind: 'corridor',
          path: [
            [-30, 20],
            [-29, 21],
          ],
          widthKm: 50,
          priority: 'must',
        },
      ],
      comms: { downlinkMHz: 2_000, linkType: 'bentPipe' },
      ground: { fixed: [[-29.5, 20.5]] },
    };
    const result = resolveConflicts(inputs);
    expect(result.overrides.some((item) => item.ruleId === 'C06')).toBe(false);
    expect(result.inputs.comms?.linkType).toBe('bentPipe');
  });
});
