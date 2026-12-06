import type { ProjectInputs } from '@cp/schema';
import { describe, expect, it } from 'vitest';
import { computeReadiness } from './index';

/**
 * Gate P1-6: readiness levels are correct for 20 fixtures, from PRD section 5.2
 * with the level column of the PRD section 2 tables.
 */

const base = (): ProjectInputs => ({
  targets: [{ id: 't1', name: 'Site', kind: 'point', position: [8.6, 47.37], priority: 'must' }],
  coverage: { mode: 'continuous', nInView: 1 },
  orbit: { class: 'auto' },
  decision: { ranking: ['mustTargets', 'coverageType', 'throughput', 'terminalClass', 'orbitClass', 'frequency', 'shouldTargets'], weights: { satellites: 0.25, mass: 0.25, margin: 0.25, latency: 0.25 }, audience: 'engineer' },
});

const withComms = (extra: Partial<NonNullable<ProjectInputs['comms']>> = {}): ProjectInputs => ({
  ...base(),
  comms: { downlinkMHz: 2000, linkType: 'bentPipe', ...extra },
});

const withTerminal = (inputs: ProjectInputs): ProjectInputs => ({
  ...inputs,
  terminal: { class: 'handheld' },
});

const cases: Array<[string, ProjectInputs, string]> = [
  ['no targets', { ...base(), targets: [] }, 'R0'],
  ['one target', base(), 'R1'],
  ['three targets', { ...base(), targets: [1, 2, 3].map((n) => ({ id: `t${n}`, name: `T${n}`, kind: 'point' as const, position: [8 + n, 47] as [number, number], priority: 'must' as const })) }, 'R1'],
  ['comms without terminal', withComms(), 'R1'],
  ['terminal without comms', withTerminal(base()), 'R1'],
  ['comms and terminal, no channel or throughput', withTerminal(withComms()), 'R1'],
  ['channel width only', withTerminal(withComms({ channelMHz: 40 })), 'R2'],
  ['throughput only', withTerminal(withComms({ throughput: { bps: 1_000_000, basis: 'terminal' } })), 'R2'],
  ['R2 plus users', withTerminal(withComms({ channelMHz: 40, users: 100 })), 'R2'],
  ['R2 plus gateway, no users', { ...withTerminal(withComms({ channelMHz: 40 })), ground: { fixed: [[8, 47]] } }, 'R2'],
  ['R3 with users and gateway', { ...withTerminal(withComms({ channelMHz: 40, users: 100 })), ground: { fixed: [[8, 47]] } }, 'R3'],
  ['R3 with per-target demand and gateway', { ...withTerminal(withComms({ channelMHz: 40 })), ground: { fixed: [[8, 47]] }, targets: [{ id: 't1', name: 'S', kind: 'point', position: [8.6, 47.37], priority: 'must', demand: { value: 50, unit: 'users' } }] }, 'R3'],
  ['R2 with demand but no gateway', { ...withTerminal(withComms({ channelMHz: 40 })), targets: [{ id: 't1', name: 'S', kind: 'point', position: [8.6, 47.37], priority: 'must', demand: { value: 50, unit: 'users' } }] }, 'R2'],
  ['store-and-forward without data', withTerminal(withComms({ channelMHz: 40, users: 10, linkType: 'storeForward' })), 'R2'],
  ['store-and-forward with data and users', withTerminal(withComms({ channelMHz: 40, users: 10, linkType: 'storeForward', storeForward: { mbPerTerminalDay: 20, maxLatencyMin: 90 } })), 'R3'],
  ['windows coverage, R2', { ...withTerminal(withComms({ channelMHz: 40, users: 10 })), coverage: { mode: 'windows', maxGapMin: 30, minContactMin: 2 }, ground: { fixed: [[8, 47]] } }, 'R3'],
  ['corridor target', { ...withTerminal(withComms({ channelMHz: 40 })), targets: [{ id: 'c', name: 'Route', kind: 'corridor', path: [[8, 47], [9, 48]], widthKm: 100, priority: 'should' }] }, 'R2'],
  ['region target', { ...withTerminal(withComms({ channelMHz: 40 })), targets: [{ id: 'r', name: 'Area', kind: 'region', regionCode: 'CH', priority: 'must' }] }, 'R2'],
  ['zero users is not R3', { ...withTerminal(withComms({ channelMHz: 40, users: 0 })), ground: { fixed: [[8, 47]] } }, 'R2'],
  ['R3 without gateways but with users', withTerminal(withComms({ channelMHz: 40, users: 10 })), 'R2'],
];

describe('readiness levels', () => {
  it.each(cases)('%s is %s', (_name, inputs, expected) => {
    expect(computeReadiness(inputs).level).toBe(expected);
  });

  it('suggests the next input at every level below R3', () => {
    for (const [name, inputs] of cases) {
      const result = computeReadiness(inputs);
      if (result.level === 'R3') {
        expect(result.next, name).toBeUndefined();
      } else {
        expect(result.next?.field.length, name).toBeGreaterThan(0);
        expect(result.next?.message.length, name).toBeGreaterThan(0);
      }
    }
  });
});
