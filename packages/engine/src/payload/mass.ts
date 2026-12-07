/**
 * Mass chain and propellant, PRD sections 3.6 and 4.9, work package W5.4, decision D42.
 *
 * The chain runs in the order the decision fixes: payload first, then bus, then propellant.
 * The SMAD parametrics that turn a beam count into a payload mass are an input — the table
 * is not in this repository — and the rocket equation is closed form, with the standard
 * gravity constant named rather than buried.
 */

/** Standard gravity, m/s². */
export const STANDARD_GRAVITY = 9.80665;

/** The band the PRD puts on every mass and power figure, PRD 3.6. */
export const MASS_BAND_FRACTION = 0.3;

/**
 * Propellant mass for a delta-v, by the rocket equation.
 *
 * `m_p = m_d (exp(dv / (Isp g0)) - 1)`, where `m_d` is the mass that must be accelerated
 * without its propellant.
 * @param dryMassKg mass before the burn
 * @param deltaVmS delta-v in metres per second
 * @param specificImpulseS specific impulse in seconds
 * @returns propellant mass in kilograms
 */
export function propellantMassKg(dryMassKg: number, deltaVmS: number, specificImpulseS: number): number {
  if (dryMassKg <= 0) {
    throw new Error('Dry mass must be positive');
  }
  if (specificImpulseS <= 0) {
    throw new Error('Specific impulse must be positive');
  }
  if (deltaVmS < 0) {
    throw new Error('Delta-v must not be negative');
  }
  const exhaustVelocity = specificImpulseS * STANDARD_GRAVITY;
  return dryMassKg * (Math.exp(deltaVmS / exhaustVelocity) - 1);
}

/**
 * Bus mass from a payload mass and a payload fraction.
 *
 * The fraction is `payload / (payload + bus)`, which is how satellite classes are usually
 * tabulated, so the bus follows as `payload (1 - f) / f`.
 * @param payloadMassKg payload mass
 * @param payloadFraction payload fraction of the dry satellite, 0 to 1
 * @returns bus mass in kilograms
 */
export function busMassKg(payloadMassKg: number, payloadFraction: number): number {
  if (payloadMassKg <= 0) {
    throw new Error('Payload mass must be positive');
  }
  if (payloadFraction <= 0 || payloadFraction >= 1) {
    throw new Error('Payload fraction must be inside (0, 1)');
  }
  return (payloadMassKg * (1 - payloadFraction)) / payloadFraction;
}

/** What the chain needs. */
export interface MassChainInput {
  /** Payload mass from the beam and power sizing, kilograms. */
  payloadMassKg: number;
  /** Payload fraction of the dry satellite, from the class row. */
  payloadFraction: number;
  /** Delta-v the satellite must provide, metres per second. */
  deltaVmS: number;
  /** Specific impulse of its propulsion, seconds. */
  specificImpulseS: number;
}

/** The chain's result. */
export interface MassChain {
  /** Payload mass, kilograms. */
  payloadKg: number;
  /** Bus mass, kilograms. */
  busKg: number;
  /** Payload plus bus, kilograms. */
  dryKg: number;
  /** Propellant, kilograms. */
  propellantKg: number;
  /** Dry mass plus propellant, kilograms. */
  wetKg: number;
}

/**
 * Run the chain in D42's order.
 * @param input the payload mass and the two propulsion terms
 * @returns every step, so a reader can check the additions
 */
export function massChain(input: MassChainInput): MassChain {
  const payloadKg = input.payloadMassKg;
  const busKg = busMassKg(payloadKg, input.payloadFraction);
  const dryKg = payloadKg + busKg;
  const propellantKg = propellantMassKg(dryKg, input.deltaVmS, input.specificImpulseS);
  return { payloadKg, busKg, dryKg, propellantKg, wetKg: dryKg + propellantKg };
}

/**
 * The uncertainty band the PRD puts on a mass figure.
 * @param massKg the figure
 * @returns low and high bounds, ±30 percent
 */
export function massBand(massKg: number): { lowKg: number; highKg: number } {
  if (massKg < 0) {
    throw new Error('Mass must not be negative');
  }
  return { lowKg: massKg * (1 - MASS_BAND_FRACTION), highKg: massKg * (1 + MASS_BAND_FRACTION) };
}
