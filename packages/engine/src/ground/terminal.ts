/**
 * Terminal-facing figures, PRD section 3.8, work package W5.8, decision D44.
 *
 * The terminal table needs three quantities that are pure geometry: the look angles to a
 * geostationary satellite, the Doppler shift along the path, and the one-way delay. The
 * requirement rows themselves carry PRD 3.8 tags and are not invented here.
 */

import { C_KM_S, EARTH_RADIUS_KM } from '../orbit/constants';

/** Altitude of a geostationary orbit, kilometres. */
const GEO_ALTITUDE_KM = 35_786;

/** A look angle result. */
export interface LookAngles {
  /** Azimuth clockwise from north, degrees. */
  azimuthDeg: number;
  /** Elevation above the local horizon, degrees. Negative when below it. */
  elevationDeg: number;
  /** Slant range, kilometres. */
  rangeKm: number;
}

/** Degrees to radians. */
const RAD = Math.PI / 180;

/**
 * Look angles to a geostationary satellite, closed form.
 *
 * The satellite sits on the equator at `satelliteLonDeg`; the target is at a latitude and
 * longitude. The range follows the law of cosines on the central angle, and elevation and
 * azimuth from the local geometry.
 * @param satelliteLonDeg sub-satellite longitude
 * @param targetLonDeg target longitude
 * @param targetLatDeg target latitude
 * @returns azimuth, elevation and slant range
 */
export function geoLookAngles(satelliteLonDeg: number, targetLonDeg: number, targetLatDeg: number): LookAngles {
  const deltaLon = (satelliteLonDeg - targetLonDeg) * RAD;
  const lat = targetLatDeg * RAD;
  const centralAngle = Math.acos(Math.cos(lat) * Math.cos(deltaLon));
  const radius = EARTH_RADIUS_KM + GEO_ALTITUDE_KM;
  const rangeKm = Math.sqrt(
    EARTH_RADIUS_KM * EARTH_RADIUS_KM + radius * radius - 2 * EARTH_RADIUS_KM * radius * Math.cos(centralAngle),
  );

  // Elevation from the triangle: the satellite is above the horizon when the central angle
  // is inside the Earth's angular radius as seen from the satellite.
  const elevationRad =
    Math.atan2(
      radius * Math.cos(centralAngle) - EARTH_RADIUS_KM,
      radius * Math.sin(centralAngle),
    );
  const elevationDeg = elevationRad / RAD;

  // Azimuth from north, with the satellite on the equator: the denominator is negative for
  // a northern target, which is what puts the answer south rather than north.
  const azimuthRad = Math.atan2(Math.sin(deltaLon), -Math.sin(lat) * Math.cos(deltaLon));
  const azimuthDeg = ((azimuthRad / RAD + 360) % 360);

  return { azimuthDeg, elevationDeg, rangeKm };
}

/**
 * Doppler shift for a range rate.
 *
 * A closing path has a negative range rate and shifts the carrier up, which is the sign
 * convention a terminal must correct for.
 * @param frequencyHz carrier frequency
 * @param rangeRateMs range rate, positive when receding
 * @returns the shift in hertz, positive when the carrier rises
 */
export function dopplerShiftHz(frequencyHz: number, rangeRateMs: number): number {
  const shift = (-frequencyHz * rangeRateMs) / (C_KM_S * 1_000);
  // Avoid a negative zero, which reads as a different answer from zero.
  return shift === 0 ? 0 : shift;
}

/**
 * Range rate from consecutive samples.
 * @param samples range samples with their times
 * @returns the rate in metres per second between the first and last sample
 */
export function rangeRateMs(samples: ReadonlyArray<{ timeS: number; rangeKm: number }>): number {
  if (samples.length < 2) {
    throw new Error('A rate needs at least two samples');
  }
  const first = samples[0]!;
  const last = samples[samples.length - 1]!;
  const interval = last.timeS - first.timeS;
  if (interval <= 0) {
    throw new Error('Samples must be in time order');
  }
  return ((last.rangeKm - first.rangeKm) * 1_000) / interval;
}

/**
 * One-way propagation delay.
 * @param rangeKm slant range
 * @returns seconds
 */
export function oneWayDelayS(rangeKm: number): number {
  if (rangeKm < 0) {
    throw new Error('Range must not be negative');
  }
  return rangeKm / C_KM_S;
}

/**
 * Round-trip delay, which is what a timing advance has to cover.
 * @param rangeKm slant range
 * @returns seconds
 */
export function roundTripDelayS(rangeKm: number): number {
  return 2 * oneWayDelayS(rangeKm);
}
