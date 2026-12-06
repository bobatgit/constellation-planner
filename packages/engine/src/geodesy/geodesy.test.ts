/// <reference types="node" />
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  boundsAreaKm2,
  capRadiusKm,
  clipRingToBounds,
  corridorAreaKm2,
  distanceKm,
  polygonAreaKm2,
  sphericalCapAreaKm2,
} from './index';

/**
 * Gate P1-1: area maths is right within 0.5%, against independent numerical
 * integration fixtures (tools/generators/geometry/make_area_fixtures.py).
 */

interface FixtureCase {
  kind: 'cap' | 'corridor' | 'polygon';
  name?: string;
  radiusKm?: number;
  widthKm?: number;
  path?: [number, number][];
  ring?: [number, number][];
  numericKm2: number;
  analyticKm2?: number;
}

const fixture = JSON.parse(
  readFileSync(path.resolve('fixtures/geometry/areas.json'), 'utf8'),
) as { cases: FixtureCase[] };

const within = (actual: number, expected: number, tolerance = 0.005): boolean =>
  Math.abs(actual - expected) / expected <= tolerance;

describe('geodesy: cap and corridor areas', () => {
  const caps = fixture.cases.filter((item) => item.kind === 'cap');
  const corridors = fixture.cases.filter((item) => item.kind === 'corridor');
  const polygons = fixture.cases.filter((item) => item.kind === 'polygon');

  it.each(caps)('cap of $radiusKm km matches numerical integration', (item) => {
    const area = sphericalCapAreaKm2(item.radiusKm as number);
    expect(within(area, item.numericKm2)).toBe(true);
    expect(within(area, item.analyticKm2 as number)).toBe(true);
  });

  it.each(corridors)('corridor $name matches numerical integration', (item) => {
    const area = corridorAreaKm2(item.path as [number, number][], item.widthKm as number);
    expect(within(area, item.numericKm2)).toBe(true);
  });

  it.each(polygons)('polygon $name matches numerical integration', (item) => {
    const area = polygonAreaKm2(item.ring as [number, number][]);
    expect(within(area, item.numericKm2)).toBe(true);
  });

  it('inverts the cap area back to a radius', () => {
    for (const radius of [10, 100, 1000, 2000]) {
      const area = sphericalCapAreaKm2(radius);
      expect(capRadiusKm(area)).toBeCloseTo(radius, 6);
    }
  });

  it('measures one degree of arc at the equator', () => {
    expect(distanceKm([0, 0], [0, 1])).toBeCloseTo(111.195, 2);
  });

  it('gives a cell its own area', () => {
    const cell = { minLon: 8, minLat: 47, maxLon: 9, maxLat: 48 };
    const square = fixture.cases.find((item) => item.name === 'one-degree-square');
    expect(within(boundsAreaKm2(cell), square?.numericKm2 as number)).toBe(true);
  });
});

describe('geodesy: clipping', () => {
  const ring: [number, number][] = [
    [8, 47],
    [9, 47],
    [9, 48],
    [8, 48],
  ];

  it('clips a ring to half its extent', () => {
    const clipped = clipRingToBounds(ring, { minLon: 8, minLat: 47, maxLon: 8.5, maxLat: 48 });
    const full = polygonAreaKm2(ring);
    const half = polygonAreaKm2(clipped);
    expect(half).toBeGreaterThan(0);
    expect(half / full).toBeCloseTo(0.5, 1);
  });

  it('returns nothing when the ring misses the cell', () => {
    expect(clipRingToBounds(ring, { minLon: 20, minLat: 10, maxLon: 21, maxLat: 11 })).toEqual([]);
  });

  it('keeps a ring that is already inside', () => {
    expect(clipRingToBounds(ring, { minLon: 7, minLat: 46, maxLon: 10, maxLat: 49 })).toHaveLength(4);
  });
});
