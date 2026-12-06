/// <reference types="node" />
import { readFileSync } from 'node:fs';
import path from 'node:path';
import mgrs from 'mgrs';
import { OpenLocationCode } from 'open-location-code';
import { describe, expect, it } from 'vitest';
import { parsePaste, parsePoint, toUtmText } from './parse';

/**
 * Gate P1-9: sixty golden strings across five services, within 10⁻⁶°, plus the
 * grid forms and multi-line paste.
 */

interface GoldenCase {
  text: string;
  lat: number;
  lon: number;
  source: string;
  place: string;
}

const golden = JSON.parse(
  readFileSync(path.resolve('fixtures/paste/golden.json'), 'utf8'),
) as { cases: GoldenCase[] };

const olc = new OpenLocationCode();

describe('golden strings', () => {
  it('has sixty strings across the five services', () => {
    expect(golden.cases).toHaveLength(60);
    const sources = new Set(golden.cases.map((item) => item.source));
    expect([...sources].sort()).toEqual(['apple', 'bing', 'coordinates', 'google', 'osm']);
  });

  it.each(golden.cases.map((item) => [item.place, item.source, item]))(
    'reads %s from a %s string',
    (_place, source, item) => {
      const parsed = parsePoint(item.text);
      expect(parsed, item.text).toBeDefined();
      expect(parsed?.source).toBe(source);
      expect(Math.abs((parsed?.lonLat[1] ?? 0) - item.lat)).toBeLessThanOrEqual(1e-6);
      expect(Math.abs((parsed?.lonLat[0] ?? 0) - item.lon)).toBeLessThanOrEqual(1e-6);
    },
  );
});

describe('other forms', () => {
  it('reads degrees, minutes and seconds', () => {
    const parsed = parsePoint('47°22\'37"N 8°32\'30"E');
    expect(parsed?.source).toBe('dms');
    expect(parsed?.lonLat[1]).toBeCloseTo(47.3769, 2);
    expect(parsed?.lonLat[0]).toBeCloseTo(8.5417, 2);
  });

  it('reads a southern and western position', () => {
    const parsed = parsePoint('33°52\'08"S 151°12\'34"E');
    expect(parsed?.lonLat[1]).toBeLessThan(0);
    expect(parsed?.lonLat[0]).toBeGreaterThan(150);
  });

  it('reads a Plus Code', () => {
    const code = olc.encode(47.3769, 8.5417, 10);
    const parsed = parsePoint(code);
    expect(parsed?.source).toBe('plusCode');
    expect(parsed?.lonLat[1]).toBeCloseTo(47.3769, 3);
    expect(parsed?.lonLat[0]).toBeCloseTo(8.5417, 3);
  });

  it('reads an MGRS reference', () => {
    const reference = mgrs.forward([8.5417, 47.3769], 5);
    const parsed = parsePoint(reference);
    expect(parsed?.source).toBe('mgrs');
    expect(parsed?.lonLat[1]).toBeCloseTo(47.3769, 3);
    expect(parsed?.lonLat[0]).toBeCloseTo(8.5417, 3);
  });

  it('reads a UTM reference written by the engine', () => {
    const text = toUtmText([8.5417, 47.3769]);
    const parsed = parsePoint(text);
    expect(parsed?.source).toBe('utm');
    expect(parsed?.lonLat[1]).toBeCloseTo(47.3769, 3);
    expect(parsed?.lonLat[0]).toBeCloseTo(8.5417, 3);
  });

  it('reads a whole column of pasted values', () => {
    const paste = ['47.3769, 8.5417', '', 'not a place', 'https://maps.apple.com/?ll=48.1372,11.5756'].join('\n');
    const points = parsePaste(paste);
    expect(points).toHaveLength(2);
    expect(points[1]?.lonLat[0]).toBeCloseTo(11.5756, 4);
  });
});

describe('rejections', () => {
  it('rejects nothing that is not a point', () => {
    for (const text of ['', 'hello', '12', 'Berlin', '47.3,', 'https://example.com/x']) {
      expect(parsePoint(text), text).toBeUndefined();
    }
  });

  it('rejects coordinates outside the globe', () => {
    expect(parsePoint('95, 200')).toBeUndefined();
    expect(parsePoint('-91, 10')).toBeUndefined();
  });

  it('rejects a link that carries no coordinate', () => {
    expect(parsePoint('https://www.google.com/maps/place/Berlin')).toBeUndefined();
  });
});
