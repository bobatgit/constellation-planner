import { EARTH_RADIUS_KM, J2, MU_KM3_S2, SECONDS_PER_DAY } from './constants';

/**
 * Candidate geometry enumeration, PRD section 5.5 and plan W3.4.
 *
 * The plan fixes the ladders: LEO 300 to 2,000 km in 25 km steps, MEO 5,000 to
 * 25,000 km in 500 km steps, and GEO fixed at its altitude. Inclinations come
 * from the targets' latitude extent, the polar band, and the sun-synchronous
 * value, which is computed here from the engine's constants rather than copied
 * from a table. The atlas set is absent until P2-8 ships a table (D64, D67).
 */

/** One geometry the sizing methods can try. */
export interface OrbitGeometry {
  orbitClass: 'LEO' | 'MEO' | 'GEO';
  altitudeKm: number;
  inclinationDeg: number;
}

/** LEO ladder start, in kilometres. */
export const LEO_MIN_KM = 300;

/** LEO ladder end, in kilometres. */
export const LEO_MAX_KM = 2_000;

/** LEO ladder step, in kilometres. */
export const LEO_STEP_KM = 25;

/** MEO ladder start, in kilometres. */
export const MEO_MIN_KM = 5_000;

/** MEO ladder end, in kilometres. */
export const MEO_MAX_KM = 25_000;

/** MEO ladder step, in kilometres. */
export const MEO_STEP_KM = 500;

/** GEO altitude, in kilometres. */
export const GEO_ALTITUDE_KM = 35_786;

/** Candidates one solve may enumerate, PRD section 5.5. */
export const MAX_CANDIDATES = 5_000;

/** Polar band the plan names, in degrees. */
const POLAR_MIN_DEG = 86;

/** Sun-synchronous nodal rate: one revolution per tropical year, radians per second. */
const SUN_RATE_RAD_S = (2 * Math.PI) / (365.2422 * SECONDS_PER_DAY);

/**
 * Sun-synchronous inclination for a circular orbit.
 *
 * The nodal regression of a J2-perturbed orbit is
 * `dOmega/dt = -1.5 n J2 (R/a)^2 cos i`; setting it to the sun's mean motion and
 * solving for the inclination gives the value below. It is computed, not tabulated,
 * so it follows the constants rather than a remembered number.
 * @param altitudeKm circular altitude
 * @returns inclination in degrees, between 90 and 180
 */
export function sunSynchronousInclinationDeg(altitudeKm: number): number {
  const a = EARTH_RADIUS_KM + altitudeKm;
  const n = Math.sqrt(MU_KM3_S2 / (a * a * a));
  const regression = 1.5 * n * J2 * (EARTH_RADIUS_KM / a) ** 2;
  const cosI = -SUN_RATE_RAD_S / regression;
  if (cosI < -1 || cosI > 1) {
    throw new Error(`No sun-synchronous inclination exists at ${altitudeKm} km`);
  }
  return (Math.acos(cosI) * 180) / Math.PI;
}

/** Round to a tenth of a degree and drop the negative zero. */
function roundDeg(value: number): number {
  return Math.round(value * 10) / 10 + 0;
}

/**
 * Inclinations to try at one altitude.
 * @param altitudeKm the altitude
 * @param orbitClass its class
 * @param extentDeg highest absolute target latitude, 0 when there are no targets
 * @returns sorted, de-duplicated inclinations in degrees
 */
export function inclinationsDeg(altitudeKm: number, orbitClass: OrbitGeometry['orbitClass'], extentDeg: number): number[] {
  if (orbitClass === 'GEO') {
    return [0];
  }
  const values = new Set<number>();
  if (extentDeg > 0) {
    // The smallest inclination that still reaches the targets.
    values.add(roundDeg(Math.min(extentDeg, 90)));
  }
  values.add(POLAR_MIN_DEG);
  values.add(90);
  if (orbitClass === 'LEO') {
    // A sun-synchronous orbit is a LEO choice; at MEO altitudes the regression
    // needed is not reachable.
    try {
      values.add(roundDeg(sunSynchronousInclinationDeg(altitudeKm)));
    } catch {
      // No sun-synchronous inclination at this altitude, so the band is not offered.
    }
  }
  return [...values].sort((a, b) => a - b);
}

/**
 * Enumerate the geometries the orbit choice allows.
 * @param options class filter, typed altitude or inclination, target extent and cap
 * @returns geometries in ascending altitude order, at most the cap
 */
export function enumerateGeometries(options: {
  class?: 'auto' | 'LEO' | 'MEO' | 'GEO';
  altitudeKm?: number;
  inclinationDeg?: number;
  extentDeg: number;
  cap?: number;
}): OrbitGeometry[] {
  const wanted = options.class ?? 'auto';
  const cap = options.cap ?? MAX_CANDIDATES;
  const geometries: OrbitGeometry[] = [];

  const push = (orbitClass: OrbitGeometry['orbitClass'], altitudeKm: number): void => {
    for (const inclinationDeg of inclinationsDeg(altitudeKm, orbitClass, options.extentDeg)) {
      geometries.push({ orbitClass, altitudeKm, inclinationDeg });
    }
  };

  if (options.altitudeKm !== undefined) {
    // A typed altitude replaces the ladder, but the class still comes from it.
    const altitudeKm = options.altitudeKm;
    const orbitClass: OrbitGeometry['orbitClass'] = altitudeKm <= LEO_MAX_KM ? 'LEO' : altitudeKm < GEO_ALTITUDE_KM ? 'MEO' : 'GEO';
    if (wanted === 'auto' || wanted === orbitClass) {
      push(orbitClass, altitudeKm);
    }
  } else {
    if (wanted === 'auto' || wanted === 'LEO') {
      for (let altitudeKm = LEO_MIN_KM; altitudeKm <= LEO_MAX_KM; altitudeKm += LEO_STEP_KM) {
        push('LEO', altitudeKm);
      }
    }
    if (wanted === 'auto' || wanted === 'MEO') {
      for (let altitudeKm = MEO_MIN_KM; altitudeKm <= MEO_MAX_KM; altitudeKm += MEO_STEP_KM) {
        push('MEO', altitudeKm);
      }
    }
    if (wanted === 'auto' || wanted === 'GEO') {
      push('GEO', GEO_ALTITUDE_KM);
    }
  }

  const filtered = options.inclinationDeg === undefined
    ? geometries
    : geometries.filter((geometry) => geometry.inclinationDeg === options.inclinationDeg);
  return filtered.slice(0, cap);
}

/**
 * Thin a geometry list evenly while keeping both ends.
 *
 * The ladders are far longer than a solve can afford to size in the Tier 1 budget
 * once the frontier and its scoring are counted, and taking the first N entries
 * keeps only the lowest LEO rows, which are the worst for multiple coverage. An
 * even spread keeps every class represented.
 * @param geometries the full list, in ascending altitude order
 * @param limit most geometries to return
 * @returns the kept geometries, in their original order
 */
export function spreadGeometries(geometries: readonly OrbitGeometry[], limit: number): OrbitGeometry[] {
  if (limit <= 0 || geometries.length === 0) {
    return [];
  }
  if (geometries.length <= limit) {
    return [...geometries];
  }
  if (limit === 1) {
    return [geometries[0]!];
  }
  const kept: OrbitGeometry[] = [];
  const seen = new Set<number>();
  for (let index = 0; index < limit; index += 1) {
    const at = Math.round((index * (geometries.length - 1)) / (limit - 1));
    if (seen.has(at)) {
      continue;
    }
    seen.add(at);
    kept.push(geometries[at]!);
  }
  return kept;
}
