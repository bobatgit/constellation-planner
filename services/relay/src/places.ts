import { DatabaseSync } from 'node:sqlite';

/**
 * Place search, PRD sections 9.2 and 10.3.
 *
 * The index is a SQLite FTS5 table built by tools/generators/places/build_index.py.
 * Searching folds accents and case, and matches every term as a prefix, so
 * "Münch", "Munch" and "慕尼黑" all reach the same place.
 */

/** One search hit. */
export interface Place {
  name: string;
  country: string;
  lat: number;
  lon: number;
}

/** A search result set with the folded query, which the UI logs nowhere. */
export interface PlaceSearchResult {
  places: Place[];
}

/** A queryable index. */
export interface PlaceIndex {
  search: (query: string, limit?: number) => Place[];
  close: () => void;
}

/**
 * Fold a string for matching: compatibility-normalised, accents removed,
 * lower case.
 * @param text input text
 * @returns the folded text
 */
export function fold(text: string): string {
  return text
    .normalize('NFKD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .trim();
}

/**
 * Build an FTS5 MATCH expression from user input.
 *
 * Each term is quoted, which neutralises FTS5 syntax, then marked as a prefix.
 * @param query raw user input
 * @returns the MATCH expression, or undefined when there is nothing to search
 */
export function buildMatch(query: string): string | undefined {
  const terms = fold(query)
    .split(/\s+/)
    .filter((term) => term !== '')
    .map((term) => `"${term.replace(/"/g, '""')}"*`);
  return terms.length === 0 ? undefined : terms.join(' AND ');
}

/**
 * Open an index file, failing loudly when it is missing.
 * @param file absolute path to the SQLite index
 * @returns the index
 */
export function openPlaceIndex(file: string): PlaceIndex {
  const database = new DatabaseSync(file, { readOnly: true });
  const statement = database.prepare(
    `SELECT p.place_id AS placeId, p.name AS name, p.lang AS lang, p.country AS country,
            p.lat AS lat, p.lon AS lon, p.rowid AS rowid
       FROM places_fts f
       JOIN places p ON p.id = f.rowid
      WHERE places_fts MATCH ?
      ORDER BY bm25(places_fts), p.population DESC
      LIMIT 200`,
  );

  /** Local names beat English names, which beat other variants. */
  const preferred = database.prepare(
    `SELECT name, country, lat, lon
       FROM places
      WHERE place_id = ?
      ORDER BY CASE lang WHEN 'local' THEN 0 WHEN 'en' THEN 1 ELSE 2 END, id
      LIMIT 1`,
  );

  return {
    search: (query, limit = 10) => {
      const match = buildMatch(query);
      if (match === undefined) {
        return [];
      }
      const rows = statement.all(match) as unknown as Array<{
        placeId: number;
      }>;
      // One result per place, named the way its own locale names it, so
      // "MUNICH" answers "München" (PRD section 9.2).
      const seen = new Set<number>();
      const places: Place[] = [];
      for (const row of rows) {
        if (seen.has(row.placeId)) {
          continue;
        }
        seen.add(row.placeId);
        const [best] = preferred.all(row.placeId) as unknown as Place[];
        if (best !== undefined) {
          places.push(best);
        }
        if (places.length === limit) {
          break;
        }
      }
      return places;
    },
    close: () => {
      database.close();
    },
  };
}
