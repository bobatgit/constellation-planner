import { describe, expect, it } from 'vitest';
import { MAX_REDIRECTS, expandShortLink, isAllowedShortLink, isPrivateAddress } from './shortlink';

/**
 * Gate P1-11: the allow-list, the private-address refusal and the redirect cap
 * all hold, with mocked redirects so the test never touches the network.
 */

type Hop = { status: number; location?: string };

/**
 * Build a fetch stub that walks a scripted chain of hops.
 * @param hops responses in order
 * @returns a fetch implementation and a record of the URLs requested
 */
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

describe('allow-list', () => {
  it('accepts the two Google short-link forms', () => {
    expect(isAllowedShortLink(new URL('https://maps.app.goo.gl/abc123'))).toBe(true);
    expect(isAllowedShortLink(new URL('https://goo.gl/maps/abc123'))).toBe(true);
  });

  it('refuses everything else', () => {
    for (const url of [
      'https://goo.gl/other/abc123',
      'https://bit.ly/abc',
      'https://example.com/maps/abc',
      'http://maps.app.goo.gl/abc',
    ]) {
      expect(isAllowedShortLink(new URL(url)), url).toBe(false);
    }
  });
});

describe('private addresses', () => {
  it('refuses loopback, link-local, private ranges and local names', () => {
    for (const host of ['127.0.0.1', 'localhost', '10.1.2.3', '172.16.0.1', '192.168.0.1', '169.254.1.1', '::1', 'printer.local', 'service.internal']) {
      expect(isPrivateAddress(host), host).toBe(true);
    }
  });

  it('allows public addresses', () => {
    for (const host of ['www.google.com', '8.8.8.8', 'maps.app.goo.gl', '172.32.0.1']) {
      expect(isPrivateAddress(host), host).toBe(false);
    }
  });
});

describe('expansion', () => {
  it('follows one redirect to the final map URL', async () => {
    const { fetchImpl, requested } = scriptedFetch([
      { status: 302, location: 'https://www.google.com/maps/@47.3769,8.5417,14z' },
      { status: 200 },
    ]);
    const result = await expandShortLink('https://maps.app.goo.gl/abc123', fetchImpl);
    expect(result.problem).toBeUndefined();
    expect(result.url).toContain('47.3769');
    expect(result.hops).toBe(1);
    expect(requested).toHaveLength(2);
  });

  it('refuses a link that is not on the allow-list', async () => {
    const { fetchImpl, requested } = scriptedFetch([{ status: 200 }]);
    const result = await expandShortLink('https://bit.ly/abc', fetchImpl);
    expect(result.problem).toBe('not-allowed');
    expect(requested).toHaveLength(0);
  });

  it('stops when a hop points at a private address', async () => {
    const { fetchImpl } = scriptedFetch([{ status: 302, location: 'http://192.168.0.10/admin' }]);
    const result = await expandShortLink('https://maps.app.goo.gl/abc', fetchImpl);
    expect(result.problem).toBe('private-address');
  });

  it('stops when a hop lands on a host outside the allow-list', async () => {
    const { fetchImpl } = scriptedFetch([{ status: 302, location: 'https://evil.example/x' }]);
    const result = await expandShortLink('https://maps.app.goo.gl/abc', fetchImpl);
    expect(result.problem).toBe('not-allowed');
  });

  it('gives up after the redirect cap', async () => {
    const { fetchImpl, requested } = scriptedFetch([
      { status: 302, location: 'https://www.google.com/maps/a' },
      { status: 302, location: 'https://www.google.com/maps/b' },
      { status: 302, location: 'https://www.google.com/maps/c' },
      { status: 302, location: 'https://www.google.com/maps/d' },
      { status: 302, location: 'https://www.google.com/maps/e' },
    ]);
    const result = await expandShortLink('https://maps.app.goo.gl/abc', fetchImpl);
    expect(result.problem).toBe('too-many-redirects');
    expect(requested.length).toBeLessThanOrEqual(MAX_REDIRECTS + 1);
  });

  it('reports a timeout rather than hanging', async () => {
    const fetchImpl = ((_url: string, init?: RequestInit) =>
      new Promise((_resolve, reject) => {
        init?.signal?.addEventListener('abort', () => {
          const error = new Error('aborted');
          error.name = 'AbortError';
          reject(error);
        });
      })) as unknown as typeof fetch;
    const result = await expandShortLink('https://maps.app.goo.gl/slow', fetchImpl);
    expect(result.problem).toBe('timeout');
  });

  it('reports a network failure', async () => {
    const fetchImpl = (() => Promise.reject(new Error('ENOTFOUND'))) as unknown as typeof fetch;
    const result = await expandShortLink('https://maps.app.goo.gl/down', fetchImpl);
    expect(result.problem).toBe('network');
  });
});
