/**
 * Capacity model, PRD sections 3.4 and 4.8, work package W4.5.
 *
 * Every relation here is one of the PRD's five rows, and each solve-for is the inverse of
 * the same relation rather than a second derivation. That is what makes the round trips
 * exact: a value computed forward and solved back differs only by floating-point error,
 * not by a second approximation.
 */

/** One capacity model, with the terms the PRD names. */
export interface CapacityModel {
  /** Terminals in the coverage area. */
  users: number;
  /** Activity factor, 0 to 1. */
  activity: number;
  /** Offered rate per active terminal, bits per second. */
  perUserBps: number;
  /** Total bandwidth in the band, megahertz. */
  bandwidthMHz: number;
  /** Frequency reuse factor K. */
  reuseFactor: number;
  /** Beams per satellite. */
  beams: number;
  /** Spectral efficiency from the link budget, bits per second per hertz. */
  efficiencyBpsPerHz: number;
  /** Power-limited capacity per satellite, when one exists. */
  powerLimitedBps?: number;
  /** Mean satellites over the region; ignored for GEO. */
  meanSatellites: number;
  /** True for a geostationary design. */
  geo: boolean;
}

/** Active users, `U = users x activity`. */
export function activeUsers(model: CapacityModel): number {
  return model.users * model.activity;
}

/** Peak demand, `D = U_active x per-user rate`. */
export function peakDemandBps(model: CapacityModel): number {
  return activeUsers(model) * model.perUserBps;
}

/** Capacity per beam, `C_beam = (B_total / K) x efficiency`. */
export function capacityPerBeamBps(model: CapacityModel): number {
  if (model.reuseFactor <= 0) {
    throw new Error('Reuse factor must be positive');
  }
  if (model.efficiencyBpsPerHz <= 0) {
    throw new Error('Spectral efficiency must be positive');
  }
  return (model.bandwidthMHz * 1_000_000 * model.efficiencyBpsPerHz) / model.reuseFactor;
}

/** Capacity per satellite, `C_sat = min(beams x C_beam, power-limited)`. */
export function capacityPerSatelliteBps(model: CapacityModel): number {
  const beamLimited = model.beams * capacityPerBeamBps(model);
  return model.powerLimitedBps === undefined ? beamLimited : Math.min(beamLimited, model.powerLimitedBps);
}

/** Capacity over the region: scaled by satellites unless the design is GEO. */
export function capacityOverRegionBps(model: CapacityModel): number {
  const perSatellite = capacityPerSatelliteBps(model);
  return model.geo ? perSatellite : perSatellite * model.meanSatellites;
}

/**
 * Users a design can serve at the offered rate.
 *
 * The inverse of peak demand, which is the same relation read backwards.
 * @param model the capacity model
 * @returns supported users
 */
export function usersSupported(model: CapacityModel): number {
  if (model.activity <= 0 || model.perUserBps <= 0) {
    throw new Error('Activity and per-user rate must be positive');
  }
  return capacityOverRegionBps(model) / (model.activity * model.perUserBps);
}

/**
 * Per-user rate a design can offer its users.
 * @param model the capacity model
 * @returns bits per second per active user
 */
export function perUserRateSupportedBps(model: CapacityModel): number {
  const active = activeUsers(model);
  if (active <= 0) {
    throw new Error('Active users must be positive');
  }
  return capacityOverRegionBps(model) / active;
}

/**
 * Total bandwidth needed to reach a capacity, `B_total = C K / (beams x efficiency x S)`.
 * @param model the capacity model, whose bandwidth is ignored
 * @param requiredBps the capacity the region must reach
 * @returns bandwidth in megahertz
 */
export function bandwidthRequiredMHz(model: CapacityModel, requiredBps: number): number {
  const perHertz = capacityPerBeamBps({ ...model, bandwidthMHz: 1 }) * model.beams;
  if (perHertz <= 0) {
    throw new Error('The design has no capacity per hertz');
  }
  const scale = model.geo ? 1 : model.meanSatellites;
  if (scale <= 0) {
    throw new Error('Mean satellites must be positive');
  }
  // perHertz is bits per second per megahertz of channel, so the quotient is megahertz.
  return requiredBps / (perHertz * scale);
}

/**
 * Satellites needed over the region to reach a capacity.
 * @param model the capacity model, whose mean satellite count is ignored
 * @param requiredBps the capacity the region must reach
 * @returns satellites, or 1 for a GEO design which cannot be scaled this way
 */
export function satellitesRequired(model: CapacityModel, requiredBps: number): number {
  if (model.geo) {
    return 1;
  }
  const perSatellite = capacityPerSatelliteBps(model);
  if (perSatellite <= 0) {
    throw new Error('The design has no capacity per satellite');
  }
  return requiredBps / perSatellite;
}

/** Result of an iterative fixed point. */
export interface FixedPoint {
  /** The settled value, or the last iterate when it did not converge. */
  value: number;
  /** True when the change between iterations fell inside the tolerance. */
  converged: boolean;
  /** Iterations used. */
  iterations: number;
}

/**
 * Iterate to a fixed point with under-relaxation, PRD 4.8 and D38.
 *
 * Spectral efficiency depends on the link budget, which depends on bandwidth, so the
 * model is iterated. Non-convergence is reported rather than hidden: the last iterate is
 * never presented as the answer.
 * @param step one iteration, mapping a value to the next
 * @param start the first value
 * @param options iteration limit, relaxation and relative tolerance
 * @returns the fixed point and whether it settled
 */
export function fixedPoint(
  step: (value: number) => number,
  start: number,
  options: { maxIterations?: number; relaxation?: number; tolerance?: number } = {},
): FixedPoint {
  const maxIterations = options.maxIterations ?? 5;
  const relaxation = options.relaxation ?? 0.5;
  const tolerance = options.tolerance ?? 1e-9;
  let value = start;
  for (let iteration = 1; iteration <= maxIterations; iteration += 1) {
    const next = step(value);
    const relaxed = value + relaxation * (next - value);
    const change = Math.abs(relaxed - value);
    const relative = change / Math.max(1e-12, Math.abs(relaxed));
    value = relaxed;
    if (relative <= tolerance) {
      return { value, converged: true, iterations: iteration };
    }
  }
  return { value, converged: false, iterations: maxIterations };
}

/**
 * Shannon limit for a bandwidth and a signal-to-noise ratio.
 *
 * Used by P4-6 to flag an input above what the channel can carry: nothing above this can
 * be made feasible by choosing a different modulation.
 * @param bandwidthMHz channel width
 * @param snrDb signal-to-noise ratio in decibels
 * @returns the maximum bits per second
 */
export function shannonLimitBps(bandwidthMHz: number, snrDb: number): number {
  const snr = 10 ** (snrDb / 10);
  return bandwidthMHz * 1_000_000 * Math.log2(1 + snr);
}
