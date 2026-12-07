import { describe, expect, it } from 'vitest';
import { computeLinkBudget, sumGainsAndLossesDb, type LinkBudgetInput } from './budget';

/**
 * W4.3: the line items and the C/N0 must agree, and the budget must move the way physics
 * moves it. Anchors are chosen so a reader can check them by hand.
 */

const base: LinkBudgetInput = {
  frequencyMHz: 12_000,
  distanceKm: 1_000,
  transmitPowerDbW: 10,
  transmitGainDbi: 30,
  receiveGainDbi: 35,
  atmosphericLossDb: 0.5,
  systemNoiseK: 500,
};

describe('link budget composition', () => {
  it('adds up: the noise-free column equals the carrier power above the noise density', () => {
    const budget = computeLinkBudget(base);
    const column = sumGainsAndLossesDb(budget);
    // C/N0 = carrier - N0, so the column minus k and T must reproduce it.
    expect(column - budget.noiseDensityDbwPerHz).toBeCloseTo(budget.cnoDbHz, 9);
  });

  it('gains 3 dB when the transmit power doubles', () => {
    const quiet = computeLinkBudget(base);
    const loud = computeLinkBudget({ ...base, transmitPowerDbW: base.transmitPowerDbW + 3.0103 });
    expect(loud.cnoDbHz - quiet.cnoDbHz).toBeCloseTo(3.0103, 3);
  });

  it('loses 6 dB when the range doubles', () => {
    const near = computeLinkBudget(base);
    const far = computeLinkBudget({ ...base, distanceKm: base.distanceKm * 2 });
    expect(near.cnoDbHz - far.cnoDbHz).toBeCloseTo(6.0206, 3);
  });

  it('loses exactly what the atmospheric term says', () => {
    const dry = computeLinkBudget({ ...base, atmosphericLossDb: 0 });
    const wet = computeLinkBudget({ ...base, atmosphericLossDb: 3 });
    expect(dry.cnoDbHz - wet.cnoDbHz).toBeCloseTo(3, 9);
  });

  it('shows each optional loss as its own line when given', () => {
    const budget = computeLinkBudget({ ...base, pointingLossDb: 0.2, otherLossDb: 1.5 });
    const labels = budget.items.map((item) => item.label);
    expect(labels).toContain('Pointing loss');
    expect(labels).toContain('Other losses');
  });

  it('omits a loss that was not given rather than assuming zero in the table', () => {
    const labels = computeLinkBudget(base).items.map((item) => item.label);
    expect(labels).not.toContain('Pointing loss');
  });

  it('refuses a negative loss, which would be a gain in disguise', () => {
    expect(() => computeLinkBudget({ ...base, atmosphericLossDb: -1 })).toThrow(/positive/);
  });

  it('refuses a non-positive noise temperature', () => {
    expect(() => computeLinkBudget({ ...base, systemNoiseK: 0 })).toThrow(/positive/);
  });
});
