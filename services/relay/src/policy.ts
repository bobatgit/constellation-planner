/**
 * Rate limiting and CORS policy for the relay, PRD section 8.1, work package W7.2, decision D51.
 *
 * The relay stores nothing, so both mechanisms live in memory and die with the process. That is
 * the point: a persistent counter would be a database of who asked what, which the PRD forbids.
 */

/** A fixed window counter for one client. */
export interface RateWindow {
  /** Requests seen in the current window. */
  count: number;
  /** When the window ends, in milliseconds since the epoch. */
  resetsAtMs: number;
}

/** What a limit check returns. */
export interface RateDecision {
  /** True when the request may proceed. */
  allowed: boolean;
  /** Remaining requests in the window. */
  remaining: number;
  /** Seconds until the window resets, for the `Retry-After` header. */
  retryAfterS: number;
}

/** A limiter with one map and no persistence. */
export interface RateLimiter {
  /**
   * Count one request for a client.
   * @param key the client key, normally its address
   * @param nowMs the current time from the caller's clock
   * @returns the decision
   */
  take: (key: string, nowMs: number) => RateDecision;
  /** Drop expired windows; called lazily by `take` and available for tests. */
  prune: (nowMs: number) => void;
  /** Current number of tracked clients. */
  size: () => number;
}

/**
 * Create a fixed-window limiter.
 *
 * A fixed window is chosen over a sliding one because it needs one number per client: a sliding
 * window would need a list of timestamps, which is a record of activity the relay is not allowed
 * to keep.
 * @param limit requests allowed per window
 * @param windowMs window length
 * @returns the limiter
 */
export function createRateLimiter(limit: number, windowMs: number): RateLimiter {
  if (limit <= 0 || windowMs <= 0) {
    throw new Error('Limit and window must both be positive');
  }
  const windows = new Map<string, RateWindow>();

  const limiter: RateLimiter = {
    take: (key, nowMs) => {
      limiter.prune(nowMs);
      const existing = windows.get(key);
      const window =
        existing === undefined || existing.resetsAtMs <= nowMs
          ? { count: 0, resetsAtMs: nowMs + windowMs }
          : existing;
      window.count += 1;
      windows.set(key, window);
      const remaining = Math.max(0, limit - window.count);
      const retryAfterS = Math.max(1, Math.ceil((window.resetsAtMs - nowMs) / 1_000));
      return { allowed: window.count <= limit, remaining, retryAfterS };
    },
    prune: (nowMs) => {
      for (const [key, window] of windows) {
        if (window.resetsAtMs <= nowMs) {
          windows.delete(key);
        }
      }
    },
    size: () => windows.size,
  };
  return limiter;
}

/**
 * Parse the allowed-origins configuration.
 *
 * A comma-separated list, because that is what a deployment can set without JSON escaping. An
 * empty value allows nothing, which is the safe default: a relay that reflects any origin would
 * forward a user's key from any page that asks.
 * @param value the environment value
 * @returns the origins, trimmed and de-duplicated
 */
export function parseAllowedOrigins(value: string | undefined): string[] {
  if (value === undefined) {
    return [];
  }
  const origins = value
    .split(',')
    .map((origin) => origin.trim())
    .filter((origin) => origin !== '');
  return [...new Set(origins)];
}

/**
 * Decide whether an origin may call the relay.
 * @param origin the request's Origin header
 * @param allowed the configured origins
 * @returns true when the origin is allowed
 */
export function isOriginAllowed(origin: string | undefined, allowed: readonly string[]): boolean {
  if (origin === undefined || origin === '') {
    // A request without an Origin is not a browser cross-origin request. It is left to the
    // caller's own authentication rather than refused here.
    return false;
  }
  return allowed.includes(origin);
}
