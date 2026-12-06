import { EARTH_RADIUS_KM } from './constants';
import { ecefToGeodetic, geodeticToEcef } from './frames';
import type { GridPoint } from './grid';
import { collectCandidates, createCellWorkspace, fillCells } from './cells';
import { positionEcef, timeStepS, type Orbit } from './propagate';

/**
 * Tier 2 coverage evaluation, PRD sections 4.5 and 4.6.
 *
 * Satellites are propagated in closed form and each grid point is tested
 * against the satellites that can reach it. Two selection strategies exist: a
 * latitude band index, which is the default, and a brute-force scan used to
 * prove the index returns the same answers.
 */

const DEG = Math.PI / 180;

/** A satellite in a Walker constellation. */
export interface WalkerSatellite extends Orbit {
  id: string;
  plane: number;
  indexInPlane: number;
}

/** One coverage result per grid point. */
export interface PointCoverage {
  /** Longest time without coverage, in seconds. The full span means never covered. */
  maxGapS: number;
  /** Fraction of the span with at least one satellite in view. */
  coveredFraction: number;
  /** Smallest number of satellites in view at any covered moment. */
  minInView: number;
}

/** The statistics a candidate is judged on. */
export interface CoverageRunSummary {
  points: PointCoverage[];
  /** Worst max gap over all points, in seconds. */
  worstGapS: number;
  /** Mean covered fraction over all points. */
  meanCoveredFraction: number;
  /** Smallest in-view count over all points, at the worst moment. */
  worstInView: number;
}

/** Input to a coverage run. */
export interface CoverageRun {
  satellites: readonly WalkerSatellite[];
  points: readonly GridPoint[];
  epochUnixSeconds: number;
  spanS: number;
  /** Step in seconds; defaults to the PRD rule. */
  stepS?: number;
  minElevationDeg: number;
  /**
   * Satellite selection strategy. `band` sorts satellites by latitude each step
   * and tests only the band that can reach the point; `brute` tests every
   * satellite and exists so the two can be compared.
   */
  strategy?: 'cell' | 'band' | 'brute';
}

/**
 * Build a Walker constellation.
 * @param options total satellites, planes, phasing factor and orbit
 * @returns satellites with their plane and slot
 */
export function buildWalker(options: {
  totalSatellites: number;
  planes: number;
  phasing: number;
  altitudeKm: number;
  inclinationDeg: number;
  raan0Deg?: number;
}): WalkerSatellite[] {
  const { totalSatellites, planes, phasing, altitudeKm, inclinationDeg } = options;
  const perPlane = totalSatellites / planes;
  if (!Number.isInteger(perPlane) || perPlane < 1) {
    throw new Error(`${totalSatellites} satellites cannot be split into ${planes} planes`);
  }
  const satellites: WalkerSatellite[] = [];
  for (let plane = 0; plane < planes; plane += 1) {
    for (let slot = 0; slot < perPlane; slot += 1) {
      satellites.push({
        id: `S${plane + 1}${String(slot + 1).padStart(2, '0')}`,
        plane,
        indexInPlane: slot,
        altitudeKm,
        inclinationDeg,
        raanDeg: (options.raan0Deg ?? 0) + (360 / planes) * plane,
        argLatDeg: (360 / perPlane) * slot + (360 / totalSatellites) * phasing * plane,
      });
    }
  }
  return satellites;
}

/**
 * Elevation of a satellite above a ground point.
 * @param satelliteEcef satellite position in kilometres
 * @param groundEcef ground position in kilometres
 * @returns the elevation in degrees
 */
export function elevationDeg(
  satelliteEcef: readonly [number, number, number],
  groundEcef: readonly [number, number, number],
): number {
  const dx = satelliteEcef[0] - groundEcef[0];
  const dy = satelliteEcef[1] - groundEcef[1];
  const dz = satelliteEcef[2] - groundEcef[2];
  const range = Math.hypot(dx, dy, dz);
  if (range === 0) {
    return 90;
  }
  const upX = groundEcef[0];
  const upY = groundEcef[1];
  const upZ = groundEcef[2];
  const upLength = Math.hypot(upX, upY, upZ);
  const sinElevation = (dx * upX + dy * upY + dz * upZ) / (range * upLength);
  return Math.asin(Math.max(-1, Math.min(1, sinElevation))) / DEG;
}

/**
 * Angular separation between two Earth-fixed directions, in degrees.
 * @param a first direction
 * @param b second direction
 * @returns the angle in degrees
 */
export function separationDeg(
  a: readonly [number, number, number],
  b: readonly [number, number, number],
): number {
  const dot = a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const lengths = Math.hypot(a[0], a[1], a[2]) * Math.hypot(b[0], b[1], b[2]);
  if (lengths === 0) {
    return 0;
  }
  return Math.acos(Math.max(-1, Math.min(1, dot / lengths))) / DEG;
}

/**
 * First index whose value is at least the target.
 * @param values sorted values
 * @param target value to find
 * @returns the index, which may equal the length
 */
function lowerBound(values: readonly number[], target: number): number {
  let low = 0;
  let high = values.length;
  while (low < high) {
    const middle = (low + high) >> 1;
    if ((values[middle] as number) < target) {
      low = middle + 1;
    } else {
      high = middle;
    }
  }
  return low;
}

/**
 * First index whose value exceeds the target.
 * @param values sorted values
 * @param target value to find
 * @returns the index, which may equal the length
 */
function upperBound(values: readonly number[], target: number): number {
  let low = 0;
  let high = values.length;
  while (low < high) {
    const middle = (low + high) >> 1;
    if ((values[middle] as number) <= target) {
      low = middle + 1;
    } else {
      high = middle;
    }
  }
  return low;
}

/**
 * Run coverage over every grid point.
 * @param run the satellites, points, epoch, span and elevation mask
 * @returns per-point statistics and their summary
 */
export function runCoverage(run: CoverageRun): CoverageRunSummary {
  const strategy = run.strategy ?? 'band';
  const stepS = run.stepS ?? timeStepS();
  const steps = Math.max(1, Math.floor(run.spanS / stepS) + 1);
  const ground = run.points.map((point) => geodeticToEcef(point.lonLat[1], point.lonLat[0], 0));
  const pointLatDeg = run.points.map((point) => point.lonLat[1]);
  const radius = EARTH_RADIUS_KM + (run.satellites[0]?.altitudeKm ?? 0);
  // A satellite can only serve points within this angle of its sub-point.
  const reachDeg =
    Math.acos((EARTH_RADIUS_KM / radius) * Math.cos(Math.max(0, run.minElevationDeg) * DEG)) / DEG + 1;
  // Both tests below are dot products against these thresholds, so the hot loop
  // never calls acos or asin.
  const cosReach = Math.cos(reachDeg * DEG);
  const sinMask = Math.sin(run.minElevationDeg * DEG);
  const groundRadius = ground.map((point) => Math.hypot(point[0], point[1], point[2]));
  // One workspace per run: the arrays are reused for every step and point.
  const workspace = strategy === 'cell' ? createCellWorkspace(run.satellites.length, reachDeg) : undefined;

  const results: PointCoverage[] = run.points.map(() => ({
    maxGapS: run.spanS,
    coveredFraction: 0,
    minInView: 0,
  }));

  const coveredSteps = new Array<number>(run.points.length).fill(0);
  const longestRun = new Array<number>(run.points.length).fill(0);
  const currentRun = new Array<number>(run.points.length).fill(0);
  const leadingRun = new Array<number>(run.points.length).fill(0);
  const stillLeading = new Array<boolean>(run.points.length).fill(true);
  const minInView = new Array<number>(run.points.length).fill(Number.POSITIVE_INFINITY);

  const satelliteLat = new Array<number>(run.satellites.length).fill(0);
  const sortedLat = new Array<number>(run.satellites.length).fill(0);
  const order = Array.from({ length: run.satellites.length }, (_, index) => index);

  for (let step = 0; step < steps; step += 1) {
    const t = step * stepS;
    const positions = run.satellites.map((satellite) =>
      positionEcef(satellite, run.epochUnixSeconds, t),
    );
    const cellIndex = workspace;
    if (cellIndex !== undefined) {
      fillCells(cellIndex, positions);
    }

    if (strategy === 'band') {
      for (let index = 0; index < positions.length; index += 1) {
        const [x, y, z] = positions[index] as [number, number, number];
        satelliteLat[index] = Math.asin(z / Math.hypot(x, y, z)) / DEG;
      }
      order.sort((a, b) => (satelliteLat[a] as number) - (satelliteLat[b] as number));
      for (let index = 0; index < order.length; index += 1) {
        sortedLat[index] = satelliteLat[order[index] as number] as number;
      }
    }

    for (let pointIndex = 0; pointIndex < ground.length; pointIndex += 1) {
      const groundPoint = ground[pointIndex] as [number, number, number];
      let inView = 0;

      if (strategy === 'brute') {
        const gx = groundPoint[0];
        const gy = groundPoint[1];
        const gz = groundPoint[2];
        const gRadius = groundRadius[pointIndex] as number;
        for (let index = 0; index < positions.length; index += 1) {
          const ecef = positions[index] as [number, number, number];
          const cosine = (ecef[0] * gx + ecef[1] * gy + ecef[2] * gz) / (radius * gRadius);
          if (cosine < cosReach) {
            continue;
          }
          const dx = ecef[0] - gx;
          const dy = ecef[1] - gy;
          const dz = ecef[2] - gz;
          const range = Math.sqrt(dx * dx + dy * dy + dz * dz);
          if ((dx * gx + dy * gy + dz * gz) / (range * gRadius) >= sinMask) {
            inView += 1;
          }
        }
      } else if (strategy === 'cell' && cellIndex !== undefined) {
        const gx = groundPoint[0];
        const gy = groundPoint[1];
        const gz = groundPoint[2];
        const gRadius = groundRadius[pointIndex] as number;
        const candidates = cellIndex;
        const count = collectCandidates(candidates, groundPoint, reachDeg);
        for (let cursor = 0; cursor < count; cursor += 1) {
          const ecef = positions[candidates.buffer[cursor] as number] as [number, number, number];
          const cosine = (ecef[0] * gx + ecef[1] * gy + ecef[2] * gz) / (radius * gRadius);
          if (cosine < cosReach) {
            continue;
          }
          const dx = ecef[0] - gx;
          const dy = ecef[1] - gy;
          const dz = ecef[2] - gz;
          const range = Math.sqrt(dx * dx + dy * dy + dz * dz);
          if ((dx * gx + dy * gy + dz * gz) / (range * gRadius) >= sinMask) {
            inView += 1;
          }
        }
      } else {
        // Separation is at least the latitude difference, so a satellite
        // outside this band cannot reach the point.
        const latitude = pointLatDeg[pointIndex] as number;
        const from = lowerBound(sortedLat, latitude - reachDeg);
        const to = upperBound(sortedLat, latitude + reachDeg);
        const gx = groundPoint[0];
        const gy = groundPoint[1];
        const gz = groundPoint[2];
        const gRadius = groundRadius[pointIndex] as number;
        for (let cursor = from; cursor < to; cursor += 1) {
          const ecef = positions[order[cursor] as number] as [number, number, number];
          const cosine = (ecef[0] * gx + ecef[1] * gy + ecef[2] * gz) / (radius * gRadius);
          if (cosine < cosReach) {
            continue;
          }
          const dx = ecef[0] - gx;
          const dy = ecef[1] - gy;
          const dz = ecef[2] - gz;
          const range = Math.sqrt(dx * dx + dy * dy + dz * dz);
          if ((dx * gx + dy * gy + dz * gz) / (range * gRadius) >= sinMask) {
            inView += 1;
          }
        }
      }

      if (inView > 0) {
        coveredSteps[pointIndex] = (coveredSteps[pointIndex] ?? 0) + 1;
        currentRun[pointIndex] = 0;
        stillLeading[pointIndex] = false;
        minInView[pointIndex] = Math.min(minInView[pointIndex] ?? Number.POSITIVE_INFINITY, inView);
      } else {
        const run = (currentRun[pointIndex] ?? 0) + 1;
        currentRun[pointIndex] = run;
        longestRun[pointIndex] = Math.max(longestRun[pointIndex] ?? 0, run);
        if (stillLeading[pointIndex] === true) {
          leadingRun[pointIndex] = run;
        }
        // An uncovered step means the point is not in view at that instant, so
        // the smallest in-view count over the span is zero.
        minInView[pointIndex] = 0;
      }
    }
  }

  let worstGapS = 0;
  let coveredSum = 0;
  let worstInView = Number.POSITIVE_INFINITY;
  results.forEach((result, index) => {
    const covered = coveredSteps[index] ?? 0;
    result.coveredFraction = steps === 0 ? 0 : covered / steps;
    // A point never covered has a gap equal to the whole span; otherwise the
    // gap is the longest uncovered run, including one that ends the span.
    // A gap that starts before the span and ends inside it is one gap, not two:
    // the leading and trailing runs are added when the span neither starts nor
    // ends covered.
    const trailingRun = currentRun[index] ?? 0;
    const mergedRun = (leadingRun[index] ?? 0) > 0 && trailingRun > 0
      ? (leadingRun[index] as number) + trailingRun
      : (longestRun[index] ?? 0);
    result.maxGapS = covered === 0 ? run.spanS : Math.min(run.spanS, Math.max(mergedRun, longestRun[index] ?? 0) * stepS);
    result.minInView = covered === 0 ? 0 : (minInView[index] ?? 0);
    worstGapS = Math.max(worstGapS, result.maxGapS);
    coveredSum += result.coveredFraction;
    worstInView = Math.min(worstInView, result.minInView);
  });

  return {
    points: results,
    worstGapS,
    meanCoveredFraction: results.length === 0 ? 0 : coveredSum / results.length,
    worstInView: Number.isFinite(worstInView) ? worstInView : 0,
  };
}

/**
 * Sub-satellite latitude and longitude, for the map and for tests.
 * @param satellite the satellite
 * @param epochUnixSeconds epoch
 * @param secondsSinceEpoch offset
 * @returns latitude and longitude in degrees
 */
export function satelliteSubPoint(
  satellite: Orbit,
  epochUnixSeconds: number,
  secondsSinceEpoch: number,
): { latDeg: number; lonDeg: number } {
  const earthFixed = positionEcef(satellite, epochUnixSeconds, secondsSinceEpoch);
  const geodetic = ecefToGeodetic(earthFixed);
  return { latDeg: geodetic.latDeg, lonDeg: geodetic.lonDeg };
}
