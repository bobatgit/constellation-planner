import { LocalEngineClient } from '@cp/engine';

/**
 * The one engine client for the page, D12.
 *
 * A single instance means one generation counter for the whole app, so a solve
 * started by one panel cannot be rendered by another after it has been
 * superseded.
 */
export const engineClient = new LocalEngineClient(() => new Date().toISOString());
