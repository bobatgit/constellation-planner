import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { buildServer } from './server';

/**
 * The place route: same origin, no query in the response, and a loud, named
 * failure when the index is missing (PRD sections 9.2, 10.3, 10.4).
 */

const INDEX = path.resolve('fixtures/places/test.sqlite');

describe('place search route', () => {
  it('answers a search with the place named in its own language', async () => {
    const app = buildServer({ placesFile: INDEX });
    try {
      const response = await app.inject({ url: '/api/places?q=M%C3%BCnch' });
      expect(response.statusCode).toBe(200);
      const body = response.json<{ places: Array<{ name: string; lat: number; lon: number }> }>();
      expect(body.places[0]?.name).toBe('München');
      expect(body.places[0]?.lat).toBeCloseTo(48.137, 3);
    } finally {
      await app.close();
    }
  });

  it('finds the same place from its English name', async () => {
    const app = buildServer({ placesFile: INDEX });
    try {
      const response = await app.inject({ url: '/api/places?q=Munich' });
      const body = response.json<{ places: Array<{ name: string }> }>();
      expect(body.places[0]?.name).toBe('München');
    } finally {
      await app.close();
    }
  });

  it('finds a place from a Chinese name', async () => {
    const app = buildServer({ placesFile: INDEX });
    try {
      const response = await app.inject({ url: '/api/places?q=%E6%85%95%E5%B0%BC%E9%BB%91' });
      const body = response.json<{ places: Array<{ name: string }> }>();
      expect(body.places[0]?.name).toBe('München');
    } finally {
      await app.close();
    }
  });

  it('clamps the limit to twenty', async () => {
    const app = buildServer({ placesFile: INDEX });
    try {
      const response = await app.inject({ url: '/api/places?q=z&limit=999' });
      const body = response.json<{ places: unknown[] }>();
      expect(body.places.length).toBeLessThanOrEqual(20);
    } finally {
      await app.close();
    }
  });

  it('answers 503 with the resolved path when the index is missing', async () => {
    const app = buildServer({ placesFile: path.resolve('fixtures/places/absent.sqlite') });
    try {
      const response = await app.inject({ url: '/api/places?q=Bern' });
      expect(response.statusCode).toBe(503);
      expect(response.body).toContain('absent.sqlite');
      expect(response.body).toContain('runbook-data-jobs.md');
    } finally {
      await app.close();
    }
  });
  it('answers inside 100 ms at p95 through the route', async () => {
    // Two hundred requests through one route would hit the relay's own limit and measure 429s
    // instead of the route. The limiter has its own tests; this one measures latency.
    const app = buildServer({ placesFile: INDEX, rateLimit: { limit: 10_000, windowMs: 60_000 } });
    try {
      const queries = ['zurich', 'munchen', 'bern', 'basel', 'wien', 'paris', 'milano', 'roma', 'berlin', 'prague'];
      const timings: number[] = [];
      for (let index = 0; index < 200; index += 1) {
        const query = queries[index % queries.length] as string;
        const started = performance.now();
        const response = await app.inject({ url: `/api/places?q=${query}` });
        expect(response.statusCode).toBe(200);
        timings.push(performance.now() - started);
      }
      timings.sort((a, b) => a - b);
      const p95 = timings[Math.floor(timings.length * 0.95)] ?? 0;
      expect(p95).toBeLessThan(100);
    } finally {
      await app.close();
    }
  });
});
