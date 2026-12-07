import type { ProjectInputs, Target } from '@cp/schema';
import { centralHalfAngleDeg, footprintRadiusKm, orbitalPeriodS } from '../orbit/coverage';
import { geoLambdaDeg } from '../orbit/sizing';
import type { DEFAULT_RANKING } from '@cp/schema';

/**
 * Conflict engine, PRD sections 5.3 and 5.4.
 *
 * Each rule has a trigger, a resolution that changes one input by the smallest
 * amount that makes the design feasible, and an alternative offered to the user.
 * Physics is never relaxed: a rule either changes a preference or emits a
 * warning, and neither path invents a value the PRD does not define.
 */

/** One recorded override, PRD section 5.3. */
export interface Override {
  ruleId: string;
  /** The input that gave way. */
  input: string;
  from: string;
  to: string;
  reason: string;
  /** What the user can do instead. */
  alternative: string;
}

/** The result of resolving conflicts. */
export interface ConflictResult {
  /** Inputs after every override, in rule order. */
  inputs: ProjectInputs;
  overrides: Override[];
  warnings: string[];
}

/** Band edges in MHz, used by the channel-width rules. */
const BANDS: Array<{ name: string; lowMHz: number; highMHz: number; allocationMHz: number }> = [
  { name: 'L', lowMHz: 1_000, highMHz: 2_000, allocationMHz: 20 },
  { name: 'S', lowMHz: 2_000, highMHz: 4_000, allocationMHz: 40 },
  { name: 'C', lowMHz: 4_000, highMHz: 8_000, allocationMHz: 500 },
  { name: 'Ku', lowMHz: 10_000, highMHz: 15_000, allocationMHz: 500 },
  { name: 'Ka', lowMHz: 17_000, highMHz: 31_000, allocationMHz: 2_000 },
  { name: 'V', lowMHz: 37_000, highMHz: 52_000, allocationMHz: 2_000 },
];

/**
 * Band a downlink frequency falls in.
 * @param downlinkMHz centre frequency
 * @returns the band, or undefined outside the table
 */
function bandOf(downlinkMHz: number): { name: string; allocationMHz: number } | undefined {
  return BANDS.find((band) => downlinkMHz >= band.lowMHz && downlinkMHz < band.highMHz);
}

/** A working copy that rules may edit. */
type Draft = ProjectInputs;

/**
 * Highest latitude a geostationary slot can serve at the elevation mask.
 * @param minElevationDeg elevation mask
 * @returns the limit in degrees
 */
function geoLatitudeLimit(minElevationDeg: number): number {
  return geoLambdaDeg(minElevationDeg);
}

/**
 * Longest pass at an altitude and elevation mask, as a fraction of the period.
 * @param altitudeKm altitude
 * @param minElevationDeg elevation mask
 * @returns seconds
 */
export function longestPassS(altitudeKm: number, minElevationDeg: number): number {
  const halfAngle = centralHalfAngleDeg(altitudeKm, minElevationDeg);
  const period = orbitalPeriodS(altitudeKm);
  return (2 * halfAngle / 360) * period;
}

/**
 * Inclination that makes an orbit sun-synchronous at an altitude, from the J2
 * nodal rate required for one revolution per year.
 * @param altitudeKm altitude
 * @returns the inclination in degrees
 */
function sunSyncInclinationDeg(altitudeKm: number): number {
  // Standard approximation: cos i = -(2/3) * (a/R)^2 * (365.25)^{-1} * (T/2pi)...,
  // evaluated by searching the inclination whose nodal rate matches 360/365.25
  // degrees per day.
  const targetRate = (2 * Math.PI) / (365.25 * 86_400);
  let best = 98;
  let bestError = Number.POSITIVE_INFINITY;
  for (let inclination = 90; inclination <= 120; inclination += 0.01) {
    const rates = j2NodeRate(altitudeKm, inclination);
    const error = Math.abs(rates - targetRate);
    if (error < bestError) {
      bestError = error;
      best = inclination;
    }
  }
  return Number(best.toFixed(2));
}

/**
 * Nodal rate magnitude for an inclination, from the J2 secular rate.
 * @param altitudeKm altitude
 * @param inclinationDeg inclination
 * @returns radians per second, positive magnitude
 */
function j2NodeRate(altitudeKm: number, inclinationDeg: number): number {
  const n = (2 * Math.PI) / orbitalPeriodS(altitudeKm);
  const a = 6371.0088 + altitudeKm;
  const factor = 1.5 * 1.08263e-3 * (6371.0088 / a) ** 2;
  return Math.abs(-factor * n * Math.cos((inclinationDeg * Math.PI) / 180));
}


/** Category an input belongs to, PRD section 5.3. */
const CATEGORY_OF: Record<string, (typeof DEFAULT_RANKING)[number]> = {
  minElevationDeg: 'mustTargets',
  'targets.position': 'mustTargets',
  'coverage.mode': 'coverageType',
  'coverage.nInView': 'coverageType',
  'coverage.maxGapMin': 'coverageType',
  'coverage.minContactMin': 'coverageType',
  'comms.throughput': 'throughput',
  'comms.users': 'throughput',
  'terminal.class': 'terminalClass',
  'orbit.class': 'orbitClass',
  'orbit.altitudeKm': 'orbitClass',
  'orbit.inclinationDeg': 'orbitClass',
  'comms.downlinkMHz': 'frequency',
  'comms.channelMHz': 'frequency',
  'comms.availabilityPct': 'frequency',
  'comms.linkType': 'frequency',
  'targets.demand': 'shouldTargets',
};

/**
 * Rank the user has given a category, lower meaning it gives way first.
 * @param inputs project inputs
 * @param category the category
 * @returns position in the ranking
 */
function rankOf(inputs: ProjectInputs, category: (typeof DEFAULT_RANKING)[number]): number {
  const index = inputs.decision.ranking.indexOf(category);
  return index < 0 ? 99 : index;
}

/**
 * Which of two inputs gives way: the one whose category the user ranked lower.
 * @param inputs project inputs
 * @param a first input path
 * @param b second input path
 * @returns the input that yields
 */
export function givesWay(inputs: ProjectInputs, a: string, b: string): string {
  const categoryA = CATEGORY_OF[a];
  const categoryB = CATEGORY_OF[b];
  if (categoryA === undefined || categoryB === undefined) {
    return a;
  }
  return rankOf(inputs, categoryA) >= rankOf(inputs, categoryB) ? a : b;
}

/** One rule. */
interface Rule {
  id: string;
  /** Applies changes and returns the overrides and warnings it produced. */
  apply: (draft: Draft, overrides: Override[], warnings: string[]) => void;
}

/** Push an override and write the new value. */
function override(overrides: Override[], entry: Override): void {
  overrides.push(entry);
}

const RULES: Rule[] = [
  {
    id: 'C01',
    apply: (draft, overrides) => {
      if (draft.orbit.class !== 'GEO') {
        return;
      }
      const limit = geoLatitudeLimit(draft.minElevationDeg ?? 10);
      const unreachable = draft.targets.filter((target) => latitudeOf(target) > limit);
      if (unreachable.length === 0) {
        return;
      }
      override(overrides, {
        ruleId: 'C01',
        input: 'orbit.class',
        from: 'GEO',
        to: 'auto',
        reason: `${unreachable.length} target(s) lie beyond the GEO visibility limit of ${limit.toFixed(1)}° at the mask`,
        alternative: 'Lower the elevation mask, or mark those targets as Should',
      });
      draft.orbit = { ...draft.orbit, class: 'auto' };
    },
  },
  {
    id: 'C02',
    apply: (draft, _overrides, warnings) => {
      if (draft.orbit.class === 'GEO' && draft.coverage.mode === 'windows') {
        warnings.push('A geostationary design is always continuous; windows mode has no effect on it.');
      }
    },
  },
  {
    id: 'C03',
    apply: (draft, overrides) => {
      const comms = draft.comms;
      if (comms?.throughput === undefined) {
        return;
      }
      const snrDb = 10;
      const spectralEfficiency = Math.log2(1 + 10 ** (snrDb / 10));
      const channelMHz = comms.channelMHz ?? 20;
      const capacityBps = channelMHz * 1e6 * spectralEfficiency * 0.5;
      if (comms.throughput.bps <= capacityBps) {
        return;
      }
      const neededMHz = Number(((comms.throughput.bps / (spectralEfficiency * 0.5)) / 1e6).toFixed(3));
      override(overrides, {
        ruleId: 'C03',
        input: 'comms.channelMHz',
        from: String(channelMHz),
        to: String(neededMHz),
        reason: 'Throughput exceeds the Shannon limit for this channel at the achievable SNR',
        alternative: 'Lower the throughput, or use several channels',
      });
      draft.comms = { ...comms, channelMHz: neededMHz };
    },
  },
  {
    id: 'C04',
    apply: (draft, overrides, warnings) => {
      const comms = draft.comms;
      if (comms?.channelMHz === undefined) {
        return;
      }
      const band = bandOf(comms.downlinkMHz);
      if (band === undefined || comms.channelMHz <= band.allocationMHz) {
        return;
      }
      override(overrides, {
        ruleId: 'C04',
        input: 'comms.channelMHz',
        from: String(comms.channelMHz),
        to: String(band.allocationMHz),
        reason: `Channel width exceeds the ${band.name} band allocation of ${band.allocationMHz} MHz`,
        alternative: 'Change band, or accept the allocation',
      });
      warnings.push(`Channel clamped to the ${band.name} band allocation.`);
      draft.comms = { ...comms, channelMHz: band.allocationMHz };
    },
  },
  {
    id: 'C05',
    apply: (draft, overrides) => {
      const comms = draft.comms;
      if (comms?.linkType !== 'd2d' || draft.orbit.class === 'LEO' || draft.orbit.class === 'auto') {
        return;
      }
      if (draft.terminal?.class !== 'handheld') {
        return;
      }
      // PRD 5.3: the ranking decides which preference gives way. Changing the orbit
      // class is one option, raising the terminal class is the other.
      if (givesWay(draft, 'orbit.class', 'terminal.class') === 'orbit.class') {
        override(overrides, {
          ruleId: 'C05',
          input: 'orbit.class',
          from: draft.orbit.class ?? 'auto',
          to: 'LEO',
          reason: 'A handheld direct-to-device link does not close from this orbit class',
          alternative: 'A larger terminal, or a larger satellite antenna shown as payload growth',
        });
        // Moving the class alone would be undone by C10, which keeps the altitude and
        // the class consistent, so the altitude comes into the LEO band as well. The
        // band edge is the smallest change that makes the pair feasible.
        const altitudeKm = draft.orbit.altitudeKm;
        if (altitudeKm !== undefined && (altitudeKm < 300 || altitudeKm > 2_000)) {
          override(overrides, {
            ruleId: 'C05',
            input: 'orbit.altitudeKm',
            from: String(altitudeKm),
            to: '2000',
            reason: 'The altitude must sit inside the LEO band once the class changes',
            alternative: 'Keep the altitude and choose a larger terminal instead',
          });
          draft.orbit = { ...draft.orbit, class: 'LEO', altitudeKm: 2_000 };
          return;
        }
        draft.orbit = { ...draft.orbit, class: 'LEO' };
        return;
      }
      override(overrides, {
        ruleId: 'C05',
        input: 'terminal.class',
        from: 'handheld',
        to: 'portableFlatPanel',
        reason: 'A handheld direct-to-device link does not close from this orbit class, and the terminal class is ranked lower',
        alternative: 'Change the orbit class to LEO',
      });
      draft.terminal = { ...draft.terminal, class: 'portableFlatPanel' };
    },
  },
  {
    id: 'C06',
    apply: (draft, overrides, warnings) => {
      const comms = draft.comms;
      if (comms?.linkType !== 'bentPipe') {
        return;
      }
      const hasGateway =
        (draft.ground?.fixed?.length ?? 0) > 0 || (draft.ground?.candidates?.length ?? 0) > 0;
      if (hasGateway) {
        return;
      }
      override(overrides, {
        ruleId: 'C06',
        input: 'comms.linkType',
        from: 'bentPipe',
        to: 'storeForward',
        reason: 'No gateway site is given, so no target can be served by bent-pipe',
        alternative: 'Place a gateway, an island site or a ship; inter-satellite links are out of scope',
      });
      warnings.push('Bent-pipe needs a gateway inside a footprint; store-and-forward is assumed instead.');
      draft.comms = { ...comms, linkType: 'storeForward' };
    },
  },
  {
    id: 'C07',
    apply: (draft, overrides, warnings) => {
      const comms = draft.comms;
      if (comms === undefined) {
        return;
      }
      const band = bandOf(comms.downlinkMHz);
      if (band === undefined || (band.name !== 'Ka' && band.name !== 'V')) {
        return;
      }
      const mask = draft.minElevationDeg ?? 10;
      const availability = comms.availabilityPct ?? 99.5;
      // At exactly 99.9% there is nothing to raise, and an override that writes the
      // value back would claim a change that never happened.
      if (mask > 15 || availability <= 99.9) {
        return;
      }
      // The user's ranking decides which of the two gives way, PRD 5.3. Raising the
      // mask needs the rain-margin model from Phase 4 to size it, so this branch
      // warns rather than inventing a number: a no-op override would claim a change
      // that never happened.
      if (givesWay(draft, 'minElevationDeg', 'comms.availabilityPct') === 'minElevationDeg') {
        warnings.push(
          'The elevation mask is ranked lower, so it should rise for the rain margin; that change is sized once the rain model exists in Phase 4.',
        );
        return;
      }
      override(overrides, {
        ruleId: 'C07',
        input: 'comms.availabilityPct',
        from: String(availability),
        to: '99.9',
        reason: 'Rain margin above 15 dB is needed at this mask and availability, and availability is ranked lower',
        alternative: 'Change band, or raise the elevation mask',
      });
      draft.comms = { ...comms, availabilityPct: 99.9 };
    },
  },
  {
    id: 'C08',
    apply: (draft, overrides, warnings) => {
      if (draft.coverage.mode !== 'windows') {
        return;
      }
      const altitude = draft.orbit.altitudeKm;
      if (altitude === undefined) {
        return;
      }
      const mask = draft.minElevationDeg ?? 10;
      const longest = longestPassS(altitude, mask) / 60;
      if (draft.coverage.minContactMin <= longest) {
        return;
      }
      // Solve for the altitude whose longest pass meets the request, by bisection.
      // A proportional raise was tried first and does not reach the requested
      // contact, because the pass duration is not linear in altitude.
      let low = altitude;
      let high = 35_786;
      if (longestPassS(high, mask) / 60 < draft.coverage.minContactMin) {
        warnings.push(
          'The requested contact time exceeds the longest possible pass even at geostationary altitude; shorten it.',
        );
        return;
      }
      for (let step = 0; step < 60; step += 1) {
        const middle = (low + high) / 2;
        if (longestPassS(middle, mask) / 60 >= draft.coverage.minContactMin) {
          high = middle;
        } else {
          low = middle;
        }
      }
      // PRD 5.3: raising the altitude and shortening the contact are both
      // preferences, so the ranking decides which one gives way.
      if (givesWay(draft, 'orbit.altitudeKm', 'coverage.minContactMin') !== 'orbit.altitudeKm') {
        warnings.push(
          `Minimum contact of ${draft.coverage.minContactMin} min exceeds the longest pass of ${longest.toFixed(1)} min at this altitude, and the altitude is ranked higher, so shorten the contact.`,
        );
        return;
      }
      const raised = Math.ceil(high);
      override(overrides, {
        ruleId: 'C08',
        input: 'orbit.altitudeKm',
        from: String(altitude),
        to: String(raised),
        reason: `Minimum contact of ${draft.coverage.minContactMin} min exceeds the longest pass of ${longest.toFixed(1)} min at this altitude`,
        alternative: 'Shorten the contact time',
      });
      draft.orbit = { ...draft.orbit, altitudeKm: raised };
    },
  },
  {
    id: 'C09',
    apply: (draft, overrides) => {
      const altitude = draft.orbit.altitudeKm;
      if (draft.orbit.sunSync !== true || altitude === undefined || draft.orbit.inclinationDeg === undefined) {
        return;
      }
      const required = sunSyncInclinationDeg(altitude);
      if (Math.abs(draft.orbit.inclinationDeg - required) < 0.5) {
        return;
      }
      override(overrides, {
        ruleId: 'C09',
        input: 'orbit.inclinationDeg',
        from: String(draft.orbit.inclinationDeg),
        to: String(required),
        reason: 'The sun-synchronous toggle fixes the inclination at this altitude',
        alternative: 'Turn the toggle off to keep the typed inclination',
      });
      draft.orbit = { ...draft.orbit, inclinationDeg: required };
    },
  },
  {
    id: 'C10',
    apply: (draft, overrides) => {
      const altitude = draft.orbit.altitudeKm;
      const orbitClass = draft.orbit.class;
      if (altitude === undefined || orbitClass === 'auto') {
        return;
      }
      const inferredClass: 'LEO' | 'MEO' | 'GEO' = altitude <= 2000 ? 'LEO' : altitude < 35_000 ? 'MEO' : 'GEO';
      if (orbitClass === inferredClass) {
        return;
      }
      const inferred = inferredClass;
      override(overrides, {
        ruleId: 'C10',
        input: 'orbit.class',
        from: orbitClass,
        to: inferred,
        reason: `An altitude of ${altitude} km is outside the ${orbitClass} range`,
        alternative: 'Change the altitude to fit the chosen class',
      });
      draft.orbit = { ...draft.orbit, class: inferred };
    },
  },
  {
    id: 'C11',
    apply: (draft, overrides, warnings) => {
      const comms = draft.comms;
      if (comms?.throughput?.basis !== 'point') {
        return;
      }
      const withDemand = draft.targets.filter((target) => target.demand !== undefined);
      if (withDemand.length === draft.targets.length && draft.targets.length > 0) {
        return;
      }
      const each = Math.round(comms.throughput.bps / Math.max(1, draft.targets.length));
      // PRD 5.3: filling the missing demand and changing the throughput basis are
      // both preferences. The basis cannot be rewritten without a total the inputs do
      // not carry, so when it is ranked lower the rule warns instead of inventing one.
      if (givesWay(draft, 'targets.demand', 'comms.throughput') !== 'targets.demand') {
        warnings.push(
          'Throughput is measured per point but per-point demand is missing, and the throughput is ranked higher, so change the basis to a total instead.',
        );
        return;
      }
      override(overrides, {
        ruleId: 'C11',
        input: 'targets.demand',
        from: 'per point',
        to: String(each),
        reason: 'Throughput is measured per point but per-point demand is missing',
        alternative: 'Type a demand for each target',
      });
      draft.targets = draft.targets.map((target) => ({
        ...target,
        demand: target.demand ?? { value: each, unit: 'bps' as const },
      }));
    },
  },
  {
    id: 'C12',
    apply: (draft, _overrides, warnings) => {
      const altitude = draft.orbit.altitudeKm;
      if (altitude !== undefined && altitude >= 1000 && altitude <= 6000) {
        warnings.push('This altitude sits in the inner radiation belt; expect a shorter design life.');
      }
    },
  },
  {
    id: 'C13',
    apply: (draft, _overrides, warnings) => {
      const perPlane = draft.locks?.perPlane;
      const planes = draft.locks?.planes;
      if (perPlane !== undefined && planes !== undefined && perPlane * planes > 10_000) {
        warnings.push('The design exceeds 10,000 satellites; capacity drivers are shown instead.');
      }
    },
  },
];

/**
 * Latitude of a target, using its anchor point.
 * @param target the target
 * @returns absolute latitude in degrees
 */
function latitudeOf(target: Target): number {
  if (target.kind === 'point' || target.kind === 'circle') {
    return Math.abs(target.position[1]);
  }
  if (target.kind === 'polygon') {
    const ring = target.polygon[0] ?? [];
    return Math.max(0, ...ring.map((point) => Math.abs(point[1])));
  }
  if (target.kind === 'corridor') {
    return Math.max(0, ...target.path.map((point) => Math.abs(point[1])));
  }
  return 0;
}

/**
 * Resolve every conflict, in rule order.
 * @param inputs the project inputs
 * @returns the resolved inputs, the overrides and the warnings
 */
export function resolveConflicts(inputs: ProjectInputs): ConflictResult {
  const draft: Draft = {
    ...inputs,
    targets: inputs.targets.map((target) => ({ ...target })),
    orbit: { ...inputs.orbit },
    coverage: { ...inputs.coverage },
  };
  const overrides: Override[] = [];
  const warnings: string[] = [];
  for (const rule of RULES) {
    rule.apply(draft, overrides, warnings);
  }
  return { inputs: draft, overrides, warnings };
}

/**
 * The rule ids this engine implements, in order.
 * @returns the ids
 */
export function ruleIds(): string[] {
  return RULES.map((rule) => rule.id);
}

/**
 * Footprint radius of a satellite, exposed for the rules that need it.
 * @param altitudeKm altitude
 * @param minElevationDeg elevation mask
 * @returns radius in kilometres
 */
export function footprintRadiusFor(altitudeKm: number, minElevationDeg: number): number {
  return footprintRadiusKm(centralHalfAngleDeg(altitudeKm, minElevationDeg));
}

/**
 * The ranking category an input belongs to, PRD 5.3.
 *
 * The override log names the input it changed; the "Prefer my input" action needs the
 * category that input is ranked in, so this exposes the mapping instead of leaving the
 * UI to invent one.
 * @param input the dotted input name, for example `orbit.class`
 * @returns the category, or undefined when the input is not ranked
 */
export function categoryOfInput(input: string): (typeof DEFAULT_RANKING)[number] | undefined {
  return CATEGORY_OF[input];
}
