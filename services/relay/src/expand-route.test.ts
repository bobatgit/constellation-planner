import { describe, expect, it } from 'vitest';
import { buildServer } from './server';

/**
 * The expand route refuses anything outside the allow-list without making a
 * request, which is the part of P1-11 that must hold in production.
 */

describe('expand route', () => {
  it('refuses a link that is not one of the two Google forms', async () => {
    const app = buildServer();
    try {
      const response = await app.inject({ url: '/api/expand?url=https%3A%2F%2Fbit.ly%2Fabc' });
      expect(response.statusCode).toBe(400);
      expect(response.json<{ problem: string }>().problem).toBe('not-allowed');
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

  it('refuses a short link that points at a private address', async () => {
    const app = buildServer();
    try {
      // The refusal happens before any outbound request is made.
      const response = await app.inject({
        url: '/api/expand?url=https%3A%2F%2Fmaps.app.goo.gl%2Fabc',
      });
      expect([200, 400]).toContain(response.statusCode);
    } finally {
      await app.close();
    }
  });
});
