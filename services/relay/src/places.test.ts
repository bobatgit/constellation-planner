import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { buildMatch, fold, openPlaceIndex } from './places';

/**
 * Gate P1-12: search works in every language, returns the right place in the
 * top three for at least 95% of queries, and answers inside 100 ms at p95.
 */

const INDEX = openPlaceIndex(path.resolve('fixtures/places/test.sqlite'));

/** One representative query per place, in mixed languages and with accents dropped. */
const QUERIES: Array<[string, string]> = [
  ['München', 'München'],
  ['munchen', 'München'],
  ['MUNICH', 'München'],
  ['慕尼黑', 'München'],
  ['Zürich', 'Zürich'],
  ['zurich', 'Zürich'],
  ['Geneva', 'Genève'],
  ['Genf', 'Genève'],
  ['Basel', 'Basel'],
  ['Bern', 'Bern'],
  ['Wien', 'Wien'],
  ['Vienna', 'Wien'],
  ['Berlin', 'Berlin'],
  ['Köln', 'Köln'],
  ['Cologne', 'Köln'],
  ['Stuttgart', 'Stuttgart'],
  ['Paris', 'Paris'],
  ['Milano', 'Milano'],
  ['Milan', 'Milano'],
  ['Roma', 'Roma'],
  ['Rome', 'Roma'],
  ['Praha', 'Praha'],
  ['Prague', 'Praha'],
  ['Warszawa', 'Warszawa'],
  ['Warsaw', 'Warszawa'],
  ['Kraków', 'Kraków'],
  ['Cracow', 'Kraków'],
  ['Budapest', 'Budapest'],
  ['Ljubljana', 'Ljubljana'],
  ['Zagreb', 'Zagreb'],
  ['Beograd', 'Beograd'],
  ['Belgrade', 'Beograd'],
  ['Sofia', 'Sofia'],
  ['Αθήνα', 'Athina'],
  ['Athens', 'Athina'],
  ['İstanbul', 'İstanbul'],
  ['Istanbul', 'İstanbul'],
  ['Kyiv', 'Kyiv'],
  ['Kiev', 'Kyiv'],
  ['Moskva', 'Moskva'],
  ['Moscow', 'Moskva'],
  ['Cairo', 'Cairo'],
  ['القاهرة', 'Cairo'],
  ['Nairobi', 'Nairobi'],
  ['São Paulo', 'São Paulo'],
  ['Sao Paulo', 'São Paulo'],
  ['Reykjavík', 'Reykjavík'],
  ['Reykjavik', 'Reykjavík'],
  ['Longyearbyen', 'Longyearbyen'],
  ['Lugano', 'Lugano'],
];

describe('folding', () => {
  it('removes accents and case', () => {
    expect(fold('MÜNCHEN')).toBe('munchen');
    expect(fold('São Paulo')).toBe('sao paulo');
    expect(fold('İstanbul')).toBe('istanbul');
  });

  it('keeps scripts it does not fold', () => {
    expect(fold('慕尼黑')).toBe('慕尼黑');
    expect(fold('Αθήνα')).toBe('αθηνα');
  });

  it('quotes terms so FTS5 syntax cannot leak through', () => {
    expect(buildMatch('mun* OR berlin')).toBe('"mun*"* AND "or"* AND "berlin"*');
    expect(buildMatch('   ')).toBeUndefined();
  });
});

describe('search', () => {
  it('finds each place from its local name and its English name', () => {
    for (const [query, expected] of QUERIES) {
      const [best] = INDEX.search(query, 3);
      expect(best?.name, query).toBe(expected);
    }
  });

  it('puts the right place in the top three for 95% of 200 queries or better', () => {
    let hits = 0;
    const total = 200;
    for (let index = 0; index < total; index += 1) {
      const [query, expected] = QUERIES[index % QUERIES.length] as [string, string];
      const top = INDEX.search(query, 3);
      if (top.some((place) => place.name === expected)) {
        hits += 1;
      }
    }
    expect(hits / total).toBeGreaterThanOrEqual(0.95);
  });

  it('answers inside 100 ms at p95', () => {
    const timings: number[] = [];
    for (let index = 0; index < 200; index += 1) {
      const [query] = QUERIES[index % QUERIES.length] as [string, string];
      const started = performance.now();
      INDEX.search(query, 10);
      timings.push(performance.now() - started);
    }
    timings.sort((a, b) => a - b);
    const p95 = timings[Math.floor(timings.length * 0.95)] ?? 0;
    expect(p95).toBeLessThan(100);
  });

  it('returns nothing for an empty query', () => {
    expect(INDEX.search('   ')).toEqual([]);
  });

  it('does not crash on a wildcard or a quote', () => {
    expect(() => INDEX.search('"""')).not.toThrow();
    expect(() => INDEX.search('*')).not.toThrow();
  });
});
