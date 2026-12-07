import { describe, expect, it } from 'vitest';
import { createRateLimiter, isOriginAllowed, parseAllowedOrigins } from './policy';

/**
 * P7-2's mechanisms: a limit that holds without storing history, and an allow-list that fails
 * closed. Both are pure enough to test with a clock the test supplies.
 */

describe('fixed-window limiter', () => {
  it('allows up to the limit and then refuses', () => {
    const limiter = createRateLimiter(2, 1_000);
    expect(limiter.take('a', 0).allowed).toBe(true);
    expect(limiter.take('a', 10).allowed).toBe(true);
    const third = limiter.take('a', 20);
    expect(third.allowed).toBe(false);
    expect(third.remaining).toBe(0);
    expect(third.retryAfterS).toBeGreaterThan(0);
  });

  it('counts each client separately', () => {
    const limiter = createRateLimiter(1, 1_000);
    expect(limiter.take('a', 0).allowed).toBe(true);
    expect(limiter.take('b', 0).allowed).toBe(true);
    expect(limiter.take('a', 0).allowed).toBe(false);
  });

  it('resets when the window ends', () => {
    const limiter = createRateLimiter(1, 1_000);
    expect(limiter.take('a', 0).allowed).toBe(true);
    expect(limiter.take('a', 999).allowed).toBe(false);
    expect(limiter.take('a', 1_000).allowed).toBe(true);
  });

  it('forgets a client once its window has passed', () => {
    const limiter = createRateLimiter(1, 1_000);
    limiter.take('a', 0);
    limiter.prune(1_500);
    expect(limiter.size()).toBe(0);
  });

  it('refuses a limiter that cannot limit', () => {
    expect(() => createRateLimiter(0, 1_000)).toThrow(/positive/);
    expect(() => createRateLimiter(1, 0)).toThrow(/positive/);
  });
});

describe('origin policy', () => {
  it('parses a comma-separated list', () => {
    expect(parseAllowedOrigins('https://a.test, https://b.test ,,')).toEqual(['https://a.test', 'https://b.test']);
  });

  it('allows nothing when unset', () => {
    expect(parseAllowedOrigins(undefined)).toEqual([]);
  });

  it('fails closed for an unlisted origin', () => {
    expect(isOriginAllowed('https://evil.test', ['https://a.test'])).toBe(false);
  });

  it('allows a listed origin', () => {
    expect(isOriginAllowed('https://a.test', ['https://a.test'])).toBe(true);
  });

  it('does not treat a missing origin as allowed', () => {
    expect(isOriginAllowed(undefined, ['https://a.test'])).toBe(false);
  });
});
