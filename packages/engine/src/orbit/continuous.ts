import type { CoverageRunSummary } from './coverage-run';

/**
 * Continuous N-in-view sizing, PRD section 2.2.
 *
 * A continuous request asks for at least N satellites in view at every target
 * point, all the time. No closed-form law maps N to a constellation size, and
 * the PRD's own method for N-fold sizing is the Walker atlas, which is deferred
 * with P2-8. Until it exists the requirement is measured: this ladder grows the
 * constellation and accepts the first one whose worst in-view count reaches N,
 * using the same evaluator injection as the windows search so it is testable
 * without a propagation run.
 */

/** A candidate the search may try. */
export interface ContinuousCandidate {
  planes: number;
  perPlane: number;
}

/** What the search produced. */
export interface ContinuousResult {
  candidate: ContinuousCandidate | undefined;
  /** In-view count the request asked for. */
  requiredInView: number;
  /** Candidates tried, in order. */
  tried: number;
}

/**
 * Search a ladder of constellations for the smallest that keeps N in view.
 *
 * The ladder grows planes first and satellites per plane second, the same order
 * the windows search uses. Monotonicity is not assumed: every trial is measured,
 * and a full-settings check still judges the survivor.
 * @param nInView satellites the request wants in view, 1 to 6
 * @param evaluate runs one candidate and returns its summary, or undefined when it is invalid
 * @param options ladder limits
 * @returns the first candidate whose worst in-view count reaches the request
 */
export function searchContinuous(
  nInView: number,
  evaluate: (candidate: ContinuousCandidate) => CoverageRunSummary | undefined,
  options: { maxPlanes?: number; maxPerPlane?: number } = {},
): ContinuousResult {
  if (!Number.isInteger(nInView) || nInView < 1) {
    throw new Error(`In-view requirement must be a whole number of at least 1, got ${nInView}`);
  }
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
      tried += 1;
      const summary = evaluate({ planes, perPlane });
      if (summary === undefined) {
        continue;
      }
      if (summary.worstInView < nInView) {
        continue;
      }
      return { candidate: { planes, perPlane }, requiredInView: nInView, tried };
    }
  }

  return { candidate: undefined, requiredInView: nInView, tried };
}
