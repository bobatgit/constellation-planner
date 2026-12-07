import { describe, expect, it } from 'vitest';
import { CHALLENGE_CATEGORIES, challengeCoverage, checkPatch } from './roles';

/**
 * P7-6 and P7-3: the checklist a challenge answer must address, and the schema a proposed patch
 * must pass before a user ever sees it. Both are judged against fixed criteria, not against prose.
 */

describe('the challenge checklist', () => {
  it('has the ten categories PRD 8.2 lists', () => {
    expect(CHALLENGE_CATEGORIES).toHaveLength(10);
    expect(CHALLENGE_CATEGORIES.map((category) => category.id)).toEqual([
      'coverage-edge',
      'single-points',
      'link-margin',
      'spectrum',
      'debris',
      'terminal',
      'capacity',
      'latency',
      'radiation',
      'phasing',
    ]);
  });

  it('reports full coverage for an answer that touches every category', () => {
    const answer = [
      'Coverage edge cases: polar latitudes have a gap.',
      'Single points of failure: one gateway serves the region.',
      'Link margin realism: rain margin is thin.',
      'Spectrum: the allocation needs a filing.',
      'Debris and disposal: deorbit within 25 years.',
      'Terminal feasibility: the handheld antenna cannot track.',
      'Capacity headroom at peak is small.',
      'Latency for the use case is high on the round trip.',
      'Radiation environment needs shielding for SEU.',
      'Deployment phasing starts with one plane.',
    ].join('\n');
    const coverage = challengeCoverage(answer);
    expect(coverage.fraction).toBe(1);
    expect(coverage.missing).toEqual([]);
  });

  it('names the categories an answer leaves out', () => {
    const coverage = challengeCoverage('Rain margin is thin and the gateway is single.');
    expect(coverage.covered).toContain('link-margin');
    expect(coverage.covered).toContain('single-points');
    expect(coverage.missing).toContain('radiation');
    expect(coverage.fraction).toBeLessThan(1);
  });

  it('gives an empty answer no coverage', () => {
    expect(challengeCoverage('').fraction).toBe(0);
  });
});

describe('checking a proposed patch', () => {
  it('accepts a partial patch of recognised fields', () => {
    const check = checkPatch({ orbit: { altitudeKm: 700 } });
    expect(check.ok).toBe(true);
    expect(check.problems).toEqual([]);
  });

  it('accepts an empty patch, which changes nothing', () => {
    expect(checkPatch({}).ok).toBe(true);
  });

  it('refuses a value the application cannot use', () => {
    const check = checkPatch({ orbit: { altitudeKm: 'high' } });
    expect(check.ok).toBe(false);
    expect(check.problems.join(' ')).toMatch(/orbit\.altitudeKm/);
  });

  it('refuses a field that is not an input at all', () => {
    const check = checkPatch({ somethingElse: 1 });
    expect(check.ok).toBe(false);
  });

  it('refuses a patch that is not an object', () => {
    expect(checkPatch('set everything to GEO').ok).toBe(false);
  });
});

describe('the patch guard refuses fields the schema would strip', () => {
  it('refuses a typo in a nested field', () => {
    const check = checkPatch({ orbit: { altitudeKM: 700 } });
    expect(check.ok).toBe(false);
    expect(check.problems.join(' ')).toMatch(/orbit\.altitudeKM/);
  });

  it('refuses a typo two levels down', () => {
    const check = checkPatch({ comms: { throughput: { bpsPerSecond: 1 } } });
    expect(check.ok).toBe(false);
  });

  it('still accepts a real nested field', () => {
    expect(checkPatch({ comms: { throughput: { basis: 'total', bps: 1_000 } } }).ok).toBe(true);
  });
});
