/**
 * Explanations for the numbers a result shows, PRD section 9.4 and gate P9-8.
 *
 * Every figure on the results panel names its formula, the inputs it was computed from and the place in the
 * specification that defines it. The registry is the single place that mapping lives, so a crawl can check that no
 * figure is shown without one, and a reader can see where a number came from instead of trusting it.
 */

/** One explanation. */
export interface Explanation {
  /** The figure, as a reader sees it named. */
  label: string;
  /** The formula, in the notation the PRD uses where it gives one. */
  formula: string;
  /** The inputs the figure depends on, as dotted paths. */
  inputs: readonly string[];
  /** Where the definition lives. */
  reference: string;
}

/**
 * Explanations keyed by the field a result row or panel shows.
 *
 * A path that is absent from this map is a figure without an explanation, which the crawl reports rather than the
 * interface hiding it.
 */
export const EXPLANATIONS: Readonly<Record<string, Explanation>> = {
  'orbit.altitudeKm': {
    label: 'Altitude',
    formula: 'a - R, where R is the mean Earth radius',
    inputs: ['orbit.altitudeKm'],
    reference: 'PRD 4.9, PRD 4.3',
  },
  'orbit.inclinationDeg': {
    label: 'Inclination',
    formula: 'the design inclination; coverage reaches |i| plus the central half-angle',
    inputs: ['orbit.inclinationDeg', 'minElevationDeg'],
    reference: 'PRD 4.4, PRD 5.5',
  },
  'design.planes': {
    label: 'Planes',
    formula: 'street-of-coverage sizing, or the measured ladder for N in view',
    inputs: ['coverage.mode', 'coverage.nInView', 'minElevationDeg'],
    reference: 'PRD 4.4, PRD 5.5, D67',
  },
  'design.perPlane': {
    label: 'Satellites per plane',
    formula: 'street-of-coverage sizing, or the measured ladder for N in view',
    inputs: ['coverage.mode', 'coverage.nInView', 'minElevationDeg'],
    reference: 'PRD 4.4, PRD 5.5, D67',
  },
  'design.totalSatellites': {
    label: 'Satellites',
    formula: 'planes x satellites per plane',
    inputs: ['design.planes', 'design.perPlane'],
    reference: 'PRD 5.5',
  },
  'result.badge': {
    label: 'Verification badge',
    formula: 'Tier 2 measures the smallest design that meets the request; within one plane or 15 percent is Verified',
    inputs: ['coverage.mode', 'coverage.nInView'],
    reference: 'PRD 13.2, P3-4, D72',
  },
  'link.marginDb': {
    label: 'Link margin',
    formula: 'C/N0 - required C/N0, with the MODCOD margin as the requirement',
    inputs: ['comms.downlinkMHz', 'comms.availabilityPct', 'minElevationDeg'],
    reference: 'PRD 4.7, D39',
  },
  'capacity.bps': {
    label: 'Capacity',
    formula: '(bandwidth / reuse) x efficiency x beams x satellites',
    inputs: ['comms.throughput', 'comms.downlinkMHz'],
    reference: 'PRD 4.8',
  },
  'payload.powerW': {
    label: 'Payload power',
    formula: 'RF power / amplifier efficiency, summed over beams',
    inputs: ['comms.downlinkMHz', 'terminal.class'],
    reference: 'PRD 4.9',
  },
  'mass.wetKg': {
    label: 'Wet mass',
    formula: 'dry mass x exp(delta-v / (Isp g0)), plus the dry mass',
    inputs: ['orbit.altitudeKm', 'decision.weights'],
    reference: 'PRD 4.9, D42',
  },
};

/**
 * Look up an explanation.
 * @param path the figure's path
 * @returns the explanation, or undefined when the figure has none
 */
export function explain(path: string): Explanation | undefined {
  return EXPLANATIONS[path];
}

/**
 * Find the figures a set of shown paths leaves unexplained.
 *
 * The crawl uses this rather than the interface deciding which figures deserve an explanation: a figure that is shown
 * and has no entry is a gap, whether or not anyone noticed it.
 * @param shown the paths the interface displays
 * @returns the paths with no explanation
 */
export function unexplained(shown: readonly string[]): string[] {
  return shown.filter((path) => EXPLANATIONS[path] === undefined);
}
