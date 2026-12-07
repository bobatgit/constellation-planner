/**
 * Provenance checking, PRD section 8.4, work package W7.6, gate P7-5, decision D50.
 *
 * A number in model prose is a claim only when the engine has a field of the same dimension. If it
 * does, the claim must agree within one percent; if it does not, the number is left alone, because
 * units, dates, versions and counts of things the engine never computed are not claims. Flagged
 * numbers are never deleted: the reader sees the claim and the disagreement.
 */

/** A dimension the engine can speak about. */
export type Dimension =
  | 'distance-km'
  | 'angle-deg'
  | 'power-db'
  | 'rate-bps'
  | 'frequency-mhz'
  | 'time-s'
  | 'count'
  | 'percent';

/** One engine field the prose may cite. */
export interface EngineField {
  /** Dotted path, for the record. */
  path: string;
  /** What the number measures. */
  dimension: Dimension;
  /** Its value. */
  value: number;
}

/** One number found in prose. */
export interface Claim {
  /** The text as written. */
  text: string;
  /** Its numeric value. */
  value: number;
  /** The dimension inferred from its unit, when one is present. */
  dimension?: Dimension;
  /** The engine field it was compared with, when one exists. */
  matchedPath?: string;
  /** True when it agrees within one percent, or when it is not a claim at all. */
  ok: boolean;
  /** Why it was flagged, when it was. */
  reason?: string;
}

/** The result of a check. */
export interface ProvenanceReport {
  /** Every number found. */
  claims: Claim[];
  /** The subset that is a claim and disagrees. */
  flagged: Claim[];
}

/** Unit words mapped to dimensions. */
const UNIT_WORDS: ReadonlyArray<{ pattern: RegExp; dimension: Dimension }> = [
  { pattern: /\bkm\b/i, dimension: 'distance-km' },
  { pattern: /\bkilomet(er|re)s?\b/i, dimension: 'distance-km' },
  { pattern: /°|\bdeg(rees?)?\b/i, dimension: 'angle-deg' },
  { pattern: /\bdB\b/, dimension: 'power-db' },
  { pattern: /\bMHz\b/, dimension: 'frequency-mhz' },
  { pattern: /\bGHz\b/, dimension: 'frequency-mhz' },
  { pattern: /\bGbps\b|\bMbps\b|\bbps\b/, dimension: 'rate-bps' },
  { pattern: /\bms\b|\bs\b|\bseconds?\b|\bminutes?\b/, dimension: 'time-s' },
  { pattern: /%/, dimension: 'percent' },
  { pattern: /\bsatellites?\b|\bplanes?\b|\bbeams?\b/, dimension: 'count' },
];

/**
 * Infer a dimension from the text following a number.
 * @param tail the text after the number
 * @returns the dimension, or undefined when the unit is not one the engine speaks
 */
function dimensionOf(tail: string): Dimension | undefined {
  for (const unit of UNIT_WORDS) {
    if (unit.pattern.test(tail)) {
      return unit.dimension;
    }
  }
  return undefined;
}

/**
 * Whether a number is close enough to an engine value.
 * @param claimed the prose value
 * @param actual the engine value
 * @returns true when within one percent, with an absolute floor for small values
 */
export function withinOnePercent(claimed: number, actual: number): boolean {
  const tolerance = Math.max(Math.abs(actual) * 0.01, 1e-9);
  return Math.abs(claimed - actual) <= tolerance;
}

/**
 * Check the numbers in a passage against engine fields.
 *
 * A number with no unit, or with a unit the engine never produces, is reported as not a claim: it
 * may be a version, a date, a count of something else, or a rounding. Only unit-bearing numbers
 * whose dimension has an engine counterpart can be flagged.
 * @param text the passage
 * @param fields the engine fields available in context
 * @returns every number found, and the ones flagged
 */
export function checkProvenance(text: string, fields: readonly EngineField[]): ProvenanceReport {
  const claims: Claim[] = [];
  const pattern = /(\d[\d,]*(?:\.\d+)?)\s*([^\s,;.]{0,12})?/g;
  for (const match of text.matchAll(pattern)) {
    const raw = match[1] ?? '';
    const value = Number(raw.replace(/,/g, ''));
    if (!Number.isFinite(value)) {
      continue;
    }
    const tail = match[2] ?? '';
    const dimension = dimensionOf(tail);
    if (dimension === undefined) {
      claims.push({ text: match[0].trim(), value, ok: true, reason: 'not a claim: no engine dimension' });
      continue;
    }
    const candidates = fields.filter((entry) => entry.dimension === dimension);
    if (candidates.length === 0) {
      // The dimension exists in prose but the engine never produced it in this context.
      claims.push({ text: match[0].trim(), value, dimension, ok: true, reason: 'not a claim: no engine field of this dimension' });
      continue;
    }
    // Any field of the dimension may be the one the sentence is about: "66 satellites in 6 planes"
    // cites two counts, and taking the first would call the second a lie. The claim is accepted if
    // it agrees with any of them, and only then is the nearest reported as the disagreement.
    const agreeing = candidates.find((entry) => withinOnePercent(value, entry.value));
    if (agreeing !== undefined) {
      claims.push({ text: match[0].trim(), value, dimension, matchedPath: agreeing.path, ok: true });
      continue;
    }
    const nearest = candidates.reduce((best, entry) =>
      Math.abs(entry.value - value) < Math.abs(best.value - value) ? entry : best,
    );
    claims.push({
      text: match[0].trim(),
      value,
      dimension,
      matchedPath: nearest.path,
      ok: false,
      reason: `engine says ${nearest.value} for ${nearest.path}`,
    });
  }
  return { claims, flagged: claims.filter((claim) => !claim.ok) };
}
