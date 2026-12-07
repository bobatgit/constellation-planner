import { describe, expect, it } from 'vitest';
import { enumerateGeometries, inclinationsDeg, spreadGeometries, sunSynchronousInclinationDeg } from './enumerate';

/**
 * The ladders and inclination sets W3.4 fixes, checked against the plan's numbers
 * rather than against the implementation's own output.
 */

describe('sun-synchronous inclination', () => {
  it('is about 97.6 degrees at 550 km', () => {
    expect(sunSynchronousInclinationDeg(550)).toBeGreaterThan(97.2);
    expect(sunSynchronousInclinationDeg(550)).toBeLessThan(98.0);
  });

  it('rises with altitude', () => {
    expect(sunSynchronousInclinationDeg(800)).toBeGreaterThan(sunSynchronousInclinationDeg(550));
  });

  it('has no solution at MEO altitudes', () => {
    expect(() => sunSynchronousInclinationDeg(20_200)).toThrow(/No sun-synchronous/);
  });
});

describe('inclination set at one altitude', () => {
  it('reaches the targets, the polar band and the sun-synchronous value in LEO', () => {
    const values = inclinationsDeg(550, 'LEO', 48);
    expect(values).toContain(48);
    expect(values).toContain(86);
    expect(values).toContain(90);
    expect(values.some((value) => value > 97 && value < 98)).toBe(true);
  });

  it('gives GEO zero inclination only', () => {
    expect(inclinationsDeg(35_786, 'GEO', 48)).toEqual([0]);
  });
});

describe('geometry ladders', () => {
  it('steps LEO in 25 km increments from 300 to 2,000', () => {
    const leo = enumerateGeometries({ class: 'LEO', extentDeg: 48 }).filter((g) => g.orbitClass === 'LEO');
    const altitudes = [...new Set(leo.map((g) => g.altitudeKm))];
    expect(altitudes[0]).toBe(300);
    expect(altitudes.at(-1)).toBe(2_000);
    expect(altitudes).toHaveLength(69);
    const [first, second] = altitudes;
    expect((second ?? 0) - (first ?? 0)).toBe(25);
  });

  it('steps MEO in 500 km increments from 5,000 to 25,000', () => {
    const altitudes = [...new Set(enumerateGeometries({ class: 'MEO', extentDeg: 48 }).map((g) => g.altitudeKm))];
    expect(altitudes[0]).toBe(5_000);
    expect(altitudes.at(-1)).toBe(25_000);
    expect(altitudes).toHaveLength(41);
  });

  it('offers several MEO inclinations, so the class can reach three designs', () => {
    const meo = enumerateGeometries({ class: 'MEO', extentDeg: 48 });
    expect(new Set(meo.map((g) => g.inclinationDeg)).size).toBeGreaterThanOrEqual(3);
    expect(meo.length).toBeGreaterThanOrEqual(3);
  });

  it('offers GEO at its fixed altitude and no inclination choice', () => {
    const geo = enumerateGeometries({ class: 'GEO', extentDeg: 48 });
    expect(geo).toHaveLength(1);
    expect(geo[0]).toEqual({ orbitClass: 'GEO', altitudeKm: 35_786, inclinationDeg: 0 });
  });

  it('honours a typed altitude and inclination', () => {
    const typed = enumerateGeometries({ altitudeKm: 700, inclinationDeg: 86, extentDeg: 48 });
    expect(typed.every((g) => g.altitudeKm === 700 && g.inclinationDeg === 86)).toBe(true);
    expect(typed.length).toBeGreaterThan(0);
  });

  it('stays inside the candidate budget when the cap is smaller', () => {
    expect(enumerateGeometries({ extentDeg: 48, cap: 10 })).toHaveLength(10);
  });

  it('keeps only inclinations that reach the targets', () => {
    const all = enumerateGeometries({ extentDeg: 70 });
    expect(all.every((g) => g.inclinationDeg >= 70 || g.inclinationDeg === 0)).toBe(true);
  });
});

describe('spreading a long ladder', () => {
  const all = enumerateGeometries({ extentDeg: 48 });

  it('keeps every entry when the limit is larger', () => {
    expect(spreadGeometries(all, all.length + 10)).toHaveLength(all.length);
  });

  it('keeps both ends of the ladder', () => {
    const kept = spreadGeometries(all, 20);
    expect(kept[0]).toEqual(all[0]);
    expect(kept.at(-1)).toEqual(all.at(-1));
  });

  it('returns no duplicates and stays inside the limit', () => {
    const kept = spreadGeometries(all, 17);
    expect(kept.length).toBeLessThanOrEqual(17);
    expect(new Set(kept.map((geometry) => `${geometry.orbitClass}-${geometry.altitudeKm}-${geometry.inclinationDeg}`)).size).toBe(kept.length);
  });

  it('represents more than one orbit class', () => {
    const kept = spreadGeometries(all, 40);
    expect(new Set(kept.map((geometry) => geometry.orbitClass)).size).toBeGreaterThanOrEqual(2);
  });
});
