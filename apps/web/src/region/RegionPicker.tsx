import { useMemo, useState } from 'react';
import { useProject } from '../state/provider';
import countries from './countries.json';
import './region.css';

/**
 * Region picker, PRD sections 2.1 and 9.2.
 *
 * A region target names a country or territory by code; the polygons that go
 * with the code arrive with the boundary table in Phase 2 (D23, D62). The list
 * comes from Natural Earth, not from a hand-typed table.
 */

/** One country or territory. */
export interface Country {
  code: string;
  name: string;
  nameEn: string;
}

const ALL = countries as Country[];

/**
 * Fold a name for matching: accents removed, lower case.
 * @param text input text
 * @returns the folded text
 */
export function foldName(text: string): string {
  return text
    .normalize('NFKD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .trim();
}

/**
 * Countries whose name contains the query.
 * @param query user input
 * @param limit how many to return
 * @returns matching countries, prefix matches first
 */
export function findCountries(query: string, limit = 8): Country[] {
  const folded = foldName(query);
  if (folded === '') {
    return [];
  }
  const starts: Country[] = [];
  const contains: Country[] = [];
  for (const country of ALL) {
    // Both names are searchable: a user may type the local or the English one.
    const primary = foldName(country.nameEn);
    const local = foldName(country.name);
    if (primary.startsWith(folded) || local.startsWith(folded)) {
      starts.push(country);
    } else if (primary.includes(folded) || local.includes(folded)) {
      contains.push(country);
    }
  }
  return [...starts, ...contains].slice(0, limit);
}

/**
 * The region picker.
 * @returns the picker
 */
export function RegionPicker() {
  const addTarget = useProject((state) => state.addTarget);
  const [query, setQuery] = useState('');
  const matches = useMemo(() => findCountries(query), [query]);

  return (
    <section className="region" aria-labelledby="region-heading" data-testid="region-picker">
      <h3 className="region__heading" id="region-heading">
        Add a region
      </h3>
      <input
        className="region__input"
        type="search"
        aria-label="Search countries and territories"
        placeholder="Country or territory"
        data-testid="region-input"
        value={query}
        onChange={(event) => setQuery(event.target.value)}
      />
      {matches.length === 0 ? null : (
        <ul className="region__results" data-testid="region-results">
          {matches.map((country) => (
            <li key={country.code}>
              <button
                type="button"
                className="region__result"
                onClick={() => {
                  addTarget({
                    id: `r-${country.code}-${Date.now().toString(36)}`,
                    name: country.nameEn,
                    kind: 'region',
                    regionCode: country.code,
                    priority: 'must',
                  });
                  setQuery('');
                }}
              >
                {country.nameEn}
                <span className="region__code">{country.code}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
