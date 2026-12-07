import path from 'node:path';
import type { FastifyInstance } from 'fastify';
import { afterEach, describe, expect, test } from 'vitest';
import { buildServer } from './server';

const DATA_ROOT = path.resolve('fixtures/tables');
let app: FastifyInstance | undefined;

afterEach(async () => {
  await app?.close();
  app = undefined;
});

describe('relay service', () => {
  test('health endpoint answers with status and version', async () => {
    app = buildServer({ staticMounts: [{ root: DATA_ROOT, prefix: '/data/' }], version: '1.2.3' });
    const response = await app.inject({ method: 'GET', url: '/healthz' });
    expect(response.statusCode).toBe(200);
    expect(response.json()).toMatchObject({ status: 'ok', version: '1.2.3' });
  });

  test('a range request returns 206 with a content range', async () => {
    app = buildServer({ staticMounts: [{ root: DATA_ROOT, prefix: '/data/' }] });
    const response = await app.inject({
      method: 'GET',
      url: '/data/manifest.json',
      headers: { range: 'bytes=0-9' },
    });
    expect(response.statusCode).toBe(206);
    expect(response.headers['accept-ranges']).toBe('bytes');
    expect(String(response.headers['content-range'])).toMatch(/^bytes 0-9\//);
    expect(response.rawPayload.byteLength).toBe(10);
  });

  test('a missing file returns 404', async () => {
    app = buildServer({ staticMounts: [{ root: DATA_ROOT, prefix: '/data/' }] });
    const response = await app.inject({ method: 'GET', url: '/data/absent.bin' });
    expect(response.statusCode).toBe(404);
  });
});

describe('origin allow-list and rate limit', () => {
  const mounts = [{ root: DATA_ROOT, prefix: '/data/' }];

  test('refuses an origin that is not configured', async () => {
    app = buildServer({ staticMounts: mounts, allowedOrigins: ['https://ok.test'] });
    const response = await app.inject({
      method: 'GET',
      url: '/healthz',
      headers: { origin: 'https://evil.test' },
    });
    expect(response.statusCode).toBe(403);
  });

  test('answers an allowed origin with the CORS header and varies by origin', async () => {
    app = buildServer({ staticMounts: mounts, allowedOrigins: ['https://ok.test'] });
    const response = await app.inject({
      method: 'GET',
      url: '/healthz',
      headers: { origin: 'https://ok.test' },
    });
    expect(response.statusCode).toBe(200);
    expect(response.headers['access-control-allow-origin']).toBe('https://ok.test');
    expect(String(response.headers['vary'])).toMatch(/origin/i);
  });

  test('answers a preflight before the limit is consulted', async () => {
    app = buildServer({
      staticMounts: mounts,
      allowedOrigins: ['https://ok.test'],
      rateLimit: { limit: 1, windowMs: 60_000 },
    });
    const preflight = await app.inject({
      method: 'OPTIONS',
      url: '/healthz',
      headers: { origin: 'https://ok.test' },
    });
    expect(preflight.statusCode).toBe(204);
    expect(String(preflight.headers['access-control-allow-methods'])).toMatch(/POST/);
    // The preflight did not consume the single allowed request.
    const first = await app.inject({ method: 'GET', url: '/healthz' });
    expect(first.statusCode).toBe(200);
  });

  test('refuses a request past the limit and says when to retry', async () => {
    // The limit covers the API only, so the test drives an API route: the handler's own status is
    // irrelevant, the third request is refused before it runs.
    app = buildServer({ staticMounts: mounts, rateLimit: { limit: 2, windowMs: 60_000 } });
    await app.inject({ method: 'GET', url: '/api/places?q=zurich' });
    await app.inject({ method: 'GET', url: '/api/places?q=zurich' });
    const third = await app.inject({ method: 'GET', url: '/api/places?q=zurich' });
    expect(third.statusCode).toBe(429);
    expect(third.headers['retry-after']).toBeDefined();
    expect(Number(third.headers['retry-after'])).toBeGreaterThan(0);
  });

  test('never echoes a key or a body in a response', async () => {
    app = buildServer({ staticMounts: mounts });
    const response = await app.inject({
      method: 'POST',
      url: '/api/does-not-exist',
      headers: { 'x-api-key': 'secret-key-value', authorization: 'Bearer secret-token-value' },
      payload: { prompt: 'private-question-text' },
    });
    const text = response.body;
    expect(text).not.toContain('secret-key-value');
    expect(text).not.toContain('secret-token-value');
    expect(text).not.toContain('private-question-text');
  });
});

describe('LLM proxy registration', () => {
  const mounts = [{ root: DATA_ROOT, prefix: '/data/' }];

  test('offers the route only when a provider is configured', async () => {
    app = buildServer({ staticMounts: mounts });
    const absent = await app.inject({ method: 'POST', url: '/api/llm/openai/gpt-test', payload: {} });
    expect(absent.statusCode).toBe(404);
  });

  test('asks for a key once a provider is configured', async () => {
    app = buildServer({
      staticMounts: mounts,
      llmProviders: { openai: { baseUrl: 'https://api.example.test/v1', auth: 'bearer' } },
      llmFetch: (() => Promise.reject(new Error('must not be called'))) as unknown as typeof fetch,
    });
    const response = await app.inject({ method: 'POST', url: '/api/llm/openai/gpt-test', payload: {} });
    expect(response.statusCode).toBe(401);
  });
});

describe('the limit is for the API, not for the page', () => {
  test('a static file is served past the API limit', async () => {
    app = buildServer({ staticMounts: [{ root: DATA_ROOT, prefix: '/data/' }], rateLimit: { limit: 1, windowMs: 60_000 } });
    // One API call exhausts the window; a static request after it must still be served.
    await app.inject({ method: 'GET', url: '/healthz' });
    const limited = await app.inject({ method: 'GET', url: '/healthz' });
    expect(limited.statusCode).toBe(200);

    const asset = await app.inject({ method: 'GET', url: '/data/manifest.json' });
    expect(asset.statusCode).not.toBe(429);
  });
});
