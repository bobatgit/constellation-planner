import { EARTH_RADIUS_KM, MU_KM3_S2 } from './constants';

/**
 * Coverage geometry in closed form, PRD section 4.3.
 *
 * Every function takes its inputs as arguments and reads no clock, which is the
 * property the purity check and P2-11 depend on.
 */

const DEG = Math.PI / 180;

/**
 * Nadir angle at the satellite: the angle at the satellite between straight
 * down and the line to the target.
 * @param altitudeKm altitude above the mean radius
 * @param elevationDeg elevation angle at the target in degrees
 * @returns the nadir angle in degrees
 */
export function nadirAngleDeg(altitudeKm: number, elevationDeg: number): number {
  const ratio = (EARTH_RADIUS_KM * Math.cos(elevationDeg * DEG)) / (EARTH_RADIUS_KM + altitudeKm);
  return (Math.asin(ratio) / DEG);
}

/**
 * Central half-angle of the footprint: the Earth-central angle from the
 * sub-satellite point to the horizon at the given elevation.
 * @param altitudeKm altitude above the mean radius
 * @param elevationDeg elevation angle at the target in degrees
 * @returns the half-angle in degrees
 */
export function centralHalfAngleDeg(altitudeKm: number, elevationDeg: number): number {
  const ratio = (EARTH_RADIUS_KM * Math.cos(elevationDeg * DEG)) / (EARTH_RADIUS_KM + altitudeKm);
  return (Math.acos(ratio) / DEG) - elevationDeg;
}

/**
 * Slant range from the satellite to a target at the given elevation.
 * @param altitudeKm altitude above the mean radius
 * @param elevationDeg elevation angle at the target in degrees
 * @returns the range in kilometres
 */
export function slantRangeKm(altitudeKm: number, elevationDeg: number): number {
  const radius = EARTH_RADIUS_KM + altitudeKm;
  const projected = EARTH_RADIUS_KM * Math.cos(elevationDeg * DEG);
  return Math.sqrt(radius * radius - projected * projected) - EARTH_RADIUS_KM * Math.sin(elevationDeg * DEG);
}

/**
 * Ground radius of the footprint.
 * @param centralHalfAngleDegrees central half-angle in degrees
 * @returns the radius in kilometres
 */
export function footprintRadiusKm(centralHalfAngleDegrees: number): number {
  return EARTH_RADIUS_KM * centralHalfAngleDegrees * DEG;
}

/**
 * Area of a spherical cap, which is the footprint area on a spherical Earth.
 * @param centralHalfAngleDegrees central half-angle in degrees
 * @returns the area in square kilometres
 */
export function footprintAreaKm2(centralHalfAngleDegrees: number): number {
  return 2 * Math.PI * EARTH_RADIUS_KM ** 2 * (1 - Math.cos(centralHalfAngleDegrees * DEG));
}

/**
 * Orbital period of a circular orbit.
 * @param altitudeKm altitude above the mean radius
 * @returns the period in seconds
 */
export function orbitalPeriodS(altitudeKm: number): number {
  const semiMajor = EARTH_RADIUS_KM + altitudeKm;
  return 2 * Math.PI * Math.sqrt((semiMajor * semiMajor * semiMajor) / MU_KM3_S2);
}

/**
 * Fraction of an orbit in eclipse, for a circular orbit whose plane makes the
 * given angle with the Sun direction.
 *
 * The shadow cylinder is entered when the satellite is more than the shadow
 * half-angle from the anti-Sun direction. The PRD golden value for a 550 km
 * orbit at beta 0 is 35.6 minutes, which this reproduces.
 * @param altitudeKm altitude above the mean radius
 * @param betaDeg angle between the orbit plane and the Sun direction
 * @returns the eclipse fraction between 0 and 1
 */
export function eclipseFraction(altitudeKm: number, betaDeg: number): number {
  const radius = EARTH_RADIUS_KM + altitudeKm;
  const beta = betaDeg * DEG;
  // No eclipse once the orbit plane is clear of the shadow cylinder.
  const shadowLimit = Math.asin(EARTH_RADIUS_KM / radius);
  if (Math.abs(beta) >= shadowLimit) {
    return 0;
  }
  const numerator = Math.sqrt(altitudeKm * altitudeKm + 2 * EARTH_RADIUS_KM * altitudeKm);
  const ratio = numerator / (radius * Math.cos(beta));
  return Math.acos(Math.min(1, Math.max(-1, ratio))) / Math.PI;
}
