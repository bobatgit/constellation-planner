import { describe, expect, it } from 'vitest';
import { buildMapStyle } from './style';

describe('map style', () => {
  it('takes the deepest zoom from the archive it was given, not from a constant', () => {
    const shallow = buildMapStyle('http://host/maps/world.pmtiles', 5);
    const deep = buildMapStyle('http://host/maps/world.pmtiles', 12);
    expect((shallow.sources.protomaps as { maxzoom?: number }).maxzoom).toBe(5);
    expect((deep.sources.protomaps as { maxzoom?: number }).maxzoom).toBe(12);
  });

  it('points the source at the local archive and keeps attribution on every layer set', () => {
    const style = buildMapStyle('http://host/maps/world.pmtiles', 5);
    expect((style.sources.protomaps as { url?: string }).url).toBe('pmtiles://http://host/maps/world.pmtiles');
    expect((style.sources.protomaps as { attribution?: string }).attribution).toContain('OpenStreetMap');
  });
});
