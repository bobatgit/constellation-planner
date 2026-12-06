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
