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
