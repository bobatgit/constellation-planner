import { describe, expect, it } from 'vitest';
import type { CoverageRunSummary } from './coverage-run';
import { requiredCoveredFraction, searchWindows } from './windows';

/**
 * Gate P2-6's windows leg: the lower bound follows the PRD formula, the search
 * returns the smallest candidate that meets it, and the ladder is monotone.
 */

const summary = (worstGapS: number, fraction: number): CoverageRunSummary => ({
  points: [],
  worstGapS,
  meanCoveredFraction: fraction,
  worstInView: 1,
  meanGapS: worstGapS,
  gapP95S: worstGapS,
  contactMinS: 0,
  contactMeanS: 0,
  contactsPerDay: 0,
  meanInView: 1,
  maxInView: 1,
});

describe('required coverage fraction', () => {
  it('follows contact over contact plus gap', () => {
    expect(requiredCoveredFraction(2, 30)).toBeCloseTo(2 / 32, 9);
    expect(requiredCoveredFraction(5, 5)).toBeCloseTo(0.5, 9);
  });

  it('rises as the contact time grows and falls as the gap grows', () => {
    expect(requiredCoveredFraction(4, 30)).toBeGreaterThan(requiredCoveredFraction(2, 30));
    expect(requiredCoveredFraction(2, 60)).toBeLessThan(requiredCoveredFraction(2, 30));
  });

  it('rejects a zero contact or gap', () => {
    expect(() => requiredCoveredFraction(0, 30)).toThrow('must both be positive');
    expect(() => requiredCoveredFraction(2, 0)).toThrow('must both be positive');
  });
});

describe('windows search', () => {
  it('returns the first split that meets the requirement', () => {
    const result = searchWindows(0.2, (candidate) => summary(0, candidate.planes * candidate.perPlane >= 12 ? 0.5 : 0.1));
    expect(result.candidate).toBeDefined();
    expect((result.candidate?.planes ?? 0) * (result.candidate?.perPlane ?? 0)).toBeGreaterThanOrEqual(11);
    expect(result.tried).toBeGreaterThan(0);
  });

  it('returns nothing when no candidate can reach the requirement', () => {
    const result = searchWindows(0.99, () => summary(0, 0.1), { maxPlanes: 3, maxPerPlane: 3 });
    expect(result.candidate).toBeUndefined();
    expect(result.tried).toBeGreaterThan(0);
  });

  it('skips candidates whose evaluator rejects them', () => {
    const result = searchWindows(0.5, (candidate) =>
      candidate.planes > 1 ? undefined : summary(0, candidate.perPlane >= 6 ? 0.6 : 0.2),
    );
    expect(result.candidate).toEqual({ planes: 1, perPlane: 6 });
  });

  it('reports the requirement it was given', () => {
    expect(searchWindows(0.4, () => summary(0, 0.9)).required).toBe(0.4);
  });
});

describe('acceptance uses the gap, not only the fraction', () => {
  const summary = (worstGapS: number, fraction: number) => ({
    points: [],
    worstGapS,
    meanCoveredFraction: fraction,
    worstInView: 1,
    meanGapS: worstGapS,
    gapP95S: worstGapS,
    contactMinS: 0,
    contactMeanS: 0,
    contactsPerDay: 0,
    meanInView: 1,
    maxInView: 1,
  });

  it('rejects a candidate that meets the fraction but misses the gap', () => {
    const result = searchWindows(
      0.2,
      (candidate) => summary(candidate.perPlane >= 4 ? 300 : 1_800, 0.5),
      { maxPlanes: 2, maxPerPlane: 8, maxGapMin: 10 },
    );
    // A 10 minute requirement is 600 s, so the 1800 s candidates are refused.
    expect(result.candidate).toEqual({ planes: 1, perPlane: 4 });
  });

  it('can return a design with more planes than satellites per plane', () => {
    const result = searchWindows(
      0.1,
      (candidate) =>
        candidate.planes > candidate.perPlane ? summary(0, 1) : undefined,
      { maxPlanes: 12, maxPerPlane: 12 },
    );
    // 12 x 2 revisit designs were previously unreachable by construction.
    expect(result.candidate).toBeDefined();
    expect((result.candidate?.planes ?? 0) > (result.candidate?.perPlane ?? 0)).toBe(true);
  });
});
