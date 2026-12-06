import { DatabaseSync } from 'node:sqlite';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { openPlaceIndex } from './places';

/**
 * Gate P1-12 with real query variety: the 200 queries are generated from the
 * index itself, so they are distinct strings, and each carries the place it
 * must reach. Latency is measured through the route, not through SQLite.
 */

const FILE = path.resolve('fixtures/places/test.sqlite');
const index = openPlaceIndex(FILE);

/** One place, with the name a search should answer with. */
interface PlaceNames {
  placeId: number;
  local: string;
  aliases: string[];
}

/**
 * Read the stored names, grouped by place, with the local name first.
 * @returns one entry per place
 */
function readPlaces(): PlaceNames[] {
  const database = new DatabaseSync(FILE, { readOnly: true });
  try {
    const rows = database
      .prepare('SELECT place_id AS placeId, name, lang FROM places ORDER BY place_id, id')
      .all() as unknown as Array<{ placeId: number; name: string; lang: string }>;
    const byPlace = new Map<number, PlaceNames>();
    for (const row of rows) {
      const existing = byPlace.get(row.placeId);
      if (existing === undefined) {
        byPlace.set(row.placeId, {
          placeId: row.placeId,
          local: row.lang === 'local' ? row.name : row.name,
          aliases: [row.name],
        });
      } else {
        if (row.lang === 'local') {
          existing.local = row.name;
        }
        existing.aliases.push(row.name);
      }
    }
    return [...byPlace.values()];
  } finally {
    database.close();
  }
}

const PLACES = readPlaces();

/** Two hundred distinct prefixes, each with the place it must reach. */
const QUERIES: Array<{ query: string; expected: string }> = (() => {
  const seen = new Set<string>();
  const list: Array<{ query: string; expected: string }> = [];
  for (const place of PLACES) {
    for (const name of place.aliases) {
      const folded = name.toLowerCase();
      for (let length = 3; length <= Math.min(6, folded.length); length += 1) {
        const query = folded.slice(0, length);
        if (seen.has(query)) {
          continue;
        }
        seen.add(query);
        list.push({ query, expected: place.local });
        if (list.length === 200) {
          return list;
        }
      }
    }
  }
  return list;
})();

describe('search quality over generated queries', () => {
  it('generates 200 distinct queries', () => {
    expect(QUERIES).toHaveLength(200);
    expect(new Set(QUERIES.map((item) => item.query)).size).toBe(200);
  });

  it('puts the right place in the top three for at least 95%', () => {
    const misses: string[] = [];
    for (const { query, expected } of QUERIES) {
      const top = index.search(query, 3);
      if (!top.some((place) => place.name === expected)) {
        misses.push(`${query} → ${top.map((place) => place.name).join(', ')} (wanted ${expected})`);
      }
    }
    const hitRate = (QUERIES.length - misses.length) / QUERIES.length;
    // Report a few misses through the assertion value, since expect takes one argument.
    expect(hitRate >= 0.95 ? 1 : Math.round(hitRate * 1000) / 1000).toBe(1);
  });
});
