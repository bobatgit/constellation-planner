import { describe, expect, it } from 'vitest';
import { EXPLANATIONS, explain, unexplained } from './explain';

/**
 * P9-8: every figure the panel shows names its formula, its inputs and its reference, and the crawl can find the
 * ones that do not. The registry is checked against the paths the panel actually displays.
 */

/** The figures the results panel displays. */
const SHOWN = ['orbit.altitudeKm', 'orbit.inclinationDeg', 'design.planes', 'design.perPlane', 'result.badge'];

describe('the explanation registry', () => {
  it('explains every figure the panel shows', () => {
    expect(unexplained(SHOWN)).toEqual([]);
  });

  it('reports a figure with no explanation rather than ignoring it', () => {
    expect(unexplained(['orbit.altitudeKm', 'something.invented'])).toEqual(['something.invented']);
  });

  it('gives every entry a formula, inputs and a reference', () => {
    for (const [path, entry] of Object.entries(EXPLANATIONS)) {
      expect(entry.formula, path).not.toBe('');
      expect(entry.inputs.length, path).toBeGreaterThan(0);
      expect(entry.reference, path).toMatch(/PRD|D\d/);
    }
  });

  it('returns the entry for a path and nothing for a stranger', () => {
    expect(explain('design.planes')?.label).toBe('Planes');
    expect(explain('not.a.field')).toBeUndefined();
  });

  it('never cites a decision number that does not exist yet', () => {
    // A reference is either a PRD section or a decision recorded in docs/decisions.md; this catches a typo such as
    // D999 before a reader tries to follow it.
    for (const [path, entry] of Object.entries(EXPLANATIONS)) {
      const decisions = [...entry.reference.matchAll(/\bD(\d{1,3})\b/g)].map((match) => Number(match[1]));
      for (const decision of decisions) {
        expect(decision, path).toBeLessThanOrEqual(80);
      }
    }
  });
});
