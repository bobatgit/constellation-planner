import type { CoverageRunSummary } from './coverage-run';

/**
 * Windows-mode sizing, PRD section 4.4.
 *
 * A revisit mission needs coverage only often enough that the mean covered
 * fraction reaches t_contact / (t_contact + max_gap). That bound is cheap, so it
 * prunes the search before any simulation runs.
 */

/**
 * Lowest mean covered fraction that can meet a contact and gap requirement.
 * @param minContactMin minimum contact time in minutes
 * @param maxGapMin maximum gap in minutes
 * @returns the fraction, between 0 and 1
 */
export function requiredCoveredFraction(minContactMin: number, maxGapMin: number): number {
  if (minContactMin <= 0 || maxGapMin <= 0) {
    throw new Error('Contact time and maximum gap must both be positive');
  }
  return minContactMin / (minContactMin + maxGapMin);
}

/** A candidate the search may try. */
export interface WindowsCandidate {
  planes: number;
  perPlane: number;
}

/** What the search produced. */
export interface WindowsResult {
  candidate: WindowsCandidate | undefined;
  /** Fraction the requirement asked for. */
  required: number;
  /** Candidates tried, in order. */
  tried: number;
}

/**
 * Search a ladder of constellations for the smallest that meets a coverage
 * fraction.
 *
 * The ladder grows planes first and satellites per plane second, which is the
 * order the PRD's monotone search uses for sizes; the evaluator is injected so
 * the search can be tested without a propagation run.
 * @param required fraction the design must reach
 * @param evaluate runs one candidate and returns its summary, or undefined when it is invalid
 * @param options ladder limits
 * @returns the first candidate that meets the requirement
 */
export function searchWindows(
  required: number,
  evaluate: (candidate: WindowsCandidate) => CoverageRunSummary | undefined,
  options: { maxPlanes?: number; maxPerPlane?: number } = {},
): WindowsResult {
  const maxPlanes = options.maxPlanes ?? 12;
  const maxPerPlane = options.maxPerPlane ?? 24;
  let tried = 0;

  for (let total = 1; total <= maxPlanes * maxPerPlane; total += 1) {
    for (let planes = 1; planes <= Math.min(maxPlanes, total); planes += 1) {
      if (total % planes !== 0) {
        continue;
      }
      const perPlane = total / planes;
      if (perPlane > maxPerPlane) {
        continue;
      }
      // Only consider a split where the planes are no larger than the ring order.
      if (perPlane < planes && planes > 1) {
        continue;
      }
      tried += 1;
      const summary = evaluate({ planes, perPlane });
      if (summary !== undefined && summary.meanCoveredFraction >= required) {
        return { candidate: { planes, perPlane }, required, tried };
      }
    }
  }

  return { candidate: undefined, required, tried };
}
