import { EARTH_RADIUS_KM, J2, MU_KM3_S2 } from './constants';
import { eciToEcef, gmstRadians, type Vector3 } from './frames';

/**
 * Circular-orbit propagation with J2 secular drift, PRD section 4.5.
 *
 * Closed form, no integration: the semi-major axis, eccentricity and
 * inclination stay fixed while the right ascension of the node and the argument
 * of latitude drift at rates that depend only on the orbit. The epoch is always
 * an argument.
 */

const DEG = Math.PI / 180;

/** One circular orbit, as the propagator needs it. */
export interface Orbit {
  altitudeKm: number;
  inclinationDeg: number;
  /** Right ascension of the ascending node at the epoch, in degrees. */
  raanDeg: number;
  /** Argument of latitude at the epoch, in degrees. */
  argLatDeg: number;
}

/** Secular drift rates. */
export interface J2Rates {
  /** Radians per second of right ascension. */
  raanDot: number;
  /** Radians per second of argument of latitude. */
  argLatDot: number;
  /** Mean motion in radians per second, before the J2 correction. */
  meanMotion: number;
}

/**
 * Mean motion of a circular orbit.
 * @param altitudeKm altitude above the mean radius
 * @returns radians per second
 */
export function meanMotion(altitudeKm: number): number {
  const semiMajor = EARTH_RADIUS_KM + altitudeKm;
  return Math.sqrt(MU_KM3_S2 / (semiMajor * semiMajor * semiMajor));
}

/**
 * J2 secular rates for a circular orbit.
 * @param orbit the orbit
 * @returns the drift rates from PRD section 4.5
 */
export function j2Rates(orbit: Orbit): J2Rates {
  const semiMajor = EARTH_RADIUS_KM + orbit.altitudeKm;
  const n = meanMotion(orbit.altitudeKm);
  const factor = 1.5 * J2 * (EARTH_RADIUS_KM / semiMajor) ** 2;
  const cosI = Math.cos(orbit.inclinationDeg * DEG);
  return {
    raanDot: -factor * n * cosI,
    argLatDot: n * (1 + factor * (4 * cosI * cosI - 1)),
    meanMotion: n,
  };
}

/**
 * Orbital period including the J2 correction to the argument of latitude.
 * @param orbit the orbit
 * @returns the period in seconds
 */
export function driftedPeriodS(orbit: Orbit): number {
  return (2 * Math.PI) / j2Rates(orbit).argLatDot;
}

/**
 * Right ascension that places a satellite over a given Earth-fixed longitude at
 * the epoch. RAAN is inertial, so the Earth-fixed longitude alone cannot fix it.
 * @param lonDeg wanted sub-satellite longitude in degrees
 * @param epochUnixSeconds epoch as Unix seconds
 * @returns the right ascension in degrees, in the range 0 to 360
 */
export function raanForSubPointLon(lonDeg: number, epochUnixSeconds: number): number {
  const gmstDeg = (gmstRadians(epochUnixSeconds) * 180) / Math.PI;
  return ((lonDeg + gmstDeg) % 360 + 360) % 360;
}

/**
 * Position in the inertial frame at a time offset from the epoch.
 * @param orbit the orbit
 * @param secondsSinceEpoch offset from the epoch
 * @returns the ECI position in kilometres
 */
export function positionEci(orbit: Orbit, secondsSinceEpoch: number): Vector3 {
  const rates = j2Rates(orbit);
  const radius = EARTH_RADIUS_KM + orbit.altitudeKm;
  const raan = orbit.raanDeg * DEG + rates.raanDot * secondsSinceEpoch;
  const argLat = orbit.argLatDeg * DEG + rates.argLatDot * secondsSinceEpoch;
  const cosI = Math.cos(orbit.inclinationDeg * DEG);

  const cosU = Math.cos(argLat);
  const sinU = Math.sin(argLat);
  const cosO = Math.cos(raan);
  const sinO = Math.sin(raan);

  return [
    radius * (cosO * cosU - sinO * sinU * cosI),
    radius * (sinO * cosU + cosO * sinU * cosI),
    radius * sinU * Math.sin(orbit.inclinationDeg * DEG),
  ];
}

/**
 * Position in the Earth-fixed frame at a time offset from the epoch.
 * @param orbit the orbit
 * @param epochUnixSeconds epoch as Unix seconds
 * @param secondsSinceEpoch offset from the epoch
 * @returns the ECEF position in kilometres
 */
export function positionEcef(orbit: Orbit, epochUnixSeconds: number, secondsSinceEpoch: number): Vector3 {
  return eciToEcef(positionEci(orbit, secondsSinceEpoch), gmstRadians(epochUnixSeconds + secondsSinceEpoch));
}

/**
 * Latitude, longitude and height of an Earth-fixed position, for ground tracks.
 * @param ecef position in kilometres
 * @returns latitude and longitude in degrees
 */
export function subPoint(ecef: Vector3): { latDeg: number; lonDeg: number } {
  const [x, y, z] = ecef;
  const lonDeg = Math.atan2(y, x) / DEG;
  const latDeg = Math.atan2(z, Math.hypot(x, y)) / DEG;
  return { latDeg, lonDeg };
}

/**
 * Time step for a propagation run.
 * @param minimumContactS shortest pass length, when it is known
 * @returns the step in seconds, at most 30
 */
export function timeStepS(minimumContactS?: number): number {
  if (minimumContactS === undefined) {
    return 30;
  }
  return Math.min(30, minimumContactS / 8);
}

/**
 * Sample a ground track.
 * @param orbit the orbit
 * @param epochUnixSeconds epoch as Unix seconds
 * @param spanS span in seconds, 86,400 by default
 * @param stepS step in seconds, from {@link timeStepS}
 * @returns one sub-point per step
 */
export function groundTrack(
  orbit: Orbit,
  epochUnixSeconds: number,
  spanS = 86_400,
  stepS = timeStepS(),
): Array<{ t: number; latDeg: number; lonDeg: number }> {
  const samples: Array<{ t: number; latDeg: number; lonDeg: number }> = [];
  for (let t = 0; t <= spanS; t += stepS) {
    const point = subPoint(positionEcef(orbit, epochUnixSeconds, t));
    samples.push({ t, latDeg: point.latDeg, lonDeg: point.lonDeg });
  }
  return samples;
}
