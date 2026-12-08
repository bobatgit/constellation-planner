import type { ProjectInputs } from '@cp/schema';
import { describe, expect, it } from 'vitest';
import { adviceRuleIds, advise } from './advice';

/**
 * Gate P3-8: every advisor rule fires on its fixture, and none of thirty clean
 * designs triggers a single card.
 */

const clean = (): ProjectInputs => ({
  targets: [{ id: 't', name: 'Site', kind: 'point', position: [8.6, 47], priority: 'must' }],
  coverage: { mode: 'continuous', nInView: 1 },
  orbit: { class: 'LEO', altitudeKm: 550, inclinationDeg: 53, family: 'walkerDelta' },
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
    weights: { satellites: 0.25, mass: 0.25, margin: 0.25, latency: 0.25 },
    audience: 'engineer',
  },
});

const idsFor = (inputs: ProjectInputs): string[] => advise({ inputs }).map((card) => card.ruleId);

describe('P3-8: the advisor catalogue is complete', () => {
  it('implements G01 to G10 in order', () => {
    expect(adviceRuleIds()).toEqual(['G01', 'G02', 'G03', 'G04', 'G05', 'G06', 'G07', 'G08', 'G09', 'G10']);
  });

  it('returns at most five cards, largest effect first', () => {
    const cards = advise({ inputs: { ...clean(), minElevationDeg: 55 } });
    expect(cards.length).toBeLessThanOrEqual(5);
    for (let index = 1; index < cards.length; index += 1) {
      expect((cards[index - 1] as { effect: number }).effect).toBeGreaterThanOrEqual(
        (cards[index] as { effect: number }).effect,
      );
    }
  });
});

describe('P3-8: each rule fires on its fixture', () => {
  it('G01 when targets sit beyond the coverage limit', () => {
    const inputs = { ...clean(), orbit: { class: 'LEO' as const, altitudeKm: 550, inclinationDeg: 20, family: 'walkerDelta' as const } };
    expect(idsFor(inputs)).toContain('G01');
  });

  it('G01 states the design inclination and the inclination the target needs, in words', () => {
    const inputs = { ...clean(), orbit: { class: 'LEO' as const, altitudeKm: 550, inclinationDeg: 20, family: 'walkerDelta' as const } };
    const card = advise({ inputs }).find((entry) => entry.ruleId === 'G01');
    expect(card?.detail).toMatch(/needs an inclination of at least \d+°/);
    expect(card?.detail).toMatch(/its inclination is 20°/);
  });

  it('G02 for Ka band at high availability', () => {
    const inputs = clean();
    expect(idsFor({ ...inputs, comms: { ...inputs.comms!, downlinkMHz: 20_000, availabilityPct: 99.95 } })).toContain('G02');
  });

  it('G03 for a high-debris altitude', () => {
    const inputs = clean();
    expect(idsFor({ ...inputs, orbit: { ...inputs.orbit, altitudeKm: 800 } })).toContain('G03');
  });

  it('G04 when a bent-pipe design needs many gateways', () => {
    const inputs = clean();
    const sites: Array<[number, number]> = Array.from({ length: 10 }, (_, index) => [index, 40 + index] as [number, number]);
    expect(idsFor({ ...inputs, ground: { fixed: sites } })).toContain('G04');
  });

  it('G05 in windows mode at a low altitude', () => {
    const inputs = clean();
    expect(
      idsFor({ ...inputs, coverage: { mode: 'windows', maxGapMin: 30, minContactMin: 2 } }),
    ).toContain('G05');
  });

  it('G06 for a handheld direct-to-device link', () => {
    const inputs = clean();
    expect(
      idsFor({ ...inputs, comms: { ...inputs.comms!, linkType: 'd2d' }, terminal: { class: 'handheld' } }),
    ).toContain('G06');
  });

  it('G07 when the user count makes capacity bind', () => {
    const inputs = clean();
    expect(idsFor({ ...inputs, comms: { ...inputs.comms!, users: 5_000 } })).toContain('G07');
  });

  it('G08 for a business audience on a non-geostationary orbit', () => {
    const inputs = clean();
    expect(idsFor({ ...inputs, decision: { ...inputs.decision, audience: 'business' } })).toContain('G08');
  });

  it('G09 for a polar Star in a mid-latitude band', () => {
    const inputs = clean();
    expect(idsFor({ ...inputs, orbit: { ...inputs.orbit, family: 'walkerStar' } })).toContain('G09');
  });

  it('G10 when throughput is a total and users are known', () => {
    const inputs = clean();
    expect(
      idsFor({ ...inputs, comms: { ...inputs.comms!, throughput: { bps: 1e7, basis: 'total' } } }),
    ).toContain('G10');
  });
});

describe('P3-8: thirty clean designs trigger nothing', () => {
  const masks = [5, 10, 15, 20];
  const altitudes = [300, 450, 550];
  const users = [10, 100, 900];
  const latitudes = [10, 30, 47];
  let count = 0;

  for (const mask of masks) {
    for (const altitude of altitudes) {
      for (const userCount of users) {
        count += 1;
        if (count > 30) {
          break;
        }
        const latitude = latitudes[count % latitudes.length] as number;
        it(`clean design ${count}: mask ${mask}, altitude ${altitude}, users ${userCount}, latitude ${latitude}`, () => {
          const inputs = clean();
          const variant: ProjectInputs = {
            ...inputs,
            targets: [{ id: 't', name: 'Site', kind: 'point', position: [8.6, latitude], priority: 'must' }],
            minElevationDeg: mask,
            orbit: { ...inputs.orbit, altitudeKm: altitude, inclinationDeg: 75 },
            comms: { ...inputs.comms!, users: userCount, availabilityPct: 99 },
          };
          expect(idsFor(variant)).toEqual([]);
        });
      }
    }
  }
});
