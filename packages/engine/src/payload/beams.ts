/**
 * Beams, apertures and power, PRD sections 3.5, 3.6, 4.7 and 4.9, work packages W5.1
 * and W5.2.
 *
 * Every relation is the one the PRD states, with its two named efficiencies taken from
 * the PRD rather than chosen here: 0.35 for a solid-state amplifier and 0.60 for a
 * travelling-wave tube. What the module does not do is size a payload from a table it
 * does not have; the SMAD parametrics arrive as inputs.
 */

import { parabolicGainDbi, wavelengthM } from '../link';

/** Ground diameter of one beam, `d x theta_3dB` with theta in radians. */
export function groundBeamDiameterKm(slantRangeKm: number, beamwidthRad: number): number {
  if (slantRangeKm <= 0 || beamwidthRad <= 0) {
    throw new Error('Slant range and beamwidth must both be positive');
  }
  return slantRangeKm * beamwidthRad;
}

/**
 * Area of one beam cell.
 *
 * A hexagonal cell of circumdiameter D has area `(3 sqrt(3) / 2) (D / 2)^2`, which is
 * smaller than the circle of the same diameter; that difference is one of the reasons the
 * PRD's beam count carries a 1.2 factor.
 * @param diameterKm the cell diameter
 * @param packing `hex` for a hexagonal lattice, `circle` for circumscribed circles
 * @returns area in square kilometres
 */
export function beamAreaKm2(diameterKm: number, packing: 'hex' | 'circle' = 'hex'): number {
  if (diameterKm <= 0) {
    throw new Error('Diameter must be positive');
  }
  const radius = diameterKm / 2;
  return packing === 'hex' ? (3 * Math.sqrt(3) * radius * radius) / 2 : Math.PI * radius * radius;
}

/**
 * Beams needed to serve an area, PRD 4.9.
 * @param servedAreaKm2 the area to cover
 * @param beamAreaKm2 one cell's area
 * @returns the beam count, including the PRD's 1.2 overlap factor
 */
export function beamCount(servedAreaKm2: number, beamAreaKm2: number): number {
  if (servedAreaKm2 < 0 || beamAreaKm2 <= 0) {
    throw new Error('Served area must not be negative and a beam must have area');
  }
  return (1.2 * servedAreaKm2) / beamAreaKm2;
}

/**
 * Aperture diameter that produces a gain, the inverse of `parabolicGainDbi`.
 *
 * `D = (lambda / pi) sqrt(G / eta)`. The efficiency is required for the same reason it is
 * required in the forward direction: it belongs to the antenna the preset describes.
 * @param gainDbi the wanted gain
 * @param frequencyMHz the frequency
 * @param efficiency aperture efficiency, 0 to 1
 * @returns diameter in metres
 */
export function apertureForGainM(gainDbi: number, frequencyMHz: number, efficiency: number): number {
  if (efficiency <= 0 || efficiency > 1) {
    throw new Error('Efficiency must be inside (0, 1]');
  }
  const ratio = Math.sqrt(10 ** (gainDbi / 10) / efficiency);
  return (wavelengthM(frequencyMHz) * ratio) / Math.PI;
}

/** Radio-frequency power needed for an EIRP, `P_RF = EIRP - G_tx`. */
export function rfPowerDbW(eirpDbW: number, transmitGainDbi: number): number {
  return eirpDbW - transmitGainDbi;
}

/** Amplifier efficiencies the PRD names, PRD 4.9. */
export const SOLID_STATE_EFFICIENCY = 0.35;

/** Travelling-wave tube efficiency, PRD 4.9. */
export const TWT_EFFICIENCY = 0.6;

/**
 * DC power an amplifier draws for a given RF power.
 * @param rfPowerW radio-frequency power
 * @param efficiency amplifier efficiency, for example `SOLID_STATE_EFFICIENCY`
 * @returns DC power in watts
 */
export function dcPowerW(rfPowerW: number, efficiency: number): number {
  if (efficiency <= 0 || efficiency > 1) {
    throw new Error('Efficiency must be inside (0, 1]');
  }
  if (rfPowerW < 0) {
    throw new Error('RF power must not be negative');
  }
  return rfPowerW / efficiency;
}

/** Payload power totals for one satellite. */
export interface PayloadPower {
  /** RF power summed over beams, in watts. */
  rfPowerW: number;
  /** DC power that the amplifiers draw, in watts. */
  amplifierDcW: number;
  /** Per-beam RF power, in watts. */
  perBeamRfW: number;
}

/**
 * Sum the RF power a satellite needs.
 * @param beams number of beams
 * @param eirpPerBeamDbW EIRP each beam must produce
 * @param transmitGainDbi antenna gain per beam
 * @param efficiency amplifier efficiency
 * @returns the payload power figures
 */
export function payloadPower(beams: number, eirpPerBeamDbW: number, transmitGainDbi: number, efficiency: number): PayloadPower {
  if (beams <= 0) {
    throw new Error('A satellite with no beams has no payload power');
  }
  const perBeamRfW = 10 ** (rfPowerDbW(eirpPerBeamDbW, transmitGainDbi) / 10);
  const rfPowerW = perBeamRfW * beams;
  return { rfPowerW, amplifierDcW: dcPowerW(rfPowerW, efficiency), perBeamRfW };
}

/**
 * The gain a beam needs for a given EIRP and RF power.
 * @param eirpDbW the EIRP
 * @param rfPowerDbW the RF power available
 * @returns transmit gain in dBi
 */
export function gainForEirpDbi(eirpDbW: number, rfPowerDbW: number): number {
  return eirpDbW - rfPowerDbW;
}

/**
 * Round trip helper used by the tests: the gain of an aperture.
 * @param diameterM aperture diameter
 * @param frequencyMHz frequency
 * @param efficiency aperture efficiency
 * @returns gain in dBi
 */
export function apertureGainDbi(diameterM: number, frequencyMHz: number, efficiency: number): number {
  return parabolicGainDbi(diameterM, frequencyMHz, efficiency);
}
