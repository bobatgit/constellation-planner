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
  /** What the figure means, in words a reader who is not an orbital engineer can use. */
  meaning: string;
  /** What to do when the figure is not what the reader wanted. */
  ifWrong: string;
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
    label: 'Orbit altitude',
    formula: 'a - R, where R is the mean Earth radius',
    inputs: ['orbit.altitudeKm'],
    meaning: 'How high the satellites fly. Higher sees further, needs more power, and adds delay.',
    ifWrong: 'Gaps at the edge of a target usually mean the altitude is too low for the elevation angle you asked for.',
    reference: 'PRD 4.9, PRD 4.3',
  },
  'orbit.inclinationDeg': {
    label: 'Orbit inclination',
    formula: 'the design inclination; coverage reaches |i| plus the central half-angle',
    inputs: ['orbit.inclinationDeg', 'minElevationDeg'],
    meaning: 'The tilt of the orbit: how far north and south the satellites travel. A target at latitude L needs an inclination near L, less what one satellite sees.',
    ifWrong: 'If a target never gets a pass, this is the figure to raise. The advice card names the inclination that target needs.',
    reference: 'PRD 4.4, PRD 5.5',
  },
  'design.planes': {
    label: 'Planes',
    formula: 'street-of-coverage sizing, or the measured ladder for N in view',
    inputs: ['coverage.mode', 'coverage.nInView', 'minElevationDeg'],
    meaning: 'How many rings of satellites are spread around the equator.',
    ifWrong: 'Fewer rings with more satellites each concentrates coverage in one band; more rings spread it across longitudes.',
    reference: 'PRD 4.4, PRD 5.5, D67',
  },
  'design.perPlane': {
    label: 'Satellites per plane',
    formula: 'street-of-coverage sizing, or the measured ladder for N in view',
    inputs: ['coverage.mode', 'coverage.nInView', 'minElevationDeg'],
    meaning: 'How many satellites share a single ring.',
    ifWrong: 'Too few leaves a gap between neighbours near the equator, which the gap warning reports.',
    reference: 'PRD 4.4, PRD 5.5, D67',
  },
  'design.totalSatellites': {
    label: 'Satellites',
    formula: 'planes x satellites per plane',
    inputs: ['design.planes', 'design.perPlane'],
    meaning: 'Rings times satellites per ring: the fleet this design needs.',
    ifWrong: 'If the fleet is larger than you expected, the warnings name the constraint that forces it.',
    reference: 'PRD 5.5',
  },
  'result.badge': {
    label: 'Verification badge',
    formula: 'Tier 2 measures the smallest design that meets the request; within one plane or 15 percent is Verified',
    inputs: ['coverage.mode', 'coverage.nInView'],
    meaning: 'Estimated is sizing alone. Verified means a coverage measurement agreed. Differs means it disagreed.',
    ifWrong: 'Differs is not a failure to hide: it names the design the measurement says you need.',
    reference: 'PRD 13.2, P3-4, D72',
  },
  'link.marginDb': {
    label: 'Link margin',
    formula: 'C/N0 - required C/N0, with the MODCOD margin as the requirement',
    inputs: ['comms.downlinkMHz', 'comms.availabilityPct', 'minElevationDeg'],
    meaning: 'How much signal is left after every loss. Positive closes the link; negative does not.',
    ifWrong: 'A negative margin means the link does not close: raise the antenna gain, lower the data rate, or move to a lower band.',
    reference: 'PRD 4.7, D39',
  },
  'capacity.bps': {
    label: 'Capacity',
    formula: '(bandwidth / reuse) x efficiency x beams x satellites',
    inputs: ['comms.throughput', 'comms.downlinkMHz'],
    meaning: 'Traffic the design carries once beams, channels and users share it.',
    ifWrong: 'Below your demand, add satellites, widen the channel, or raise the power per beam.',
    reference: 'PRD 4.8',
  },
  'payload.powerW': {
    label: 'Payload power',
    formula: 'RF power / amplifier efficiency, summed over beams',
    inputs: ['comms.downlinkMHz', 'terminal.class'],
    meaning: 'Electrical power the payload draws while transmitting.',
    ifWrong: 'If the bus cannot supply it, cut the number of beams or the power per beam.',
    reference: 'PRD 4.9',
  },
  'mass.wetKg': {
    label: 'Wet mass',
    formula: 'dry mass x exp(delta-v / (Isp g0)), plus the dry mass',
    inputs: ['orbit.altitudeKm', 'decision.weights'],
    meaning: 'Mass at launch, including propellant for the design life.',
    ifWrong: 'Over the launcher limit, shorten the design life or move to a lighter bus.',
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
