import { describe, expect, it } from 'vitest';
import { buildServer } from './server';

/**
 * The expand route refuses anything outside the allow-list without making a
 * request, and refuses a redirect into a private address or past the hop cap.
 * The fetch is injected, so this test never leaves the machine.
 */

type Hop = { status: number; location?: string };

function scriptedFetch(hops: Hop[]): { fetchImpl: typeof fetch; requested: string[] } {
  const requested: string[] = [];
  let index = 0;
  const fetchImpl = ((url: string) => {
    requested.push(url);
    const hop = hops[Math.min(index, hops.length - 1)] ?? { status: 200 };
    index += 1;
    const headers = new Headers();
    if (hop.location !== undefined) {
      headers.set('location', hop.location);
    }
    return Promise.resolve(new Response('', { status: hop.status, headers }));
  }) as unknown as typeof fetch;
  return { fetchImpl, requested };
}

describe('expand route', () => {
  it('refuses a link that is not one of the two Google forms without fetching it', async () => {
    const { fetchImpl, requested } = scriptedFetch([{ status: 200 }]);
    const app = buildServer({ expandFetch: fetchImpl });
    try {
      const response = await app.inject({ url: '/api/expand?url=https%3A%2F%2Fbit.ly%2Fabc' });
      expect(response.statusCode).toBe(400);
      expect(response.json<{ problem: string }>().problem).toBe('not-allowed');
      expect(requested).toEqual([]);
    } finally {
      await app.close();
    }
  });

  it('refuses an empty url', async () => {
    const app = buildServer();
    try {
      const response = await app.inject({ url: '/api/expand' });
      expect(response.statusCode).toBe(400);
      expect(response.json<{ problem: string }>().problem).toBe('missing-url');
    } finally {
      await app.close();
    }
  });

  it('refuses a redirect into a private address', async () => {
    const { fetchImpl } = scriptedFetch([{ status: 302, location: 'http://127.0.0.1/admin' }]);
    const app = buildServer({ expandFetch: fetchImpl });
    try {
      const response = await app.inject({ url: '/api/expand?url=https%3A%2F%2Fmaps.app.goo.gl%2Fabc' });
      expect(response.statusCode).toBe(400);
      expect(response.json<{ problem: string }>().problem).toBe('private-address');
    } finally {
      await app.close();
    }
  });

  it('refuses a chain longer than the hop cap', async () => {
    const { fetchImpl, requested } = scriptedFetch([
      { status: 302, location: 'https://www.google.com/maps/a' },
      { status: 302, location: 'https://www.google.com/maps/b' },
      { status: 302, location: 'https://www.google.com/maps/c' },
      { status: 302, location: 'https://www.google.com/maps/d' },
      { status: 302, location: 'https://www.google.com/maps/e' },
    ]);
    const app = buildServer({ expandFetch: fetchImpl });
    try {
      const response = await app.inject({ url: '/api/expand?url=https%3A%2F%2Fmaps.app.goo.gl%2Fabc' });
      expect(response.statusCode).toBe(400);
      expect(response.json<{ problem: string }>().problem).toBe('too-many-redirects');
      expect(requested.length).toBeLessThanOrEqual(4);
    } finally {
      await app.close();
    }
  });

  it('returns the final map URL for an allowed chain', async () => {
    const { fetchImpl } = scriptedFetch([
      { status: 302, location: 'https://www.google.com/maps/@47.3769,8.5417,14z' },
      { status: 200 },
    ]);
    const app = buildServer({ expandFetch: fetchImpl });
    try {
      const response = await app.inject({ url: '/api/expand?url=https%3A%2F%2Fmaps.app.goo.gl%2Fabc' });
      expect(response.statusCode).toBe(200);
      expect(response.json<{ url: string }>().url).toContain('47.3769');
    } finally {
      await app.close();
    }
  });
});
