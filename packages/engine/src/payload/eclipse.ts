/**
 * Eclipse geometry, PRD section 4.9, work package W5.3.
 *
 * The cylindrical shadow model: the orbit is circular, the Sun's rays are parallel, and the
 * satellite is eclipsed while it is behind the cylinder the Earth casts. That gives a
 * closed-form eclipse fraction, which is what the array and battery sizing needs. The
 * array and battery parametrics themselves are SMAD table values and are not here.
 */

import { EARTH_RADIUS_KM, MU_KM3_S2 } from '../orbit/constants';

/**
 * Orbital period of a circular orbit.
 * @param altitudeKm altitude above the mean radius
 * @returns period in seconds
 */
export function orbitalPeriodS(altitudeKm: number): number {
  if (altitudeKm <= 0) {
    throw new Error('Altitude must be positive');
  }
  const radius = EARTH_RADIUS_KM + altitudeKm;
  return 2 * Math.PI * Math.sqrt((radius * radius * radius) / MU_KM3_S2);
}

/**
 * Beta angle at which the satellite stops entering the shadow.
 * @param altitudeKm altitude
 * @returns the critical beta in degrees
 */
export function criticalBetaDeg(altitudeKm: number): number {
  const radius = EARTH_RADIUS_KM + altitudeKm;
  return (Math.asin(EARTH_RADIUS_KM / radius) * 180) / Math.PI;
}

/**
 * Fraction of one orbit spent in eclipse, cylindrical shadow model.
 *
 * `f = (1 / pi) arccos( sqrt(h^2 + 2 R h) / ((R + h) cos beta) )`, and zero once the beta
 * angle passes the critical value, where the orbit no longer crosses the shadow cylinder.
 * @param altitudeKm altitude
 * @param betaDeg angle between the orbit plane and the Sun direction
 * @returns the fraction, 0 to 0.5
 */
export function eclipseFraction(altitudeKm: number, betaDeg: number): number {
  const beta = (Math.abs(betaDeg) * Math.PI) / 180;
  const radius = EARTH_RADIUS_KM + altitudeKm;
  const numerator = Math.sqrt(altitudeKm * altitudeKm + 2 * EARTH_RADIUS_KM * altitudeKm);
  const denominator = radius * Math.cos(beta);
  if (denominator <= 0) {
    return 0;
  }
  const ratio = numerator / denominator;
  if (ratio >= 1) {
    return 0;
  }
  return Math.acos(ratio) / Math.PI;
}

/**
 * Eclipse duration in minutes.
 * @param altitudeKm altitude
 * @param betaDeg beta angle
 * @returns minutes in shadow per orbit
 */
export function eclipseDurationMin(altitudeKm: number, betaDeg: number): number {
  return (eclipseFraction(altitudeKm, betaDeg) * orbitalPeriodS(altitudeKm)) / 60;
}

/**
 * Sunlit fraction of the orbit.
 * @param altitudeKm altitude
 * @param betaDeg beta angle
 * @returns the fraction, 0.5 to 1
 */
export function sunlitFraction(altitudeKm: number, betaDeg: number): number {
  return 1 - eclipseFraction(altitudeKm, betaDeg);
}
