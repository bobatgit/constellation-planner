import { describe, expect, it } from 'vitest';
import { findCountries, foldName } from './RegionPicker';

/**
 * The region picker reads its list from the Natural Earth index (D23), so these
 * tests check matching behaviour, not the table itself.
 */

describe('name folding', () => {
  it('removes accents and case', () => {
    expect(foldName('CÔTE')).toBe('cote');
    expect(foldName('Åland')).toBe('aland');
  });
});

describe('country matching', () => {
  it('returns nothing for an empty query', () => {
    expect(findCountries('')).toEqual([]);
    expect(findCountries('   ')).toEqual([]);
  });

  it('puts the country that starts with the query first', () => {
    const results = findCountries('switz');
    expect(results[0]?.code).toBe('CHE');
  });

  it('matches mid-name without accents', () => {
    const results = findCountries('ivoire');
    expect(results.some((country) => country.code === 'CIV')).toBe(true);
  });

  it('respects the limit', () => {
    expect(findCountries('a', 3)).toHaveLength(3);
  });

  it('is case and accent insensitive', () => {
    expect(findCountries('SWITZERLAND')[0]?.code).toBe('CHE');
  });
});
