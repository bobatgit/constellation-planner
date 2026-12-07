import { describe, expect, it } from 'vitest';
import {
  SOLID_STATE_EFFICIENCY,
  TWT_EFFICIENCY,
  apertureForGainM,
  apertureGainDbi,
  beamAreaKm2,
  beamCount,
  dcPowerW,
  gainForEirpDbi,
  groundBeamDiameterKm,
  payloadPower,
  rfPowerDbW,
} from './beams';

/** W5.1 and W5.2: the PRD's relations, checked against values a reader can recompute. */

describe('W5.1: beam geometry', () => {
  it('scales the ground beam with range and angle', () => {
    // 1,000 km at 0.01 rad is 10 km across.
    expect(groundBeamDiameterKm(1_000, 0.01)).toBeCloseTo(10, 9);
  });

  it('makes a hexagonal cell smaller than its circumscribed circle', () => {
    const hex = beamAreaKm2(100, 'hex');
    const circle = beamAreaKm2(100, 'circle');
    expect(hex).toBeLessThan(circle);
    expect(hex / circle).toBeCloseTo(0.827, 3);
  });

  it('counts beams with the PRD 1.2 factor', () => {
    // 1,200 km2 over cells of about 6,495 km2 is 0.185 cells, times 1.2.
    const cells = beamAreaKm2(100);
    expect(beamCount(1_200, cells)).toBeCloseTo((1.2 * 1_200) / cells, 9);
  });

  it('refuses a beam with no size', () => {
    expect(() => beamAreaKm2(0)).toThrow(/positive/);
    expect(() => beamCount(100, 0)).toThrow();
  });
});

describe('W5.1: aperture from gain', () => {
  it('round trips a gain through the aperture', () => {
    const diameter = apertureForGainM(40, 12_000, 0.65);
    expect(apertureGainDbi(diameter, 12_000, 0.65)).toBeCloseTo(40, 9);
  });

  it('needs a larger aperture at a lower frequency for the same gain', () => {
    expect(apertureForGainM(40, 4_000, 0.65)).toBeGreaterThan(apertureForGainM(40, 12_000, 0.65));
  });

  it('requires an efficiency', () => {
    expect(() => apertureForGainM(40, 12_000, 0)).toThrow(/Efficiency/);
  });
});

describe('W5.2: RF and DC power', () => {
  it('subtracts the transmit gain from the EIRP', () => {
    expect(rfPowerDbW(30, 25)).toBeCloseTo(5, 9);
    expect(gainForEirpDbi(30, 5)).toBeCloseTo(25, 9);
  });

  it('divides by the amplifier efficiency the PRD names', () => {
    expect(dcPowerW(35, SOLID_STATE_EFFICIENCY)).toBeCloseTo(100, 9);
    expect(dcPowerW(60, TWT_EFFICIENCY)).toBeCloseTo(100, 9);
  });

  it('sums beams into payload power', () => {
    // 10 beams, EIRP 30 dBW each, 25 dBi: 5 dBW = 3.162 W RF per beam.
    const payload = payloadPower(10, 30, 25, SOLID_STATE_EFFICIENCY);
    expect(payload.perBeamRfW).toBeCloseTo(3.1623, 3);
    expect(payload.rfPowerW).toBeCloseTo(31.623, 2);
    expect(payload.amplifierDcW).toBeCloseTo(31.623 / 0.35, 2);
  });

  it('refuses a negative RF power or an impossible efficiency', () => {
    expect(() => dcPowerW(-1, 0.35)).toThrow(/negative/);
    expect(() => dcPowerW(1, 0)).toThrow(/Efficiency/);
    expect(() => payloadPower(0, 30, 25, 0.35)).toThrow(/no beams/);
  });
});
