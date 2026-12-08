import type { ProjectInputs } from '@cp/schema';
import { centralHalfAngleDeg } from '../orbit/coverage';
import { targetLatitudeExtent } from './candidates';

/**
 * Advisor, PRD sections 6.1 and 6.2.
 *
 * Each rule has a trigger, a suggestion and, where one exists, an action. Cards
 * are ranked by their estimated effect and capped at five, so the biggest lever
 * is always first. The effect is a number only in that it orders the cards; it is
 * not shown as a promise.
 */

/** Kind of card, PRD 6.1. */
export type CardKind = 'info' | 'suggestion' | 'warning' | 'override';

/** One card. */
export interface AdviceCard {
  ruleId: string;
  kind: CardKind;
  title: string;
  detail: string;
  /** The apply action, when the rule has one. */
  action?: string;
  /** The input change the action makes, when it is a concrete one. */
  change?: { input: 'orbit.family' | 'comms.availabilityPct' | 'comms.throughputBasis'; to: string };
  /**
   * The satellite delta the action would make, computed inside the solve.
   *
   * D36 asks for a computed delta before the click. Computing it in the render path
   * meant several solves per paint on the main thread, which cost the page seconds;
   * it is produced where the solve already runs.
   */
  deltaSatellites?: number;
  /** Ordering only: larger means a bigger estimated lever. */
  effect: number;
}

/** What the advisor looks at. */
export interface AdviceContext {
  inputs: ProjectInputs;
  /** Half-angle of the current design, when one exists. */
  availableHalfAngleDeg?: number;
}

/** One rule. */
interface AdvisorRule {
  id: string;
  evaluate: (context: AdviceContext) => AdviceCard | undefined;
}

const RULES: AdvisorRule[] = [
  {
    id: 'G01',
    evaluate: ({ inputs, availableHalfAngleDeg }) => {
      const extent = targetLatitudeExtent(inputs.targets);
      const inclination = inputs.orbit.inclinationDeg ?? (inputs.orbit.class === 'GEO' ? 0 : 53);
      const available =
        availableHalfAngleDeg ??
        centralHalfAngleDeg(inputs.orbit.altitudeKm ?? 550, inputs.minElevationDeg ?? 10);
      const reached = inclination + available;
      if (extent <= reached) {
        return undefined;
      }
      return {
        ruleId: 'G01',
        kind: 'warning',
        title: 'This target needs a higher inclination',
        detail:
          `Your targets reach ${extent.toFixed(0)}° from the equator. This design reaches ${reached.toFixed(0)}°, ` +
          `because its inclination is ${inclination.toFixed(0)}° and one satellite sees a further ${available.toFixed(0)}°. ` +
          `This target needs an inclination of at least ${Math.max(0, extent - available).toFixed(0)}°.`,
        action: 'Raise inclination',
        effect: extent - reached,
      };
    },
  },
  {
    id: 'G02',
    evaluate: ({ inputs }) => {
      const comms = inputs.comms;
      if (comms === undefined) {
        return undefined;
      }
      const isKa = comms.downlinkMHz >= 17_000 && comms.downlinkMHz < 31_000;
      const availability = comms.availabilityPct ?? 99.5;
      if (!isKa || availability < 99.9) {
        return undefined;
      }
      return {
        ruleId: 'G02',
        kind: 'suggestion',
        title: 'High availability in Ka band is expensive',
        detail: 'At 99.9% in Ka band the rain margin dominates; compare 99.5% availability or Ku band.',
        action: 'Compare 99.5% availability',
        change: { input: 'comms.availabilityPct', to: '99.5' },
        effect: availability - 99.5,
      };
    },
  },
  {
    id: 'G03',
    evaluate: ({ inputs }) => {
      const altitude = inputs.orbit.altitudeKm;
      if (altitude === undefined || altitude < 700 || altitude > 1_000) {
        return undefined;
      }
      return {
        ruleId: 'G03',
        kind: 'info',
        title: 'Altitude sits in a high-debris band',
        detail: 'This region has high debris density; check the disposal delta-V and compare nearby altitudes.',
        effect: 0.5,
      };
    },
  },
  {
    id: 'G04',
    evaluate: ({ inputs }) => {
      const comms = inputs.comms;
      if (comms?.linkType !== 'bentPipe') {
        return undefined;
      }
      const gateways = (inputs.ground?.fixed?.length ?? 0) + (inputs.ground?.candidates?.length ?? 0);
      if (gateways <= 8) {
        return undefined;
      }
      return {
        ruleId: 'G04',
        kind: 'suggestion',
        title: 'Many gateways for a bent-pipe design',
        detail: `${gateways} gateway sites are needed; store-and-forward may suit the remote targets better.`,
        action: 'Compare store-and-forward',
        effect: gateways,
      };
    },
  },
  {
    id: 'G05',
    evaluate: ({ inputs }) => {
      if (inputs.coverage.mode !== 'windows') {
        return undefined;
      }
      const altitude = inputs.orbit.altitudeKm ?? 550;
      if (altitude >= 1_500) {
        return undefined;
      }
      return {
        ruleId: 'G05',
        kind: 'suggestion',
        title: 'A higher altitude may need fewer planes',
        detail: 'In windows mode a higher altitude can meet the same gap with fewer planes.',
        action: 'Compare a higher altitude',
        effect: 1_500 - altitude,
      };
    },
  },
  {
    id: 'G06',
    evaluate: ({ inputs }) => {
      const comms = inputs.comms;
      if (comms?.linkType !== 'd2d' || inputs.terminal?.class !== 'handheld') {
        return undefined;
      }
      return {
        ruleId: 'G06',
        kind: 'suggestion',
        title: 'The uplink is the binding link',
        detail: 'A handheld direct-to-device uplink closes last; a larger satellite receive antenna or a lower uplink rate helps.',
        action: 'Show payload growth',
        effect: 4,
      };
    },
  },
  {
    id: 'G07',
    evaluate: ({ inputs }) => {
      const users = inputs.comms?.users;
      if (users === undefined || users < 1_000) {
        return undefined;
      }
      return {
        ruleId: 'G07',
        kind: 'suggestion',
        title: 'The design is capacity-limited',
        detail: 'Demand is high enough that spectrum may bind before coverage does; compare more spectrum against more satellites.',
        action: 'Compare spectrum against satellites',
        effect: users / 1_000,
      };
    },
  },
  {
    id: 'G08',
    evaluate: ({ inputs }) => {
      if (inputs.decision.audience !== 'business') {
        return undefined;
      }
      const orbitClass = inputs.orbit.class ?? 'auto';
      if (orbitClass === 'GEO') {
        return undefined;
      }
      return {
        ruleId: 'G08',
        kind: 'info',
        title: 'Non-geostationary terminals need tracking',
        detail: 'A terminal that tracks a moving satellite costs more and is harder to install than a fixed dish.',
        effect: 2,
      };
    },
  },
  {
    id: 'G09',
    evaluate: ({ inputs }) => {
      if (inputs.orbit.family !== 'walkerStar') {
        return undefined;
      }
      const extent = targetLatitudeExtent(inputs.targets);
      if (extent < 25 || extent > 65) {
        return undefined;
      }
      return {
        ruleId: 'G09',
        kind: 'suggestion',
        title: 'Walker Delta may suit this band better',
        detail: `Targets reach ${extent.toFixed(0)}°, where a Walker Delta usually needs fewer satellites than a polar Star.`,
        action: 'Show the Delta alternative',
        change: { input: 'orbit.family', to: 'walkerDelta' },
        effect: extent / 10,
      };
    },
  },
  {
    id: 'G10',
    evaluate: ({ inputs }) => {
      const comms = inputs.comms;
      if (comms?.throughput?.basis !== 'total' || comms.users === undefined) {
        return undefined;
      }
      return {
        ruleId: 'G10',
        kind: 'info',
        title: 'Demand is shown as a total',
        detail: `That is ${(comms.throughput.bps / Math.max(1, comms.users)).toFixed(0)} bps per user at the stated user count.`,
        effect: 0.2,
      };
    },
  },
];

/**
 * Evaluate the advisor.
 * @param context the inputs and any design half-angle
 * @param limit most cards to return, five by default
 * @returns cards, largest estimated effect first
 */
export function advise(context: AdviceContext, limit = 5): AdviceCard[] {
  const cards: AdviceCard[] = [];
  for (const rule of RULES) {
    const card = rule.evaluate(context);
    if (card !== undefined) {
      cards.push(card);
    }
  }
  return cards.sort((a, b) => b.effect - a.effect || a.ruleId.localeCompare(b.ruleId)).slice(0, limit);
}

/**
 * The advisor rule ids this engine implements.
 * @returns the ids
 */
export function adviceRuleIds(): string[] {
  return RULES.map((rule) => rule.id);
}
