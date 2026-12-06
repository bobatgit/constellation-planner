/**
 * Short-link expansion, PRD sections 9.2 and 13.3.
 *
 * Only the two Google short-link forms are accepted, every hop is checked
 * against the allow-list, private addresses are refused, and the whole
 * expansion is capped in hops and in time. Nothing is stored or logged.
 */

/** Hosts a short link may start from. */
const SHORT_HOSTS = ['maps.app.goo.gl', 'goo.gl'];

/** Hosts a hop may land on before the expansion stops. */
const MAP_HOSTS = ['google.com', 'www.google.com', 'maps.google.com', 'maps.app.goo.gl', 'goo.gl'];

/** Most hops, PRD section 9.2. */
export const MAX_REDIRECTS = 3;

/** Time allowed for the whole expansion, PRD section 9.2. */
export const TIMEOUT_MS = 5000;

/** What an expansion produced. */
export interface ExpandResult {
  /** Final URL, present only when the expansion succeeded. */
  url?: string;
  /** Why it failed, named for the UI. */
  problem?: 'not-allowed' | 'private-address' | 'too-many-redirects' | 'timeout' | 'network';
  /** Hop count reached, for the error message. */
  hops: number;
}

/**
 * True for an address that must never be fetched, PRD section 13.3.
 * @param hostname host name or literal address
 * @returns true when the address is private, loopback or local
 */
export function isPrivateAddress(hostname: string): boolean {
  const host = hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (host === 'localhost' || host.endsWith('.localhost') || host.endsWith('.local') || host.endsWith('.internal')) {
    return true;
  }
  if (host === '::1' || host === '::' || host.startsWith('fe80:') || host.startsWith('fc') || host.startsWith('fd')) {
    return true;
  }
  // An IPv4 address hidden inside IPv6 must be judged as that IPv4 address.
  const mapped = /^::(?:ffff:)?(\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3})$/.exec(host);
  if (mapped !== null) {
    return isPrivateAddress(mapped[1] as string);
  }
  const ipv4 = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(host);
  if (ipv4 === null) {
    return false;
  }
  const octets = ipv4.slice(1, 5).map(Number);
  const [a, b] = octets as [number, number, number, number];
  if (a === 10 || a === 127 || a === 0) {
    return true;
  }
  if (a === 169 && b === 254) {
    return true;
  }
  if (a === 172 && b >= 16 && b <= 31) {
    return true;
  }
  if (a === 192 && b === 168) {
    return true;
  }
  return false;
}

/**
 * True when a URL may start an expansion.
 * @param url candidate URL
 * @returns true when it is one of the two accepted forms
 */
export function isAllowedShortLink(url: URL): boolean {
  // HTTPS only: an http short link would be readable and modifiable in transit.
  if (url.protocol !== 'https:') {
    return false;
  }
  const host = url.hostname.toLowerCase();
  if (!SHORT_HOSTS.includes(host)) {
    return false;
  }
  if (host === 'goo.gl' && !url.pathname.startsWith('/maps')) {
    return false;
  }
  return true;
}

/**
 * True when a hop may be followed.
 * @param url candidate URL
 * @returns true when the host is on the map allow-list
 */
function isAllowedHop(url: URL): boolean {
  // A hop may not downgrade the chain to plain HTTP.
  if (url.protocol !== 'https:') {
    return false;
  }
  const host = url.hostname.toLowerCase();
  if (isPrivateAddress(host)) {
    return false;
  }
  return MAP_HOSTS.some((allowed) => host === allowed || host.endsWith(`.${allowed}`));
}

/**
 * Expand a short link, following redirects by hand so every hop is checked.
 * @param text the pasted link
 * @param fetchImpl fetch implementation, injected by tests
 * @returns the final URL or a named problem
 */
export async function expandShortLink(text: string, fetchImpl: typeof fetch = globalThis.fetch): Promise<ExpandResult> {
  let current: URL;
  try {
    current = new URL(text.trim());
  } catch {
    return { problem: 'not-allowed', hops: 0 };
  }
  if (!isAllowedShortLink(current)) {
    return { problem: 'not-allowed', hops: 0 };
  }

  const controller = new AbortController();
  const timer = setTimeout(() => {
    controller.abort();
  }, TIMEOUT_MS);

  try {
    for (let hop = 0; hop <= MAX_REDIRECTS; hop += 1) {
      if (!isAllowedHop(current)) {
        return { problem: isPrivateAddress(current.hostname) ? 'private-address' : 'not-allowed', hops: hop };
      }
      const response = await fetchImpl(current.href, {
        method: 'GET',
        redirect: 'manual',
        signal: controller.signal,
      });
      const location = response.headers.get('location');
      if (location !== null) {
        // Release the socket before the next hop.
        await response.body?.cancel();
      }
      if (layerIsFinal(response, location)) {
        return { url: current.href, hops: hop };
      }
      const next = new URL(location as string, current);
      if (isPrivateAddress(next.hostname)) {
        return { problem: 'private-address', hops: hop + 1 };
      }
      current = next;
      if (hop === MAX_REDIRECTS) {
        return { problem: 'too-many-redirects', hops: hop + 1 };
      }
    }
    return { problem: 'too-many-redirects', hops: MAX_REDIRECTS + 1 };
  } catch (error) {
    const aborted = error instanceof Error && error.name === 'AbortError';
    return { problem: aborted ? 'timeout' : 'network', hops: 0 };
  } finally {
    clearTimeout(timer);
  }
}

/**
 * True when a response ends the chain.
 * @param response the fetch response
 * @param location its Location header, if any
 * @returns true when there is nothing more to follow
 */
function layerIsFinal(response: Response, location: string | null): boolean {
  return response.status < 300 || response.status >= 400 || location === null;
}
