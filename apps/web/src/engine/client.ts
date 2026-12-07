import { LocalEngineClient } from '@cp/engine';

/**
 * One engine client per consumer, D12.
 *
 * Each client carries its own generation counter, so a solve started by one panel
 * cannot make another consumer's result look stale. Sharing one counter across
 * consumers was tried and cancelled the map's first paint: the panel's solve
 * invalidated the map's before it rendered.
 * @returns a fresh client
 */
export function createEngineClient(): LocalEngineClient {
  return new LocalEngineClient(() => new Date().toISOString());
}
