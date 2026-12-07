/**
 * Two-line element writer, PRD section 12, work package W8.3, decision D55.
 *
 * A TLE is fixed-width text with a checksum, so it is either exactly right or rejected by whatever
 * reads it. The elements are the design's own mean elements at the design epoch: eccentricity zero,
 * argument of perigee zero, and the mean anomaly carrying the argument of latitude, which is what makes
 * a circular Walker design representable in a format that assumes an ellipse.
 */

import { EARTH_RADIUS_KM, MU_KM3_S2 } from '@cp/engine';

/** Everything a TLE needs. */
export interface TleInput {
  /** Catalogue number to print; a placeholder when the design has none. */
  satelliteNumber: number;
  /** Design epoch, Unix seconds. */
  epochUnixSeconds: number;
  /** Inclination, degrees. */
  inclinationDeg: number;
  /** Right ascension of the ascending node at epoch, degrees. */
  raanDeg: number;
  /** Argument of latitude at epoch, degrees; printed as the mean anomaly. */
  argLatDeg: number;
  /** Circular altitude, kilometres. */
  altitudeKm: number;
  /** International designator, up to eight characters. */
  internationalDesignator?: string;
  /** Element set number. */
  elementSetNumber?: number;
  /** Revolution number at epoch. */
  revolutionNumber?: number;
}

/** A written TLE. */
export interface Tle {
  /** Line one. */
  line1: string;
  /** Line two. */
  line2: string;
}

/**
 * Mean motion in revolutions per day for a circular orbit.
 * @param altitudeKm altitude above the mean radius
 * @returns revolutions per day
 */
export function meanMotionRevPerDay(altitudeKm: number): number {
  if (altitudeKm <= 0) {
    throw new Error('Altitude must be positive');
  }
  const radius = EARTH_RADIUS_KM + altitudeKm;
  const radiansPerSecond = Math.sqrt(MU_KM3_S2 / (radius * radius * radius));
  return (radiansPerSecond * 86_400) / (2 * Math.PI);
}

/**
 * The checksum of one TLE line.
 *
 * Every digit counts as itself, a minus sign counts as one, and the total is taken modulo ten. The
 * checksum is a property of the line without its final digit, which is why it is computed over the
 * first sixty-eight characters.
 * @param line the line, with or without its checksum character
 * @returns the digit
 */
export function tleChecksum(line: string): number {
  let total = 0;
  for (const character of line.slice(0, 68)) {
    if (character >= '0' && character <= '9') {
      total += Number(character);
    } else if (character === '-') {
      total += 1;
    }
  }
  return total % 10;
}

/** Pad a number to a fixed width, from the left. */
function padLeft(value: string, width: number): string {
  return value.padStart(width, ' ');
}

/** Format a decimal with an explicit sign and no leading zero, as TLE fields do. */
function signedDecimal(value: number, width: number, decimals: number): string {
  const magnitude = Math.abs(value).toFixed(decimals);
  const body = magnitude.replace(/^0\./, '.').replace(/^0/, '');
  const sign = value < 0 ? '-' : ' ';
  return padLeft(`${sign}${body}`, width);
}

/**
 * Encode an epoch as TLE does: two-digit year and day of year with eight decimals.
 * @param epochUnixSeconds the epoch
 * @returns the fourteen-character field
 */
export function formatTleEpoch(epochUnixSeconds: number): string {
  const at = new Date(epochUnixSeconds * 1_000);
  const year = at.getUTCFullYear() % 100;
  const startOfYear = Date.UTC(at.getUTCFullYear(), 0, 1) / 1_000;
  const dayOfYear = (epochUnixSeconds - startOfYear) / 86_400 + 1;
  return `${String(year).padStart(2, '0')}${dayOfYear.toFixed(8).padStart(12, '0')}`;
}

/**
 * Write a TLE for one satellite.
 * @param input the elements
 * @returns the two lines, each with its checksum
 */
export function formatTle(input: TleInput): Tle {
  const number = String(input.satelliteNumber).padStart(5, '0');
  const designator = (input.internationalDesignator ?? '00001A  ').slice(0, 8).padEnd(8, ' ');
  const meanMotion = meanMotionRevPerDay(input.altitudeKm);

  const line1Body =
    `1 ${number}U ${designator} ${formatTleEpoch(input.epochUnixSeconds)} ` +
    `${signedDecimal(0, 10, 8)} ${padLeft('00000-0', 8)} ${padLeft('00000-0', 8)} 0 ` +
    padLeft(String(input.elementSetNumber ?? 999), 4);
  const line1 = `${line1Body}${tleChecksum(line1Body)}`;

  const line2Body =
    `2 ${number} ` +
    `${padLeft(input.inclinationDeg.toFixed(4), 8)} ` +
    `${padLeft(((input.raanDeg % 360) + 360) % 360 === 0 ? '0.0000' : (((input.raanDeg % 360) + 360) % 360).toFixed(4), 8)} ` +
    `${padLeft('0000000', 7)} ` +
    `${padLeft('0.0000', 8)} ` +
    `${padLeft((((input.argLatDeg % 360) + 360) % 360).toFixed(4), 8)} ` +
    `${padLeft(meanMotion.toFixed(8), 11)}` +
    padLeft(String(input.revolutionNumber ?? 1), 5);
  const line2 = `${line2Body}${tleChecksum(line2Body)}`;

  return { line1, line2 };
}

/**
 * Split a written TLE back into the elements it carries, for a reader that wants to check it.
 * @param tle the two lines
 * @returns the elements, as printed
 */
export function readTle(tle: Tle): {
  satelliteNumber: number;
  inclinationDeg: number;
  raanDeg: number;
  meanAnomalyDeg: number;
  meanMotionRevPerDay: number;
} {
  return {
    satelliteNumber: Number(tle.line1.slice(2, 7)),
    inclinationDeg: Number(tle.line2.slice(8, 16)),
    raanDeg: Number(tle.line2.slice(17, 25)),
    meanAnomalyDeg: Number(tle.line2.slice(43, 51)),
    meanMotionRevPerDay: Number(tle.line2.slice(52, 63)),
  };
}
