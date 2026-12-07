import type { GridPoint } from './grid';
import { buildWalker, runCoverage } from './coverage-run';
import { quantiseHalfAngle } from './atlas';
import { EARTH_RADIUS_KM } from './constants';

/**
 * Walker atlas row builder, PRD section 7.
 *
 * A row answers one question: for this many satellites in this inclination, how
 * large a footprint is needed to keep N satellites in view over this latitude
 * bin? The half-angle and the altitude are the same fact seen twice, so each
 * candidate half-angle is turned into an altitude and the constellation is
 * actually run at that altitude. The scan goes coarse, then refines to the
 * stored quantum, so a stored row can be re-checked one step lower.
 */

/** Largest half-angle the scan will try, in degrees. */
const MAX_HALF_ANGLE_DEG = 80;

/** Sampled longitudes per latitude row. */
const LONGITUDE_STEP_DEG = 30;

/** Sampled latitudes inside a bin, relative to its centre. */
const LATITUDE_OFFSETS_DEG = [-3, -1.5, 0, 1.5, 3];

/** Sampling window for a row. */
const WINDOW_S = 3_600;

/** Sampling step for a row. */
const STEP_S = 120;

const DEG = Math.PI / 180;

/** What a row describes. */
export interface AtlasRequest {
  totalSatellites: number;
  planes: number;
  inclinationDeg: number;
  latitudeBinDeg: number;
  nInView: number;
  elevationDeg: number;
}

/**
 * Altitude whose footprint has the given half-angle at the given elevation.
 * @param halfAngleDeg central half-angle of the footprint
 * @param elevationDeg minimum elevation at the target
 * @returns the altitude in kilometres, or undefined when no altitude exists
 */
export function altitudeForHalfAngle(halfAngleDeg: number, elevationDeg: number): number | undefined {
  const sum = (halfAngleDeg + elevationDeg) * DEG;
  const cosSum = Math.cos(sum);
  if (cosSum <= 0) {
    return undefined;
  }
  return (EARTH_RADIUS_KM * Math.cos(elevationDeg * DEG)) / cosSum - EARTH_RADIUS_KM;
}

/**
 * Sample points inside a latitude bin.
 * @param latitudeBinDeg centre of the bin
 * @returns grid points covering the bin
 */
export function binPoints(latitudeBinDeg: number): GridPoint[] {
  const points: GridPoint[] = [];
  for (const offset of LATITUDE_OFFSETS_DEG) {
    const lat = Math.max(-89.9, Math.min(89.9, latitudeBinDeg + offset));
    for (let lon = 0; lon < 360; lon += LONGITUDE_STEP_DEG) {
      points.push({ lonLat: [lon, lat], exact: false });
    }
  }
  return points;
}

/**
 * Whether the constellation at the altitude implied by a half-angle meets N in
 * view everywhere in the bin.
 * @param request the row to test
 * @param halfAngleDeg candidate half-angle
 * @returns true when the requirement is met
 */
export function meetsRequirement(request: AtlasRequest, halfAngleDeg: number): boolean {
  const altitudeKm = altitudeForHalfAngle(halfAngleDeg, request.elevationDeg);
  if (altitudeKm === undefined || altitudeKm < 200 || altitudeKm > 40_000) {
    return false;
  }
  const satellites = buildWalker({
    totalSatellites: request.totalSatellites,
    planes: request.planes,
    phasing: 1,
    altitudeKm,
    inclinationDeg: request.inclinationDeg,
  });
  const summary = runCoverage({
    satellites,
    points: binPoints(request.latitudeBinDeg),
    epochUnixSeconds: 1_797_000_000,
    spanS: WINDOW_S,
    stepS: STEP_S,
    minElevationDeg: request.elevationDeg,
  });
  return summary.worstInView >= request.nInView && summary.meanCoveredFraction >= 0.999;
}

/**
 * Required half-angle for one row, by a coarse scan then a fine one.
 * @param request the row to build
 * @returns the smallest stored half-angle that meets the requirement, or undefined
 */
export function requiredHalfAngleDeg(request: AtlasRequest): number | undefined {
  let bracketStart = 0;
  for (let coarse = 1; coarse <= MAX_HALF_ANGLE_DEG; coarse += 1) {
    if (meetsRequirement(request, coarse)) {
      bracketStart = coarse - 1;
      break;
    }
  }
  if (bracketStart === 0 && !meetsRequirement(request, 1)) {
    return undefined;
  }

  for (let step = 0; step <= 100; step += 1) {
    const candidate = quantiseHalfAngle(bracketStart + step * 0.01);
    if (candidate <= 0) {
      continue;
    }
    if (meetsRequirement(request, candidate)) {
      return candidate;
    }
  }
  return undefined;
}
