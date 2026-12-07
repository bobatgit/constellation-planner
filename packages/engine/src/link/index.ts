/**
 * Link budget physics, PRD sections 3.3 and 4.7, work package W4.3.
 *
 * Only closed-form relations live here: free-space loss from Friis, antenna gain and
 * beamwidth from the aperture, and the C/N0 cascade. Atmospheric attenuation, MODCOD
 * choice and capacity arrive as their own modules, and every table-backed number is an
 * input rather than a constant in this file.
 */

import { C_KM_S } from '../orbit/constants';

/**
 * Free-space path loss.
 *
 * `FSPL = 20 log10(4 pi d f / c)`, with distance in kilometres and frequency in
 * megahertz. The familiar 32.45 dB anchor is this formula at 1 km and 1 MHz.
 * @param frequencyMHz frequency
 * @param distanceKm path length
 * @returns loss in decibels
 */
export function freeSpaceLossDb(frequencyMHz: number, distanceKm: number): number {
  if (frequencyMHz <= 0 || distanceKm <= 0) {
    throw new Error('Frequency and distance must both be positive');
  }
  const metres = distanceKm * 1_000;
  const hertz = frequencyMHz * 1_000_000;
  return 20 * Math.log10((4 * Math.PI * metres * hertz) / (C_KM_S * 1_000));
}

/**
 * Wavelength.
 * @param frequencyMHz frequency
 * @returns metres
 */
export function wavelengthM(frequencyMHz: number): number {
  if (frequencyMHz <= 0) {
    throw new Error('Frequency must be positive');
  }
  return (C_KM_S * 1_000) / (frequencyMHz * 1_000_000);
}

/**
 * Gain of a parabolic aperture.
 *
 * `G = eta (pi D / lambda)^2`. The efficiency is required rather than defaulted: it comes
 * from the antenna reference pattern a preset cites, and a default here would be an
 * invented number dressed as a constant.
 * @param diameterM aperture diameter
 * @param frequencyMHz frequency
 * @param efficiency aperture efficiency, 0 to 1
 * @returns gain in dBi
 */
export function parabolicGainDbi(diameterM: number, frequencyMHz: number, efficiency: number): number {
  if (diameterM <= 0 || efficiency <= 0 || efficiency > 1) {
    throw new Error('Diameter must be positive and efficiency inside (0, 1]');
  }
  const ratio = (Math.PI * diameterM) / wavelengthM(frequencyMHz);
  return 10 * Math.log10(efficiency * ratio * ratio);
}

/**
 * Half-power beamwidth of a circular aperture.
 *
 * The standard `70 lambda / D` approximation in degrees, which is the form ITU-R antenna
 * reference patterns quote for a circular aperture near 0.5 degree accuracy.
 * @param diameterM aperture diameter
 * @param frequencyMHz frequency
 * @returns beamwidth in degrees
 */
export function beamwidthDeg(diameterM: number, frequencyMHz: number): number {
  if (diameterM <= 0) {
    throw new Error('Diameter must be positive');
  }
  return (70 * wavelengthM(frequencyMHz)) / diameterM;
}

/** One contribution to the carrier-to-noise ratio, in decibels. */
export interface CnoTermDb {
  /** Description, for the line item table. */
  label: string;
  /** Its value in dBHz. */
  dbHz: number;
}

/**
 * Combine contributions by summing powers, then convert back.
 *
 * Cascading C/N0 contributions is power addition: two equal terms of 20 dBHz give
 * 17 dBHz, not 10. A term at -Infinity is ignored, which is how an absent contribution is
 * passed rather than invented as a number.
 * @param terms the contributions
 * @returns the combined C/N0 in dBHz, or -Infinity when every term is absent
 */
export function combineCnoDbHz(terms: readonly CnoTermDb[]): number {
  const present = terms.filter((term) => Number.isFinite(term.dbHz));
  if (present.length === 0) {
    return Number.NEGATIVE_INFINITY;
  }
  const total = present.reduce((sum, term) => sum + 10 ** (term.dbHz / 10), 0);
  return 10 * Math.log10(total);
}
