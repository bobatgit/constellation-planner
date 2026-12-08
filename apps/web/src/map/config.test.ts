import { describe, expect, it } from 'vitest';
import { assertMapAsset, resolveMapUrl } from './config';

type Fetcher = typeof fetch;

const responding = (status: number): Fetcher =>
  () => Promise.resolve(new Response('', { status }));

describe('map asset configuration', () => {
  it('resolves a relative path against the origin', () => {
    expect(resolveMapUrl('/maps/world-z5.pmtiles', 'http://127.0.0.1:4173')).toBe(
      'http://127.0.0.1:4173/maps/world-z5.pmtiles',
    );
  });

  it('throws with the resolved URL when the file is a 404', async () => {
    await expect(assertMapAsset('http://host/maps/x.pmtiles', responding(404))).rejects.toThrow(
      'Map file missing at http://host/maps/x.pmtiles (HTTP 404)',
    );
  });

  it('throws with the resolved URL when the request fails', async () => {
    const failing = (() => Promise.reject(new Error('ECONNREFUSED'))) as unknown as Fetcher;
    await expect(assertMapAsset('http://host/maps/x.pmtiles', failing)).rejects.toThrow(
      'Map file unreachable at http://host/maps/x.pmtiles',
    );
  });

  it('passes when the file is served', async () => {
    await expect(assertMapAsset('http://host/maps/x.pmtiles', responding(200))).resolves.toBeUndefined();
  });
});
