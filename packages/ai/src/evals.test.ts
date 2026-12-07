import { describe, expect, it } from 'vitest';
import { readPath, scoreCase, scoreSuite, valueMatches, type EvalCase } from './evals';

/**
 * P7-3: a suite is scored on structured fields, never on prose. The rates the gate asks for are
 * 100 percent schema-valid and at least 90 percent field-level exact.
 */

const testCase: EvalCase = {
  id: 'altitude',
  prompt: 'put the constellation at 700 km',
  expected: { 'orbit.altitudeKm': 700 },
};

describe('value comparison', () => {
  it('compares nested objects field by field', () => {
    expect(valueMatches({ a: 1, b: 2 }, { a: 1 })).toBe(true);
    expect(valueMatches({ a: 1 }, { a: 2 })).toBe(false);
  });

  it('compares arrays element by element', () => {
    expect(valueMatches([1, 2], [1, 2])).toBe(true);
    expect(valueMatches([1, 2], [2, 1])).toBe(false);
  });

  it('is strict about types', () => {
    expect(valueMatches('700', 700)).toBe(false);
    expect(valueMatches(700, 700)).toBe(true);
  });
});

describe('reading a dotted path', () => {
  it('finds a nested value', () => {
    expect(readPath({ orbit: { altitudeKm: 700 } }, 'orbit.altitudeKm')).toBe(700);
  });

  it('returns undefined when a segment is missing', () => {
    expect(readPath({ orbit: {} }, 'orbit.altitudeKm')).toBeUndefined();
    expect(readPath(undefined, 'orbit.altitudeKm')).toBeUndefined();
  });
});

describe('scoring one case', () => {
  it('marks an exact answer exact', () => {
    const score = scoreCase(testCase, { orbit: { altitudeKm: 700 } });
    expect(score.schemaValid).toBe(true);
    expect(score.exact).toBe(true);
    expect(score.matched).toEqual(['orbit.altitudeKm']);
  });

  it('marks a wrong value as a mismatch', () => {
    const score = scoreCase(testCase, { orbit: { altitudeKm: 550 } });
    expect(score.exact).toBe(false);
    expect(score.mismatched).toEqual(['orbit.altitudeKm']);
  });

  it('marks a missing field as a mismatch, not as valid', () => {
    const score = scoreCase(testCase, {});
    expect(score.schemaValid).toBe(true);
    expect(score.exact).toBe(false);
    expect(score.mismatched).toEqual(['orbit.altitudeKm']);
  });

  it('marks an invalid answer as invalid rather than wrong', () => {
    const score = scoreCase(testCase, { orbit: { altitudeKm: 'high' } });
    expect(score.schemaValid).toBe(false);
    expect(score.problem).toMatch(/orbit\.altitudeKm/);
  });

  it('refuses an answer that is not an object', () => {
    expect(scoreCase(testCase, 'set it to 700').schemaValid).toBe(false);
  });
});

describe('scoring a suite', () => {
  it('reports the two rates the gate asks for', () => {
    const score = scoreSuite([
      { testCase, answer: { orbit: { altitudeKm: 700 } } },
      { testCase: { ...testCase, id: 'two' }, answer: { orbit: { altitudeKm: 700 } } },
      { testCase: { ...testCase, id: 'three' }, answer: { orbit: { altitudeKm: 550 } } },
    ]);
    expect(score.schemaValidRate).toBe(1);
    expect(score.exactRate).toBeCloseTo(2 / 3, 6);
    expect(score.failures.map((failure) => failure.id)).toEqual(['three']);
  });

  it('counts an invalid answer against schema validity', () => {
    const score = scoreSuite([{ testCase, answer: { orbit: { altitudeKm: 'nope' } } }]);
    expect(score.schemaValidRate).toBe(0);
    expect(score.exactRate).toBe(0);
  });

  it('returns zero rates for an empty suite rather than dividing by zero', () => {
    const score = scoreSuite([]);
    expect(score.total).toBe(0);
    expect(score.schemaValidRate).toBe(0);
    expect(score.exactRate).toBe(0);
  });
});
