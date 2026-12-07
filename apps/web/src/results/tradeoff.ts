

/**
 * One line of the trade-off table, PRD section 3.9.
 *
 * The panel shows every candidate, not only the recommendation, so a reader can
 * compare what the solver weighed.
 */
export interface TradeoffRow {
  /** Stable candidate id. */
  id: string;
  /** Orbit class, altitude and inclination in one line. */
  headline: string;
  /** Planes times satellites per plane, and the total. */
  satellites: string;
  /** True for the recommended design. */
  selected: boolean;
}

/**
 * What the table needs from a result, so a test needs no full solve.
 */
export interface TradeoffInput {
  recommendedId: string;
  candidates: ReadonlyArray<{
    id: string;
    orbitClass: string;
    altitudeKm: number;
    inclinationDeg: number;
    planes: number;
    perPlane: number;
    totalSatellites: number;
  }>;
}

/**
 * Build the trade-off rows from a solve result.
 * @param result the solve result
 * @returns one row per candidate, in the order the solver ranked them
 */
export function tradeoffRows(result: TradeoffInput): TradeoffRow[] {
  return result.candidates.map((candidate) => ({
    id: candidate.id,
    headline: `${candidate.orbitClass} ${candidate.altitudeKm} km, ${candidate.inclinationDeg}°`,
    satellites: `${candidate.planes} × ${candidate.perPlane} = ${candidate.totalSatellites}`,
    selected: candidate.id === result.recommendedId,
  }));
}
