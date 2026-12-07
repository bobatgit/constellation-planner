import { describe, expect, it } from 'vitest';
import { beamwidthDeg, combineCnoDbHz, freeSpaceLossDb, parabolicGainDbi, wavelengthM } from './index';

/**
 * W4.3's closed-form physics against anchors a reader can check by hand, not against the
 * implementation's own output.
 */

describe('free-space loss', () => {
  it('gives the familiar 32.45 dB at 1 km and 1 MHz', () => {
    // 20 log10(4 pi * 1000 * 1e6 / 3e8) = 32.4478...
    expect(freeSpaceLossDb(1, 1)).toBeCloseTo(32.45, 1);
  });

  it('rises 6 dB when the distance doubles', () => {
    expect(freeSpaceLossDb(12_000, 2_000) - freeSpaceLossDb(12_000, 1_000)).toBeCloseTo(6.0206, 3);
  });

  it('rises 6 dB when the frequency doubles', () => {
    expect(freeSpaceLossDb(24_000, 1_000) - freeSpaceLossDb(12_000, 1_000)).toBeCloseTo(6.0206, 3);
  });

  it('refuses a non-physical input', () => {
    expect(() => freeSpaceLossDb(0, 1)).toThrow(/positive/);
    expect(() => freeSpaceLossDb(12_000, 0)).toThrow(/positive/);
  });
});

describe('aperture', () => {
  it('gives a quarter-metre wavelength at 1.2 GHz', () => {
    expect(wavelengthM(1_200)).toBeCloseTo(0.24982, 4);
  });

  it('gives about 40 dBi for a one-metre dish at 12 GHz with 0.65 efficiency', () => {
    // 0.65 * (pi * 1 / 0.025)^2 -> 40.1 dBi, the range a commercial Ku dish occupies.
    expect(parabolicGainDbi(1, 12_000, 0.65)).toBeGreaterThan(39.6);
    expect(parabolicGainDbi(1, 12_000, 0.65)).toBeLessThan(40.6);
  });

  it('gains 6 dB when the aperture doubles at the same frequency', () => {
    const small = parabolicGainDbi(1, 12_000, 0.65);
    const large = parabolicGainDbi(2, 12_000, 0.65);
    expect(large - small).toBeCloseTo(6.0206, 2);
  });

  it('gives about 1.75 degrees for a one-metre dish at 12 GHz', () => {
    expect(beamwidthDeg(1, 12_000)).toBeCloseTo(1.749, 2);
  });

  it('requires an efficiency rather than defaulting one', () => {
    expect(() => parabolicGainDbi(1, 12_000, 0)).toThrow(/efficiency/);
    expect(() => parabolicGainDbi(1, 12_000, 1.2)).toThrow(/efficiency/);
  });
});

describe('C/N0 cascade', () => {
  it('adds equal terms by power, so two 20 dBHz terms make 23.01', () => {
    // Power addition: 10 log10(2 * 10^2) = 23.01. Adding the decibels instead would give
    // 40, which is the error the cascade exists to avoid.
    const combined = combineCnoDbHz([
      { label: 'a', dbHz: 20 },
      { label: 'b', dbHz: 20 },
    ]);
    expect(combined).toBeCloseTo(23.01, 2);
  });

  it('ignores an absent term', () => {
    expect(combineCnoDbHz([{ label: 'a', dbHz: 20 }, { label: 'b', dbHz: Number.NEGATIVE_INFINITY }])).toBeCloseTo(
      20,
      6,
    );
  });

  it('returns minus infinity when every term is absent', () => {
    expect(combineCnoDbHz([])).toBe(Number.NEGATIVE_INFINITY);
  });

  it('is dominated by the larger term', () => {
    const combined = combineCnoDbHz([
      { label: 'strong', dbHz: 30 },
      { label: 'weak', dbHz: 10 },
    ]);
    expect(combined).toBeCloseTo(30.043, 2);
  });
});
