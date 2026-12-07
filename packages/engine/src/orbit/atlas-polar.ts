import { quantiseHalfAngle, type AtlasRow } from './atlas';
import { lambdaForStreets } from './sizing';

/**
 * Atlas rows from the streets-of-coverage criterion, PRD section 4.4.
 *
 * For a polar Walker Star, the streets condition gives the least half-angle that
 * covers every latitude, so a row is right by construction rather than by
 * sampling. Only single coverage is expressed here: the criterion describes one
 * satellite per street, and N-fold coverage needs a different derivation.
 */

/** One admissible split of a total. */
export interface Split {
  planes: number;
  perPlane: number;
}

/**
 * Whole splits of a total into at least two planes of at least three.
 * @param total total satellites
 * @param maxPlanes most planes to consider
 * @returns the admissible splits
 */
export function splitsFor(total: number, maxPlanes = 24): Split[] {
  const splits: Split[] = [];
  for (let planes = 2; planes <= Math.min(maxPlanes, total); planes += 1) {
    if (total % planes !== 0) {
      continue;
    }
    const perPlane = total / planes;
    if (perPlane < 3) {
      continue;
    }
    splits.push({ planes, perPlane });
  }
  return splits;
}

/**
 * The cheapest split for a total: the one needing the least half-angle.
 * @param total total satellites
 * @param maxPlanes most planes to consider
 * @returns the split, or undefined when none is admissible
 */
export function cheapestSplit(total: number, maxPlanes = 24): Split | undefined {
  let best: Split | undefined;
  let bestLambda = Number.POSITIVE_INFINITY;
  for (const split of splitsFor(total, maxPlanes)) {
    const lambda = lambdaForStreets(split.perPlane, split.planes);
    if (lambda < bestLambda) {
      best = split;
      bestLambda = lambda;
    }
  }
  return best;
}

/**
 * Build polar atlas rows, one per total and latitude bin.
 * @param totals totals to cover
 * @param inclinationDeg inclination of the polar family
 * @param latitudeBinsDeg latitude bin centres
 * @param maxPlanes most planes per split
 * @returns rows with their half-angle quantised
 */
export function polarRows(
  totals: readonly number[],
  inclinationDeg: number,
  latitudeBinsDeg: readonly number[],
  maxPlanes = 24,
): AtlasRow[] {
  const rows: AtlasRow[] = [];
  for (const total of totals) {
    const split = cheapestSplit(total, maxPlanes);
    if (split === undefined) {
      continue;
    }
    const halfAngleDeg = quantiseHalfAngle(lambdaForStreets(split.perPlane, split.planes));
    for (const latitudeBinDeg of latitudeBinsDeg) {
      rows.push({
        totalSatellites: total,
        planes: split.planes,
        inclinationDeg,
        latitudeBinDeg,
        nInView: 1,
        halfAngleDeg,
      });
    }
  }
  return rows;
}
