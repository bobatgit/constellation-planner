/// <reference types="node" />
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { j2Rates } from './propagate';

/**
 * Gate P2-5, the part that can be settled: the closed-form rates against rates
 * fitted from a numerical integration.
 *
 * Fitted rates do not depend on the offset between mean and osculating elements,
 * so this comparison is valid where the position comparison was not. Agreement
 * here means PRD 4.5's formulas are right and the earlier 857.8 km came from my
 * oracle starting in a circular osculating state.
 */

interface RateCase {
  name: string;
  altitudeKm: number;
  inclinationDeg: number;
  raanRateRadS: number | null;
  argLatRateRadS: number;
}

const fixture = JSON.parse(
  readFileSync(path.resolve('fixtures/geometry/oracle-rates.json'), 'utf8'),
) as { cases: RateCase[] };

const relative = (actual: number, expected: number): number => Math.abs(actual - expected) / Math.abs(expected);

describe('P2-5: closed-form rates against fitted rates', () => {
  it.each(fixture.cases.map((item) => [item.name, item]))(
    'matches the fitted rates for %s within one percent',
    (_name, item) => {
      const rateCase = item as RateCase;
      const rates = j2Rates({
        altitudeKm: rateCase.altitudeKm,
        inclinationDeg: rateCase.inclinationDeg,
        raanDeg: 0,
        argLatDeg: 0,
      });
      expect(relative(rates.argLatDot, rateCase.argLatRateRadS)).toBeLessThan(0.01);
    },
  );

  it('matches the fitted node rate where a node exists', () => {
    let compared = 0;
    for (const rateCase of fixture.cases) {
      if (rateCase.raanRateRadS === null) {
        // An equatorial orbit has no node, so there is nothing to compare.
        continue;
      }
      const rates = j2Rates({
        altitudeKm: rateCase.altitudeKm,
        inclinationDeg: rateCase.inclinationDeg,
        raanDeg: 0,
        argLatDeg: 0,
      });
      expect(relative(rates.raanDot, rateCase.raanRateRadS), rateCase.name).toBeLessThan(0.03);
      compared += 1;
    }
    expect(compared).toBeGreaterThanOrEqual(2);
  });
});
