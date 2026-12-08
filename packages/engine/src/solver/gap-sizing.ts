import type { Target } from '@cp/schema';
import { buildGrid } from '../orbit/grid';
import { buildWalker, runCoverage } from '../orbit/coverage-run';
import { centralHalfAngleDeg } from '../orbit/coverage';
import { requiredCoveredFraction, searchWindows } from '../orbit/windows';

/** The D32 fixed epoch, so a sizing run is reproducible. */
const EPOCH_UNIX_SECONDS = 1_797_000_000;

/** What the gap search found. */
export interface GapSizing {
  planes: number;
  perPlane: number;
  /** Worst gap the chosen fleet measured, in seconds. */
  worstGapS: number;
  /** Shortest contact measured, in seconds. */
  contactMinS: number;
  /** True when the measured gap and contact meet the request. */
  satisfied: boolean;
  /** Step the verdict was taken at, in seconds. */
  stepS: number;
}

/** What the search is given. */
export interface GapSizingOptions {
  targets: readonly Target[];
  minElevationDeg: number;
  maxGapMin: number;
  minContactMin: number;
  altitudeKm: number;
  inclinationDeg: number;
  /** Points sampled from the target, to keep a sizing run inside an edit's budget. */
  maxPoints?: number;
  /** Step of the first pass, in seconds. */
  coarseStepS?: number;
  /** Step of the confirming pass, in seconds. */
  fineStepS?: number;
  maxPlanes?: number;
  maxPerPlane?: number;
}

/**
 * Size a constellation to a revisit requirement, shortest fleet first.
 *
 * The gap is a measured property, not a geometric one, so this runs the coverage
 * model. It is a ladder in the same sense as the in-view search: sizes ascend by
 * total satellite count and the first fleet that meets the request wins, which is
 * what "smallest design that works" means for a revisit mission (PRD 5.2).
 *
 * A coarse step is used for the ladder because a step too coarse to see a short
 * dropout would under-size the fleet, so the survivor is re-measured at the finer
 * step and the ladder continues from there when it fails.
 * @param options targets, mask, requirement and orbit
 * @returns the smallest fleet found, or undefined when the targets produce no points
 */
export function sizeForGap(options: GapSizingOptions): GapSizing | undefined {
  const { maxGapMin, minContactMin, minElevationDeg, altitudeKm, inclinationDeg } = options;
  const coarseStepS = options.coarseStepS ?? 240;
  const fineStepS = options.fineStepS ?? 120;
  const maxPlanes = options.maxPlanes ?? 8;
  const maxPerPlane = options.maxPerPlane ?? 16;

  const points = buildGrid(options.targets, centralHalfAngleDeg(altitudeKm, minElevationDeg)).points.slice(
    0,
    options.maxPoints ?? 8,
  );
  if (points.length === 0) {
    return undefined;
  }

  const measure = (planes: number, perPlane: number, stepS: number) => {
    const summary = runCoverage({
      satellites: buildWalker({
        totalSatellites: planes * perPlane,
        planes,
        phasing: 1,
        altitudeKm,
        inclinationDeg,
      }),
      points,
      epochUnixSeconds: EPOCH_UNIX_SECONDS,
      spanS: 86_400,
      stepS,
      minElevationDeg,
    });
    return summary;
  };

  const required = requiredCoveredFraction(minContactMin, maxGapMin);
  let floor = 1;
  // Each pass of the outer loop adds one satellite to the floor, so the ladder
  // always moves upward and a coarse verdict that fails is corrected rather than
  // repeated.
  for (let attempt = 0; attempt < 6; attempt += 1) {
    const coarse = searchWindows(
      required,
      (trial) => (trial.planes * trial.perPlane < floor ? undefined : measure(trial.planes, trial.perPlane, coarseStepS)),
      { maxPlanes, maxPerPlane, maxGapMin },
    );
    if (coarse.candidate === undefined) {
      return undefined;
    }
    const { planes, perPlane } = coarse.candidate;
    const fine = measure(planes, perPlane, fineStepS);
    const gapOk = fine.worstGapS <= maxGapMin * 60;
    const contactOk = fine.contactMinS === 0 || fine.contactMinS >= minContactMin * 60;
    if (gapOk && contactOk) {
      return {
        planes,
        perPlane,
        worstGapS: fine.worstGapS,
        contactMinS: fine.contactMinS,
        satisfied: true,
        stepS: fineStepS,
      };
    }
    floor = planes * perPlane + 1;
  }

  return undefined;
}
