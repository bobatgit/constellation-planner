import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import fastifyStatic from '@fastify/static';
import Fastify, { type FastifyInstance } from 'fastify';
import { openPlaceIndex } from './places.ts';
import { registerLlmProxy, type ProviderEndpoint } from './llm-proxy.ts';
import { createRateLimiter, isOriginAllowed, parseAllowedOrigins } from './policy.ts';
import { expandShortLink } from './shortlink.ts';

/**
 * Stateless Node service, PRD sections 10.1 and 10.4.
 *
 * Phase 0 serves the health endpoint and static files with HTTP range support,
 * which PMTiles needs. The AI relay and the short-link expander arrive in
 * Phase 7: nothing here stores or logs a request body.
 */

/** One static mount. */
export interface StaticMount {
  root: string;
  prefix: string;
  /** True when the folder may legitimately be absent, such as a missing data set. */
  optional?: boolean;
}

/** Service configuration. */
export interface RelayConfig {
  staticMounts?: StaticMount[];
  version?: string;
  /** SQLite place index; defaults to PLACES_INDEX or data/places.sqlite. */
  placesFile?: string;
  /** Fetch used by the short-link route, injected by tests. */
  expandFetch?: typeof fetch;
  /** Origins allowed to call the API; defaults to `RELAY_ALLOWED_ORIGINS`. */
  allowedOrigins?: string[];
  /** Fixed-window limit per client; defaults to 60 requests a minute. */
  rateLimit?: { limit: number; windowMs: number };
  /** LLM providers the proxy may reach; defaults to the two URLs in the environment. */
  llmProviders?: Record<string, ProviderEndpoint>;
  /** Fetch used by the proxy, injected by tests. */
  llmFetch?: typeof fetch;
}

/** Repository root resolved from this file, not from the working directory. */
const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');

/** Default mounts: the built app at the root and generated data under /data. */
function defaultMounts(): StaticMount[] {
  const mounts: StaticMount[] = [];
  const webRoot = path.resolve(process.env['WEB_ROOT'] ?? path.join(REPO_ROOT, 'apps/web/dist'));
  if (existsSync(webRoot)) {
    mounts.push({ root: webRoot, prefix: '/', optional: true });
  }
  const dataRoot = path.resolve(process.env['DATA_ROOT'] ?? path.join(REPO_ROOT, 'data'));
  if (existsSync(dataRoot)) {
    mounts.push({ root: dataRoot, prefix: '/data/', optional: true });
  }
  return mounts;
}

/**
 * Build the service without listening, so tests can inject requests.
 * @param config service configuration
 * @returns the Fastify instance
 */
export function buildServer(config: RelayConfig = {}): FastifyInstance {
  const app = Fastify({
    // Request logging stays off: PRD section 10.4 forbids bodies, keys and
    // search queries in logs, and no handler needs per-request logging.
    disableRequestLogging: true,
    logger: {
      level: process.env['LOG_LEVEL'] ?? 'info',
      // The key a caller supplies arrives in x-provider-key, so that is the header the logger must
      // redact; the other two are dropped by the proxy and never reach a log.
      redact: ['req.headers.authorization', 'req.headers["x-api-key"]', 'req.headers["x-provider-key"]'],
    },
  });

  // D51: an in-memory fixed window and a static allow-list, so the relay stores no history and
  // fails closed on an origin it was not configured for.
  const allowedOrigins = config.allowedOrigins ?? parseAllowedOrigins(process.env['RELAY_ALLOWED_ORIGINS']);
  const limiter = createRateLimiter(config.rateLimit?.limit ?? 60, config.rateLimit?.windowMs ?? 60_000);

  app.addHook('onRequest', async (request, reply) => {
    const origin = request.headers.origin;
    if (origin !== undefined) {
      // A browser sends Origin on same-origin POSTs too, and the relay serves the app itself. That
      // request is not cross-origin and must never need configuring; only a genuinely foreign origin
      // is checked against the allow-list.
      const sameOrigin = originHost(origin) === request.headers.host;
      if (!sameOrigin && !isOriginAllowed(origin, allowedOrigins)) {
        await reply.code(403).send({ error: 'origin not allowed' });
        return;
      }
      void reply.header('access-control-allow-origin', origin);
      void reply.header('vary', 'origin');
      if (request.method === 'OPTIONS') {
        void reply
          .header('access-control-allow-methods', 'GET,POST,OPTIONS')
          .header('access-control-allow-headers', 'content-type,authorization,x-api-key,x-provider-key')
          .header('access-control-max-age', '600');
        await reply.code(204).send();
        return;
      }
    }

    // The limit is for the API: a map tile or a JavaScript chunk is not a request a client makes
    // as a choice, and a 429 on one is a broken page rather than a throttled caller.
    if (!request.url.startsWith('/api/')) {
      return;
    }
    const decision = limiter.take(request.ip, Date.now());
    void reply.header('x-ratelimit-remaining', String(decision.remaining));
    if (!decision.allowed) {
      void reply.header('retry-after', String(decision.retryAfterS));
      await reply.code(429).send({ error: 'rate limited' });
    }
  });

  const version = config.version ?? '0.0.0';

  app.get('/healthz', () => ({
    status: 'ok',
    version,
    uptime: Math.round(process.uptime()),
  }));

  const mounts = config.staticMounts ?? defaultMounts();
  mounts.forEach((mount, index) => {
    if (!existsSync(mount.root)) {
      if (mount.optional !== true) {
        throw new Error(`Static mount root missing at ${path.resolve(mount.root)} (prefix ${mount.prefix})`);
      }
      return;
    }
    app.register(fastifyStatic, {
      root: mount.root,
      prefix: mount.prefix,
      // send honours Range requests by default, which PMTiles depends on.
      acceptRanges: true,
      decorateReply: index === 0,
    });
  });

  // The LLM proxy, PRD 8.1 and D51. It exists only when a provider is configured, so a
  // deployment without keys cannot accidentally offer a route that forwards nothing.
  const llmProviders = config.llmProviders ?? providersFromEnvironment();
  if (Object.keys(llmProviders).length > 0) {
    registerLlmProxy(app, { providers: llmProviders, ...(config.llmFetch === undefined ? {} : { fetchImpl: config.llmFetch }) });
  }

  // Place search, PRD sections 9.2 and 10.3. The index never leaves the
  // server and a query is never logged, because PRD section 10.4 forbids it.
  const placesFile = config.placesFile ?? process.env['PLACES_INDEX'] ?? path.join(REPO_ROOT, 'data/places.sqlite');
  if (!existsSync(placesFile)) {
    app.get('/api/places', async (_request, reply) =>
      reply.code(503).send({
        error: 'place index not configured',
        detail: `No index at ${path.resolve(placesFile)}. Run the place data job in docs/runbook-data-jobs.md.`,
      }),
    );
  } else {
    const index = openPlaceIndex(path.resolve(placesFile));
    app.addHook('onClose', () => {
      index.close();
    });
    app.get('/api/places', (request) => {
      const query = request.query as { q?: string; limit?: string };
      const limit = Math.min(20, Math.max(1, Number(query.limit ?? '10') || 10));
      return { places: index.search(query.q ?? '', limit) };
    });
  }

  // Short-link expansion, PRD sections 9.2 and 13.3: two Google forms only,
  // three hops, five seconds, private addresses refused, nothing logged.
  app.get('/api/expand', async (request, reply) => {
    const query = request.query as { url?: string };
    if (query.url === undefined || query.url.trim() === '') {
      return reply.code(400).send({ problem: 'missing-url' });
    }
    const result = await expandShortLink(query.url, config.expandFetch);
    if (result.url === undefined) {
      return reply.code(400).send({ problem: result.problem, hops: result.hops });
    }
    return { url: result.url, hops: result.hops };
  });

  return app;
}

/**
 * Start the service when this file is the entry point.
 * @returns nothing
 */
async function main(): Promise<void> {
  const port = Number(process.env['PORT'] ?? 8080);
  const host = process.env['HOST'] ?? '0.0.0.0';
  const app = buildServer();
  const shutdown = (): void => {
    app.close().then(
      () => process.exit(0),
      (error: unknown) => {
        app.log.error(error);
        process.exit(1);
      },
    );
  };
  process.on('SIGTERM', shutdown);
  process.on('SIGINT', shutdown);

  try {
    await app.listen({ port, host });
  } catch (error) {
    app.log.error(error);
    process.exit(1);
  }
}

const entry = process.argv[1];
if (entry !== undefined && import.meta.url === pathToFileURL(entry).href) {
  await main();
}


/**
 * Providers named by the environment.
 *
 * Only a URL is read from configuration: the key always comes from the caller, so the relay holds
 * none of its own and cannot spend someone else's quota.
 * @returns the configured providers
 */
function providersFromEnvironment(): Record<string, ProviderEndpoint> {
  const providers: Record<string, ProviderEndpoint> = {};
  const openai = process.env['RELAY_LLM_OPENAI_URL'];
  if (openai !== undefined && openai !== '') {
    providers['openai'] = { baseUrl: openai, auth: 'bearer' };
  }
  const anthropic = process.env['RELAY_LLM_ANTHROPIC_URL'];
  if (anthropic !== undefined && anthropic !== '') {
    providers['anthropic'] = { baseUrl: anthropic, auth: 'x-api-key', headers: { 'anthropic-version': '2023-06-01' } };
  }
  return providers;
}


/**
 * The host part of an origin header.
 * @param origin the Origin header
 * @returns its host and port, or an empty string when it is not a URL
 */
function originHost(origin: string): string {
  try {
    return new URL(origin).host;
  } catch {
    return '';
  }
}
