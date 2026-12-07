/**
 * Band plan and regulatory checks, PRD section 7 and work package W4.1.
 *
 * The plan ships as a table; this module is the logic over it, so the allocation data
 * can be replaced without touching the rules. Every row carries the regulation it came
 * from, because a row without a citation is a remembered number, not a reference.
 */

/** ITU region, PRD section 7. */
export type ItuRegion = 'R1' | 'R2' | 'R3';

/** Satellite service family the allocation belongs to. */
export type SatelliteService = 'FSS' | 'MSS' | 'BSS' | 'amateur-satellite';

/** A frequency span in megahertz. */
export type SpanMHz = readonly [low: number, high: number];

/** One segment of the band plan. */
export interface BandSegment {
  /** Stable id, matching the table row. */
  id: string;
  /** Human name, for example `Ka FSS`. */
  name: string;
  /** Service family. */
  service: SatelliteService;
  /** Allocated uplink span. */
  uplinkMHz: SpanMHz;
  /** Allocated downlink span. */
  downlinkMHz: SpanMHz;
  /** Regions the allocation covers. */
  regions: readonly ItuRegion[];
  /** Typical channel widths inside the segment. */
  channelsMHz: readonly number[];
  /** True when Article 21 power flux density limits apply. */
  pfdLimited: boolean;
  /** True when Article 22 equivalent PFD limits apply. */
  epfdLimited: boolean;
  /** The regulation or footnote the row was taken from. */
  source: string;
  /**
   * True only when the author checked the cited text. An uncited row may not drive a
   * regulatory claim: it produces an unverified notice instead, D78.
   */
  cited: boolean;
  /** The footnote that qualifies the row; required when the row is cited. */
  footnote?: string;
}

/** The whole table. */
export interface BandPlan {
  segments: readonly BandSegment[];
}

/**
 * Whether a frequency falls inside a span.
 * @param spanMHz the span
 * @param frequencyMHz the frequency
 * @returns true when inside, inclusive of both ends
 */
function within(spanMHz: SpanMHz, frequencyMHz: number): boolean {
  const [low, high] = spanMHz;
  return frequencyMHz >= low && frequencyMHz <= high;
}

/**
 * Segments available in one region.
 * @param plan the band plan
 * @param region the ITU region
 * @param service optional service filter
 * @returns the matching segments
 */
export function segmentsFor(
  plan: BandPlan,
  region: ItuRegion,
  service?: SatelliteService,
): BandSegment[] {
  return plan.segments.filter(
    (segment) => segment.regions.includes(region) && (service === undefined || segment.service === service),
  );
}

/**
 * The segment a downlink frequency belongs to.
 * @param plan the band plan
 * @param region the ITU region
 * @param downlinkMHz the downlink frequency
 * @returns the first matching segment, or undefined when nothing covers it
 */
export function segmentForDownlink(
  plan: BandPlan,
  region: ItuRegion,
  downlinkMHz: number,
): BandSegment | undefined {
  return segmentsFor(plan, region).find((segment) => within(segment.downlinkMHz, downlinkMHz));
}

/** What the warning checks need to know about a design. */
export interface RegulatoryQuery {
  region: ItuRegion;
  uplinkMHz: number;
  downlinkMHz: number;
}

/**
 * Regulatory warnings for one design, PRD 7 and gate P4-7.
 *
 * The checks are about allocation and flags, not interference geometry: Phase 4 has no
 * interference model, so a PFD or EPFD flag is reported as a flag rather than as a pass.
 * @param plan the band plan
 * @param query the region and the two frequencies
 * @returns warning strings, empty when the pair is unremarkable
 */
export function regulatoryWarnings(plan: BandPlan, query: RegulatoryQuery): string[] {
  const warnings: string[] = [];
  const downlink = segmentsFor(plan, query.region).find((segment) => within(segment.downlinkMHz, query.downlinkMHz));
  if (downlink === undefined) {
    warnings.push(
      `${query.downlinkMHz} MHz downlink is not in a satellite allocation for ITU region ${query.region}.`,
    );
    return warnings;
  }
  if (!within(downlink.uplinkMHz, query.uplinkMHz)) {
    warnings.push(
      `${query.uplinkMHz} MHz uplink is outside the ${downlink.name} pairing, whose uplink is ${downlink.uplinkMHz[0]} to ${downlink.uplinkMHz[1]} MHz.`,
    );
  }
  const channel = downlink.channelsMHz.find((width) => width > 0);
  if (channel !== undefined && query.downlinkMHz + channel / 2 > downlink.downlinkMHz[1]) {
    warnings.push(
      `A ${channel} MHz channel at ${query.downlinkMHz} MHz reaches past the top of ${downlink.name}.`,
    );
  }
  // D78: an uncited row cannot make a regulatory claim. It says so instead, so a reader
  // can tell a checked band from a remembered one.
  if (!downlink.cited) {
    warnings.push(
      `${downlink.name} allocation row is unverified: its source has not been checked, so no regulatory claim is made about this band.`,
    );
    return warnings;
  }
  if (downlink.pfdLimited) {
    warnings.push(
      `${downlink.name} carries Article 21 power flux density limits; the link must be checked against them before the design is used.`,
    );
  }
  if (downlink.epfdLimited) {
    warnings.push(
      `${downlink.name} carries Article 22 equivalent power flux density limits, which this phase does not evaluate.`,
    );
  }
  return warnings;
}

/**
 * Problems that keep a band plan from being trusted, D78.
 *
 * A cited row without its footnote is rejected because a simplified table that drops
 * footnotes can be right about the band and wrong about the condition.
 * @param plan the band plan
 * @returns one message per problem, empty when the plan is sound
 */
export function validateBandPlan(plan: BandPlan): string[] {
  const problems: string[] = [];
  for (const segment of plan.segments) {
    if (segment.source.trim() === '') {
      problems.push(`${segment.id} has no source.`);
    }
    if (segment.cited && (segment.footnote ?? '').trim() === '') {
      problems.push(`${segment.id} is cited but carries no footnote.`);
    }
  }
  return problems;
}
