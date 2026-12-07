import { centralHalfAngleDeg } from './coverage';

/**
 * Tier 1 sizing methods, PRD section 4.4.
 *
 * Each method is closed form and takes its geometry as arguments, so a result
 * can be reproduced from the formula and the golden test alone. Answers from
 * the oracle consultation of 6 December 2026: 8,062 km in gate P2-3 is an
 * altitude, and the ring formula is undefined unless lambda exceeds phi_max.
 */

const DEG = Math.PI / 180;

/** One sizing answer. */
export interface Sizing {
  perPlane: number;
  planes: number;
  total: number;
  /** Margin over the plane condition in degrees, for the golden case. */
  marginDeg: number;
}

/**
 * Street half-width for streets of coverage.
 * @param lambdaDeg central half-angle of one satellite in degrees
 * @param perPlane satellites per plane
 * @returns the half-width c in degrees
 */
export function streetHalfWidthDeg(lambdaDeg: number, perPlane: number): number {
  const ratio = Math.cos(lambdaDeg * DEG) / Math.cos(Math.PI / perPlane);
  if (ratio > 1) {
    throw new Error(`No street half-width exists for lambda ${lambdaDeg}° at ${perPlane} per plane`);
  }
  return Math.acos(ratio) / DEG;
}

/**
 * Planes needed for the streets condition.
 * @param lambdaDeg central half-angle in degrees
 * @param cDeg street half-width in degrees
 * @returns the number of planes and the margin over π in degrees
 */
export function streetsPlanes(lambdaDeg: number, cDeg: number): { planes: number; marginDeg: number } {
  const required = ((180 - 2 * cDeg) / (lambdaDeg + cDeg)) + 1;
  const planes = Math.ceil(required - 1e-12);
  const marginDeg = (planes - 1) * (lambdaDeg + cDeg) + 2 * cDeg - 180;
  return { planes, marginDeg };
}

/**
 * Smallest total from a scan over satellites per plane.
 *
 * The scan starts at the smallest per-plane count the geometry allows and keeps
 * the lowest total, so the answer is a minimum rather than a chosen pair.
 * @param lambdaDeg central half-angle in degrees
 * @returns the best sizing found
 */
export function streetsSizing(lambdaDeg: number): Sizing {
  let best: Sizing | undefined;
  const first = Math.max(3, Math.ceil(180 / lambdaDeg));
  for (let perPlane = first; perPlane <= 60; perPlane += 1) {
    let cDeg: number;
    try {
      cDeg = streetHalfWidthDeg(lambdaDeg, perPlane);
    } catch {
      continue;
    }
    const { planes, marginDeg } = streetsPlanes(lambdaDeg, cDeg);
    const total = perPlane * planes;
    if (best === undefined || total < best.total) {
      best = { perPlane, planes, total, marginDeg };
    }
  }
  if (best === undefined) {
    throw new Error(`No streets sizing exists for lambda ${lambdaDeg}°`);
  }
  return best;
}

/**
 * Satellites in an equatorial ring.
 * @param lambdaDeg central half-angle in degrees
 * @param phiMaxDeg highest latitude the ring must serve
 * @returns the satellite count
 */
export function ringSatellites(lambdaDeg: number, phiMaxDeg: number): number {
  if (lambdaDeg <= phiMaxDeg) {
    throw new Error(`A ring needs lambda ${lambdaDeg}° above phi_max ${phiMaxDeg}°`);
  }
  const ratio = Math.cos(lambdaDeg * DEG) / Math.cos(phiMaxDeg * DEG);
  return Math.ceil(180 / (Math.acos(ratio) / DEG) - 1e-12);
}

/**
 * Central half-angle of a geostationary slot.
 * @param elevationDeg minimum elevation at the target
 * @returns the half-angle in degrees
 */
export function geoLambdaDeg(elevationDeg: number): number {
  return centralHalfAngleDeg(35_786, elevationDeg);
}

/**
 * Whether a slot serves a point.
 * @param latDeg latitude of the point
 * @param deltaLonDeg longitude difference to the slot
 * @param lambdaGeoDeg slot half-angle in degrees
 * @returns true when the point is inside the slot footprint
 */
export function geoSlotCovers(latDeg: number, deltaLonDeg: number, lambdaGeoDeg: number): boolean {
  return (
    Math.cos(latDeg * DEG) * Math.cos(deltaLonDeg * DEG) >= Math.cos(lambdaGeoDeg * DEG) - 1e-12
  );
}

/**
 * Highest latitude covered between two slots of a ring.
 * @param lambdaGeoDeg slot half-angle in degrees
 * @param separationDeg longitude separation of neighbouring slots
 * @returns the latitude limit in degrees
 */
export function geoCoverageLatitudeDeg(lambdaGeoDeg: number, separationDeg: number): number {
  const ratio = Math.cos(lambdaGeoDeg * DEG) / Math.cos((separationDeg / 2) * DEG);
  if (ratio <= 0 || ratio > 1) {
    throw new Error(`Slots ${separationDeg}° apart do not cover a latitude band`);
  }
  return Math.acos(ratio) / DEG;
}

/**
 * Fraction of time a satellite at the given inclination spends over a latitude.
 * @param latDeg latitude in degrees
 * @param inclinationDeg inclination in degrees
 * @returns the density, zero outside the reachable band
 */
export function dwellDensity(latDeg: number, inclinationDeg: number): number {
  const sinI = Math.sin(inclinationDeg * DEG);
  const sinPhi = Math.sin(latDeg * DEG);
  const inside = sinI * sinI - sinPhi * sinPhi;
  if (inside <= 0) {
    return 0;
  }
  return Math.cos(latDeg * DEG) / (Math.PI * Math.sqrt(inside));
}

/**
 * Least half-angle that satisfies the streets-of-coverage condition.
 *
 * The condition is (p − 1)(λ + c) + 2c ≥ 180 degrees with
 * cos c = cos λ / cos(180/s), which increases with λ, so the smallest λ that
 * meets it is found by bisection. This is the geometric basis for an atlas row:
 * it does not sample anything.
 * @param perPlane satellites per plane, s
 * @param planes number of planes, p
 * @returns the half-angle in degrees
 */
export function lambdaForStreets(perPlane: number, planes: number): number {
  if (perPlane < 3 || planes < 2) {
    throw new Error('Streets of coverage needs at least three satellites per plane and two planes');
  }
  const spacing = 180 / perPlane;
  const halfWidth = (lambdaDeg: number): number => {
    const ratio = Math.cos(lambdaDeg * DEG) / Math.cos(spacing * DEG);
    if (ratio > 1) {
      return Number.NEGATIVE_INFINITY;
    }
    return Math.acos(ratio) / DEG;
  };

  const condition = (lambdaDeg: number): number => {
    const c = halfWidth(lambdaDeg);
    if (!Number.isFinite(c)) {
      return Number.NEGATIVE_INFINITY;
    }
    return (planes - 1) * (lambdaDeg + c) + 2 * c - 180;
  };

  let low = spacing;
  let high = 90;
  // The condition is monotone in lambda, so bisect for the crossing.
  for (let step = 0; step < 200; step += 1) {
    const middle = (low + high) / 2;
    if (condition(middle) >= 0) {
      high = middle;
    } else {
      low = middle;
    }
  }
  return high;
}
