/**
 * MODCOD selection, PRD section 4.7, work package W4.4, decisions D39 and P4-4.
 *
 * The table ships separately. This module is the ordering over it, and it is strict: a
 * scheme qualifies only when its required Es/N0 plus the whole margin is met, with no
 * epsilon credit and no interpolation between rows. That is what makes "the most
 * efficient scheme that meets the margin" a well-defined answer.
 */

/** One scheme from the MODCOD table. */
export interface ModcodRow {
  /** Table id, for the line item and the record. */
  id: string;
  /** Modulation name, for example `8PSK`. */
  modulation: string;
  /** Code rate as a decimal, for example 0.75. */
  codeRate: number;
  /** Required Es/N0 for a quasi-error-free link, decibels. */
  requiredEsN0Db: number;
  /** Spectral efficiency, bits per second per hertz. */
  efficiencyBpsPerHz: number;
}

/** Outcome of a selection. */
export interface ModcodChoice {
  /** The chosen row, or undefined when nothing qualifies. */
  row: ModcodRow | undefined;
  /** Why nothing qualified, when that is the case. */
  reason?: string;
}

/**
 * Choose the most efficient scheme that meets the margin, D39.
 *
 * Ties on efficiency are broken by the lower required Es/N0, then by id, so the answer
 * does not depend on the table's row order.
 * @param table the MODCOD rows
 * @param availableEsN0Db the Es/N0 the link provides
 * @param marginDb the margin the design must keep
 * @returns the choice, or the reason none qualified
 */
export function selectModcod(table: readonly ModcodRow[], availableEsN0Db: number, marginDb: number): ModcodChoice {
  if (marginDb < 0) {
    throw new Error('Margin must not be negative');
  }
  const qualifying = table.filter((row) => availableEsN0Db >= row.requiredEsN0Db + marginDb);
  if (qualifying.length === 0) {
    return {
      row: undefined,
      reason: `No scheme in the table meets ${availableEsN0Db.toFixed(1)} dB of Es/N0 with a ${marginDb.toFixed(1)} dB margin.`,
    };
  }
  const best = [...qualifying].sort(
    (a, b) =>
      b.efficiencyBpsPerHz - a.efficiencyBpsPerHz ||
      a.requiredEsN0Db - b.requiredEsN0Db ||
      a.id.localeCompare(b.id),
  )[0];
  return { row: best };
}

/**
 * Shannon efficiency ceiling for a given Es/N0.
 *
 * Nothing above this is reachable by choosing a different scheme, so a request above it
 * is a flag, not a table miss (P4-6).
 * @param esN0Db the available Es/N0
 * @returns bits per second per hertz
 */
export function shannonEfficiency(esN0Db: number): number {
  return Math.log2(1 + 10 ** (esN0Db / 10));
}
