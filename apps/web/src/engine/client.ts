import { LocalEngineClient } from '@cp/engine';
import { WorkerEngineClient, type AppEngineClient } from './worker-client';

/**
 * One engine client per consumer, D12 and D71.
 *
 * Each client carries its own generation counter, so a solve started by one panel
 * cannot make another consumer's result look stale. In the browser the engine runs
 * in a worker, because the Tier 2 full pass takes 35 to 45 seconds at D32 settings
 * and would freeze the interface on the main thread. Where no worker exists, as in
 * unit tests, the engine runs inline.
 * @returns a fresh client
 */
export function createEngineClient(): AppEngineClient {
  if (typeof Worker === 'undefined') {
    return new LocalEngineClient(() => new Date().toISOString());
  }
  return new WorkerEngineClient();
}
