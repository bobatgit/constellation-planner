import { describe, expect, it } from 'vitest';
import type { CoverageRunSummary } from './coverage-run';
import { searchContinuous } from './continuous';

/**
 * The ladder is judged on a measured in-view count, so the tests supply the
 * measurement instead of running a propagation.
 */

/** A summary whose worst in-view count is the total divided by eight. */
function summaryOf(worstInView: number): CoverageRunSummary {
  const point = {
    maxGapS: 0,
    coveredFraction: 1,
    minInView: worstInView,
    inViewMean: worstInView,
    inViewMax: worstInView,
    gapMeanS: 0,
    gapP95S: 0,
    contactMinS: 600,
    contactMeanS: 600,
    contactsPerDay: 14,
  };
  return {
    points: [point],
    worstGapS: 0,
    meanCoveredFraction: 1,
    worstInView,
    meanGapS: 0,
    gapP95S: 0,
    contactMinS: 600,
    contactMeanS: 600,
    contactsPerDay: 14,
    meanInView: worstInView,
    maxInView: worstInView,
  };
}

const measured = (perSatelliteInView: number) => (trial: { planes: number; perPlane: number }) =>
  summaryOf(Math.floor((trial.planes * trial.perPlane) / perSatelliteInView));

describe('continuous N-in-view search', () => {
  it('accepts the first size that reaches one in view', () => {
    const result = searchContinuous(1, measured(8));
    expect(result.candidate).toEqual({ planes: 1, perPlane: 8 });
    expect(result.requiredInView).toBe(1);
  });

  it('needs a larger constellation for three in view than for one', () => {
    const one = searchContinuous(1, measured(8));
    const three = searchContinuous(3, measured(8));
    const total = (c: { planes: number; perPlane: number } | undefined) => (c === undefined ? 0 : c.planes * c.perPlane);
    expect(total(three.candidate)).toBeGreaterThan(total(one.candidate));
  });

  it('offers nothing when the ladder cannot reach the request', () => {
    const result = searchContinuous(6, measured(8), { maxPlanes: 1, maxPerPlane: 8 });
    expect(result.candidate).toBeUndefined();
    expect(result.tried).toBeGreaterThan(0);
  });

  it('skips a candidate the evaluator rejects', () => {
    let calls = 0;
    const result = searchContinuous(1, (_trial) => {
      calls += 1;
      // The first size is invalid, the second is measured.
      return calls === 1 ? undefined : summaryOf(1);
    });
    expect(result.candidate).toEqual({ planes: 1, perPlane: 2 });
  });

  it('refuses a request below one satellite in view', () => {
    expect(() => searchContinuous(0, measured(8))).toThrow(/at least 1/);
  });
});
