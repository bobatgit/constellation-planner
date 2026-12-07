/**
 * Rain attenuation, PRD section 4.7, work package W4.2.
 *
 * Only what can be stated exactly is here: ITU-R P.838 specific attenuation,
 * `gamma_R = k R^alpha`, with `k` and `alpha` supplied by the coefficient table. The
 * path-reduction model of P.618 is *not* implemented, because writing it from memory is
 * how this project has produced invented numbers before; it waits for a checked copy of
 * the recommendation, and its absence is recorded rather than filled with an estimate.
 */

/** P.838 coefficients for one frequency, path elevation and polarisation. */
export interface RainCoefficients {
  /** `k` from the P.838 table for this case. */
  k: number;
  /** `alpha` from the same row. */
  alpha: number;
}

/**
 * Specific attenuation for a rain rate, ITU-R P.838.
 * @param coefficients the table row for the case
 * @param rainRateMmPerH rain rate exceeded for the availability of interest
 * @returns attenuation in decibels per kilometre
 */
export function specificRainAttenuationDbPerKm(coefficients: RainCoefficients, rainRateMmPerH: number): number {
  if (coefficients.k <= 0 || coefficients.alpha <= 0) {
    throw new Error('Rain coefficients must both be positive');
  }
  if (rainRateMmPerH < 0) {
    throw new Error('Rain rate must not be negative');
  }
  return coefficients.k * rainRateMmPerH ** coefficients.alpha;
}

/**
 * What the atmospheric lookup needs, and what the repository does not yet have.
 *
 * The lookups are injected so the model can be tested before the ITU-R tables ship, and so
 * a missing table is a visible absence rather than a silent zero.
 */
export interface RainTables {
  /** Rain rate exceeded for the given availability, from P.837. */
  rainRateMmPerH: (latitudeDeg: number, longitudeDeg: number, availabilityPct: number) => number | undefined;
  /** Rain height in kilometres, from P.839. */
  rainHeightKm: (latitudeDeg: number, longitudeDeg: number) => number | undefined;
}

/** Result of a rain look-up attempt. */
export type RainLookup =
  | { status: 'ready'; rainRateMmPerH: number; rainHeightKm: number }
  | { status: 'table-missing'; detail: string };

/**
 * Look up the two rain quantities for a site.
 *
 * A missing table is reported as a status, not as zero: a design that claims a clear sky
 * because the table failed to load would be the worst kind of wrong.
 * @param tables the injected lookups
 * @param site latitude, longitude and availability
 * @returns the values, or a status saying the table is missing
 */
export function lookupRain(
  tables: Partial<RainTables> | undefined,
  site: { latitudeDeg: number; longitudeDeg: number; availabilityPct: number },
): RainLookup {
  if (tables?.rainRateMmPerH === undefined || tables.rainHeightKm === undefined) {
    return {
      status: 'table-missing',
      detail: 'The P.837 and P.839 tables are not bundled yet, so no rain loss is computed rather than assumed zero.',
    };
  }
  const rainRate = tables.rainRateMmPerH(site.latitudeDeg, site.longitudeDeg, site.availabilityPct);
  const rainHeight = tables.rainHeightKm(site.latitudeDeg, site.longitudeDeg);
  if (rainRate === undefined || rainHeight === undefined) {
    return {
      status: 'table-missing',
      detail: `No entry covers this site at ${site.availabilityPct} percent availability.`,
    };
  }
  return { status: 'ready', rainRateMmPerH: rainRate, rainHeightKm: rainHeight };
}
