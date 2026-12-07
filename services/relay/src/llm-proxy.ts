/**
 * The LLM proxy, PRD section 8.1, work package W7.2, decisions D51 and D17.
 *
 * The relay forwards a request to a provider the *server* is configured for, with the key the
 * caller supplied. The client cannot choose a destination, the key is never stored, and it is
 * never echoed or logged: the route's whole purpose is to keep a user's key off the browser's
 * network tab for third-party hosts, so a mistake here is the one that matters.
 */

import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';

/** Where one provider lives and how it wants its key. */
export interface ProviderEndpoint {
  /** Upstream base URL, without a trailing slash. */
  baseUrl: string;
  /** How to present the key upstream. */
  auth: 'bearer' | 'x-api-key';
  /** Extra headers the provider requires, such as an API version. */
  headers?: Record<string, string>;
}

/** What the proxy route needs. */
export interface LlmProxyConfig {
  /** Known providers, keyed by the path segment. Unknown names are refused. */
  providers: Record<string, ProviderEndpoint>;
  /** Fetch to use; injected so tests need no network. */
  fetchImpl?: typeof fetch;
}

/** The header a caller supplies its own key in. */
export const KEY_HEADER = 'x-provider-key';

/**
 * Build the upstream headers for one request.
 *
 * The caller's `content-type`, `accept`, `authorization` and `x-api-key` are dropped on purpose:
 * forwarding them would let a client smuggle a second credential upstream or override the
 * header the relay sets.
 * @param endpoint the provider's endpoint
 * @param key the caller's key
 * @returns headers to send upstream
 */
export function upstreamHeaders(endpoint: ProviderEndpoint, key: string): Record<string, string> {
  const headers: Record<string, string> = {
    'content-type': 'application/json',
    accept: 'text/event-stream, application/json',
    ...endpoint.headers,
  };
  if (endpoint.auth === 'bearer') {
    headers['authorization'] = `Bearer ${key}`;
  } else {
    headers['x-api-key'] = key;
  }
  return headers;
}

/**
 * Register the proxy route.
 * @param app the Fastify instance
 * @param config the provider map and fetch
 */
export function registerLlmProxy(app: FastifyInstance, config: LlmProxyConfig): void {
  const fetchImpl = config.fetchImpl ?? fetch;

  app.post('/api/llm/:provider/:model', async (request: FastifyRequest, reply: FastifyReply) => {
    const params = request.params as { provider?: string; model?: string };
    const providerName = params.provider;
    // The provider name came from the client, so it is reported only as "unknown" rather than
    // echoed back into a response a page could read.
    if (providerName === undefined || params.model === undefined) {
      return reply.code(404).send({ error: 'unknown provider' });
    }
    // A plain object lookup would answer for `toString` or `__proto__`, which a client can put in the
    // path. Only an own property is a provider.
    const endpoint = Object.hasOwn(config.providers, providerName) ? config.providers[providerName] : undefined;
    if (endpoint === undefined) {
      return reply.code(404).send({ error: 'unknown provider' });
    }

    const key = request.headers[KEY_HEADER];
    if (typeof key !== 'string' || key.trim() === '') {
      return reply.code(401).send({ error: `a ${KEY_HEADER} header is required` });
    }

    const body = typeof request.body === 'string' ? request.body : JSON.stringify(request.body ?? {});
    let upstream: Response;
    try {
      upstream = await fetchImpl(
        `${endpoint.baseUrl.replace(/\/$/, '')}${pathForProvider(providerName)}`,
        {
          method: 'POST',
          headers: upstreamHeaders(endpoint, key),
          body,
          signal: AbortSignal.timeout(120_000),
        },
      );
    } catch (error) {
      // The message can carry a URL but never the key: the key is in a header we did not echo.
      request.log.warn({ provider: providerName }, 'upstream request failed');
      return reply.code(502).send({
        error: 'upstream request failed',
        detail: error instanceof Error ? error.name : 'unknown',
      });
    }

    void reply.code(upstream.status);
    void reply.header('content-type', upstream.headers.get('content-type') ?? 'application/json');
    // Streaming responses must not be buffered or cached by anything between here and the client.
    void reply.header('cache-control', 'no-store');
    if (upstream.body === null) {
      return reply.send('');
    }
    return reply.send(upstream.body);
  });
}

/**
 * The upstream path for a provider.
 *
 * The model travels in the request body, not the path, so only the family decides the route.
 * Anything outside the two families the app ships is a configuration error rather than something
 * to guess at.
 * @param provider provider name
 * @returns the path appended to the provider's base URL
 */
export function pathForProvider(provider: string): string {
  if (provider === 'anthropic') {
    return '/messages';
  }
  // Everything else is OpenAI-shaped: hosted OpenAI and the compatible servers.
  return '/chat/completions';
}
