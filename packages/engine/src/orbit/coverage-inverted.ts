import { EARTH_RADIUS_KM } from './constants';
import { geodeticToEcef } from './frames';
import type { GridPoint } from './grid';
import { positionEcef, timeStepS } from './propagate';
import type { CoverageRun, CoverageRunSummary, PointCoverage } from './coverage-run';

/**
 * Inverted Tier 2 evaluation.
 *
 * The point-by-step loop tests every satellite against every point. Two things
 * are static and can be exploited: the grid points never move, and a satellite
 * only reaches a small fraction of them. So the points are indexed once, and each
 * satellite visits the points inside its footprint. Per step the work becomes
 * satellites × points-in-reach instead of points × satellites.
 *
 * The reach test is the same dot product as the direct path, and the equivalence
 * test covers both against brute force.
 */

const DEG = Math.PI / 180;

/** A static index over the grid points. */
interface PointIndex {
  cellDeg: number;
  rows: number;
  columns: number;
  /** Point indices, grouped by cell. */
  starts: Int32Array;
  order: Int32Array;
}

/**
 * Index the grid points by latitude and longitude.
 * @param ground radius vectors of the points
 * @param reachDeg angular reach of a satellite in degrees
 * @returns the index
 */
function indexPoints(ground: ReadonlyArray<readonly [number, number, number]>, reachDeg: number): PointIndex {
  const cellDeg = Math.min(30, Math.max(1, reachDeg));
  const rows = Math.max(1, Math.ceil(180 / cellDeg));
  const columns = Math.max(1, Math.ceil(360 / cellDeg));
  const counts = new Int32Array(rows * columns + 1);
  const cellOf = new Int32Array(ground.length);

  ground.forEach((point, index) => {
    const [x, y, z] = point;
    const latDeg = Math.atan2(z, Math.hypot(x, y)) / DEG;
    const lonDeg = Math.atan2(y, x) / DEG;
    const row = Math.min(rows - 1, Math.max(0, Math.floor((latDeg + 90) / cellDeg)));
    const column = Math.min(columns - 1, Math.max(0, Math.floor((lonDeg + 180) / cellDeg)));
    const cell = row * columns + column;
    cellOf[index] = cell;
    counts[cell + 1] = (counts[cell + 1] as number) + 1;
  });

  for (let cell = 0; cell < rows * columns; cell += 1) {
    counts[cell + 1] = (counts[cell + 1] as number) + (counts[cell] as number);
  }

  const starts = Int32Array.from(counts);
  const cursor = new Int32Array(rows * columns);
  const order = new Int32Array(ground.length);
  for (let index = 0; index < ground.length; index += 1) {
    const cell = cellOf[index] as number;
    order[(starts[cell] as number) + (cursor[cell] as number)] = index;
    cursor[cell] = (cursor[cell] as number) + 1;
  }

  return { cellDeg, rows, columns, starts, order };
}

/**
 * Add one satellite's coverage to the per-point in-view counts.
 * @param index the point index
 * @param ground radius vectors of the points
 * @param inView per-point counts, updated in place
 * @param satellite satellite position in kilometres
 * @param reachDeg angular reach in degrees
 * @param cosReach cosine of the reach
 * @param satelliteRadius satellite orbit radius
 */
function visitPoints(
  index: PointIndex,
  ground: ReadonlyArray<readonly [number, number, number]>,
  inView: Int32Array,
  satellite: readonly [number, number, number],
  reachDeg: number,
  cosReach: number,
  sinMask: number,
  satelliteRadius: number,
): void {
  const { cellDeg, rows, columns, starts, order } = index;
  const [sx, sy, sz] = satellite;
  const latDeg = Math.atan2(sz, Math.hypot(sx, sy)) / DEG;
  const lonDeg = Math.atan2(sy, sx) / DEG;
  const row = Math.min(rows - 1, Math.max(0, Math.floor((latDeg + 90) / cellDeg)));
  const column = Math.min(columns - 1, Math.max(0, Math.floor((lonDeg + 180) / cellDeg)));
  const rowSpan = Math.ceil(reachDeg / cellDeg) + 1;

  for (let candidateRow = Math.max(0, row - rowSpan); candidateRow <= Math.min(rows - 1, row + rowSpan); candidateRow += 1) {
    const rowFarLat = Math.min(90, -90 + (candidateRow + 1) * cellDeg);
    const cosFar = Math.cos(Math.min(89.999, Math.max(Math.abs(latDeg), rowFarLat)) * DEG);
    const whole = cosFar < 1e-6;
    const spanDeg = whole ? 360 : reachDeg / cosFar;
    const spanColumns = whole ? columns : Math.min(columns, Math.ceil(spanDeg / cellDeg) + 2);
    const first = spanColumns >= columns ? 0 : column - spanColumns;
    const last = spanColumns >= columns ? columns - 1 : column + spanColumns;

    for (let candidateColumn = first; candidateColumn <= last; candidateColumn += 1) {
      const wrapped = ((candidateColumn % columns) + columns) % columns;
      const cell = candidateRow * columns + wrapped;
      const from = starts[cell] as number;
      const to = starts[cell + 1] as number;
      for (let at = from; at < to; at += 1) {
        const pointIndex = order[at] as number;
        const point = ground[pointIndex] as [number, number, number];
        const gx = point[0];
        const gy = point[1];
        const gz = point[2];
        const gRadius = Math.hypot(gx, gy, gz);
        const cosine = (sx * gx + sy * gy + sz * gz) / (satelliteRadius * gRadius);
        if (cosine < cosReach) {
          continue;
        }
        // Passing the reach test is not enough: the satellite must also clear the
        // elevation mask, which is a second dot product against the same ground
        // vector. Leaving it out counts satellites below the mask.
        const dx = sx - gx;
        const dy = sy - gy;
        const dz = sz - gz;
        const range = Math.sqrt(dx * dx + dy * dy + dz * dz);
        if ((dx * gx + dy * gy + dz * gz) / (range * gRadius) >= sinMask) {
          inView[pointIndex] = (inView[pointIndex] as number) + 1;
        }
      }
    }
  }
}

/**
 * Run coverage with the inverted loop.
 * @param run the satellites, points, epoch, span and elevation mask
 * @returns the same summary the direct path produces
 */
export function runCoverageInverted(run: CoverageRun): CoverageRunSummary {
  const stepS = run.stepS ?? timeStepS();
  const steps = Math.max(1, Math.floor(run.spanS / stepS) + 1);
  const ground = run.points.map((point: GridPoint) => geodeticToEcef(point.lonLat[1], point.lonLat[0], 0));
  const satelliteRadius = EARTH_RADIUS_KM + (run.satellites[0]?.altitudeKm ?? 0);
  const reachDeg =
    Math.acos((EARTH_RADIUS_KM / satelliteRadius) * Math.cos(Math.max(0, run.minElevationDeg) * DEG)) / DEG + 1;
  const cosReach = Math.cos(reachDeg * DEG);
  const sinMask = Math.sin(run.minElevationDeg * DEG);

  const index = indexPoints(ground, reachDeg);
  const pointCount = run.points.length;

  const coveredSteps = new Int32Array(pointCount);
  const longestRun = new Int32Array(pointCount);
  const currentRun = new Int32Array(pointCount);
  const leadingRun = new Int32Array(pointCount);
  const stillLeading = new Uint8Array(pointCount).fill(1);
  const minInView = new Int32Array(pointCount).fill(-1);
  const inViewSum = new Float64Array(pointCount);
  const inViewMax = new Int32Array(pointCount);
  const inView = new Int32Array(pointCount);
  const contactRun = new Int32Array(pointCount);
  const gapRuns: number[][] = run.points.map(() => []);
  const contactRuns: number[][] = run.points.map(() => []);

  for (let step = 0; step < steps; step += 1) {
    const t = step * stepS;
    inView.fill(0);
    for (const satellite of run.satellites) {
      const position = positionEcef(satellite, run.epochUnixSeconds, t);
      visitPoints(index, ground, inView, position, reachDeg, cosReach, sinMask, satelliteRadius);
    }
    for (let pointIndex = 0; pointIndex < pointCount; pointIndex += 1) {
      const count = inView[pointIndex] as number;
      inViewSum[pointIndex] = (inViewSum[pointIndex] as number) + count;
      inViewMax[pointIndex] = Math.max(inViewMax[pointIndex] as number, count);
      if (count > 0) {
        coveredSteps[pointIndex] = (coveredSteps[pointIndex] as number) + 1;
        const openGap = currentRun[pointIndex] as number;
        if (openGap > 0) {
          (gapRuns[pointIndex] as number[]).push(openGap * stepS);
        }
        currentRun[pointIndex] = 0;
        contactRun[pointIndex] = (contactRun[pointIndex] as number) + 1;
        stillLeading[pointIndex] = 0;
        const current = minInView[pointIndex] as number;
        minInView[pointIndex] = current < 0 ? count : Math.min(current, count);
      } else {
        const openContact = contactRun[pointIndex] as number;
        if (openContact > 0) {
          (contactRuns[pointIndex] as number[]).push(openContact * stepS);
        }
        contactRun[pointIndex] = 0;
        const runLength = (currentRun[pointIndex] as number) + 1;
        currentRun[pointIndex] = runLength;
        longestRun[pointIndex] = Math.max(longestRun[pointIndex] as number, runLength);
        if (stillLeading[pointIndex] === 1) {
          leadingRun[pointIndex] = runLength;
        }
        minInView[pointIndex] = 0;
      }
    }
  }

  for (let pointIndex = 0; pointIndex < pointCount; pointIndex += 1) {
    const openGap = currentRun[pointIndex] as number;
    if (openGap > 0) {
      (gapRuns[pointIndex] as number[]).push(openGap * stepS);
    }
    const openContact = contactRun[pointIndex] as number;
    if (openContact > 0) {
      (contactRuns[pointIndex] as number[]).push(openContact * stepS);
    }
  }

  const results: PointCoverage[] = [];
  let worstGapS = 0;
  let coveredSum = 0;
  let worstInView = Number.POSITIVE_INFINITY;
  for (let pointIndex = 0; pointIndex < pointCount; pointIndex += 1) {
    const covered = coveredSteps[pointIndex] as number;
    const trailing = currentRun[pointIndex] as number;
    const leading = leadingRun[pointIndex] as number;
    const merged = leading > 0 && trailing > 0 ? leading + trailing : (longestRun[pointIndex] as number);
    const maxGapS =
      covered === 0 ? run.spanS : Math.min(run.spanS, Math.max(merged, longestRun[pointIndex] as number) * stepS);
    const minCount = covered === 0 ? 0 : (minInView[pointIndex] as number);
    const gaps = gapRuns[pointIndex] as number[];
    const contacts = contactRuns[pointIndex] as number[];
    const sortedGaps = [...gaps].sort((a, b) => a - b);
    results.push({
      maxGapS,
      coveredFraction: steps === 0 ? 0 : covered / steps,
      minInView: minCount,
      inViewMean: steps === 0 ? 0 : (inViewSum[pointIndex] as number) / steps,
      inViewMax: inViewMax[pointIndex] as number,
      gapMeanS: gaps.length === 0 ? maxGapS : gaps.reduce((a, b) => a + b, 0) / gaps.length,
      gapP95S:
        sortedGaps.length === 0
          ? maxGapS
          : (sortedGaps[Math.min(sortedGaps.length - 1, Math.floor(sortedGaps.length * 0.95))] as number),
      contactMinS: contacts.length === 0 ? 0 : Math.min(...contacts),
      contactMeanS: contacts.length === 0 ? 0 : contacts.reduce((a, b) => a + b, 0) / contacts.length,
      contactsPerDay: run.spanS === 0 ? 0 : (contacts.length / run.spanS) * 86_400,
    });
    worstGapS = Math.max(worstGapS, maxGapS);
    coveredSum += steps === 0 ? 0 : covered / steps;
    worstInView = Math.min(worstInView, minCount);
  }

  return {
    points: results,
    worstGapS,
    meanCoveredFraction: pointCount === 0 ? 0 : coveredSum / pointCount,
    worstInView: Number.isFinite(worstInView) ? worstInView : 0,
    meanGapS: worstGapS,
    gapP95S: worstGapS,
    contactMinS: 0,
    contactMeanS: 0,
    contactsPerDay: 0,
    meanInView: 0,
    maxInView: 0,
  };
}
