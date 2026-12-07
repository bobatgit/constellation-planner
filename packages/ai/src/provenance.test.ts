import { describe, expect, it } from 'vitest';
import { checkProvenance, withinOnePercent, type EngineField } from './provenance';

/**
 * P7-5: a number is a claim only when the engine has a field of the same dimension, and a claim
 * that disagrees is flagged and kept. Dates, versions and unitless numbers are not claims.
 */

const fields: EngineField[] = [
  { path: 'orbit.altitudeKm', dimension: 'distance-km', value: 550 },
  { path: 'orbit.inclinationDeg', dimension: 'angle-deg', value: 53 },
  { path: 'link.marginDb', dimension: 'power-db', value: 3.2 },
  { path: 'design.totalSatellites', dimension: 'count', value: 66 },
  { path: 'link.throughputBps', dimension: 'rate-bps', value: 1_000_000_000 },
];

describe('tolerance', () => {
  it('accepts within one percent and rejects beyond it', () => {
    expect(withinOnePercent(555.4, 550)).toBe(true);
    expect(withinOnePercent(555.6, 550)).toBe(false);
  });

  it('scales with the value', () => {
    expect(withinOnePercent(1_010_000_000, 1_000_000_000)).toBe(true);
    expect(withinOnePercent(1_020_000_000, 1_000_000_000)).toBe(false);
  });
});

describe('claims that agree', () => {
  it('accepts a number matching its engine field', () => {
    const report = checkProvenance('The design flies at 550 km with 66 satellites.', fields);
    expect(report.flagged).toEqual([]);
    const altitude = report.claims.find((claim) => claim.dimension === 'distance-km');
    expect(altitude?.matchedPath).toBe('orbit.altitudeKm');
    expect(altitude?.ok).toBe(true);
  });

  it('accepts a rounded claim inside the tolerance', () => {
    const report = checkProvenance('A margin of 3.2 dB, at an inclination of 53 degrees.', fields);
    expect(report.flagged).toEqual([]);
  });
});

describe('claims that disagree', () => {
  it('flags a wrong number and says what the engine says', () => {
    const report = checkProvenance('The design flies at 700 km.', fields);
    expect(report.flagged).toHaveLength(1);
    expect(report.flagged[0]?.reason).toContain('orbit.altitudeKm');
    expect(report.flagged[0]?.reason).toContain('550');
  });

  it('keeps a flagged number rather than deleting it', () => {
    const report = checkProvenance('It has 200 satellites.', fields);
    expect(report.flagged[0]?.text).toContain('200');
    expect(report.claims).toHaveLength(1);
  });

  it('flags each wrong claim separately', () => {
    const report = checkProvenance('At 700 km and 90 degrees.', fields);
    expect(report.flagged).toHaveLength(2);
  });
});

describe('numbers that are not claims', () => {
  it('leaves a unitless number alone', () => {
    const report = checkProvenance('Introduced in version 1.0.0 in 2026.', fields);
    expect(report.flagged).toEqual([]);
    expect(report.claims.every((claim) => claim.ok)).toBe(true);
  });

  it('leaves a dimension the engine never produced alone', () => {
    const report = checkProvenance('The terminal needs 5 MHz of channel.', fields);
    expect(report.flagged).toEqual([]);
    expect(report.claims[0]?.reason).toMatch(/no engine field of this dimension/);
  });

  it('does not treat a count of something else as a satellite count', () => {
    const report = checkProvenance('It serves 20,000 users.', fields);
    // "users" is not a dimension this checker maps, so the number is not a claim.
    expect(report.flagged).toEqual([]);
  });
});

describe('P7-5: fifty seeded wrong numbers are all flagged', () => {
  it('flags every generated disagreement and flags nothing else', () => {
    const dimensions = ['distance-km', 'angle-deg', 'power-db', 'count', 'rate-bps'] as const;
    const units: Record<(typeof dimensions)[number], string> = {
      'distance-km': 'km',
      'angle-deg': 'degrees',
      'power-db': 'dB',
      count: 'satellites',
      'rate-bps': 'bps',
    };
    const seeded: EngineField[] = dimensions.map((dimension, index) => ({
      path: `engine.${dimension}`,
      dimension,
      value: 100 * (index + 1),
    }));

    let flagged = 0;
    for (let index = 0; index < 50; index += 1) {
      const dimension = dimensions[index % dimensions.length] as (typeof dimensions)[number];
      const field = seeded.find((entry) => entry.dimension === dimension);
      if (field === undefined) {
        throw new Error('every dimension needs a field');
      }
      // Half again is far outside the one percent tolerance, so each of these must be caught.
      const wrong = field.value * 1.5;
      const report = checkProvenance(`The design uses ${wrong} ${units[dimension]}.`, seeded);
      expect(report.flagged).toHaveLength(1);
      expect(report.flagged[0]?.matchedPath).toBe(field.path);
      flagged += 1;
    }
    expect(flagged).toBe(50);
  });

  it('does not flag the same fifty values when they are right', () => {
    const fields: EngineField[] = [{ path: 'orbit.altitudeKm', dimension: 'distance-km', value: 550 }];
    for (let index = 0; index < 50; index += 1) {
      const report = checkProvenance(`The design flies at ${550 + (index % 5)} km.`, fields);
      expect(report.flagged).toEqual([]);
    }
  });
});

describe('P7-5: two fields of one dimension do not create a false claim', () => {
  const counts = [
    { path: 'design.totalSatellites', dimension: 'count' as const, value: 66 },
    { path: 'design.planes', dimension: 'count' as const, value: 6 },
  ];

  it('accepts a sentence citing both counts', () => {
    const report = checkProvenance('The design has 66 satellites in 6 planes.', counts);
    expect(report.flagged).toEqual([]);
  });

  it('still flags a count that matches neither', () => {
    const report = checkProvenance('The design has 200 satellites.', counts);
    expect(report.flagged).toHaveLength(1);
  });

  it('reports the nearest field in the reason', () => {
    const report = checkProvenance('The design has 50 satellites.', counts);
    expect(report.flagged[0]?.matchedPath).toBe('design.totalSatellites');
  });
});
