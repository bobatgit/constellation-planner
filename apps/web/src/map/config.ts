/**
 * Map asset configuration and its loud failure mode.
 *
 * A silent `existsSync` guard in Phase 0 turned a path bug into a 404 three
 * layers away, so a missing map file, glyph set or place index must throw here
 * with the resolved path. See docs/phase-1-plan.md section 2.1.
 */

/** Path of the committed base map: a world extract, so a target anywhere on Earth can be placed. */
export const MAP_PATH = import.meta.env.VITE_MAP_PMTILES_URL ?? '/maps/world-z5.pmtiles';

/**
 * Zoom of the last real tile when the archive header cannot be read. The header is authoritative: a different cut can
 * be dropped in, or a fuller one generated later, and the style follows it.
 */
export const FALLBACK_SOURCE_MAX_ZOOM = 5;

/** Highest zoom the view offers, reached by overzooming the extract. */
export const VIEW_MAX_ZOOM = 16;

/** Where the map opens: the world, not one city, because a constellation covers the world. */
export const MAP_CENTRE: [number, number] = [10, 20];

/** Opening zoom: the whole world is visible with every continent recognisable. */
export const MAP_ZOOM = 1.5;

/** Attribution line, visible at every zoom (gate P1-8). */
export const ATTRIBUTION =
  '© OpenMapTiles · © OpenStreetMap contributors · Place names from GeoNames (CC BY 4.0)';

/**
 * Resolve the map path against the current origin.
 * @param path path from configuration
 * @param origin origin to resolve against
 * @returns the absolute URL
 */
export function resolveMapUrl(path: string = MAP_PATH, origin: string = globalThis.location.origin): string {
  return new URL(path, origin).href;
}

/**
 * Fail loudly when the map file cannot be served.
 * @param url absolute map URL
 * @param fetcher fetch implementation, injected by tests
 * @returns nothing, or a rejected promise naming the resolved URL
 */
export async function assertMapAsset(
  url: string = resolveMapUrl(),
  fetcher: typeof fetch = globalThis.fetch,
): Promise<void> {
  let response: Response;
  try {
    response = await fetcher(url, { method: 'HEAD' });
  } catch (error) {
    throw new Error(
      `Map file unreachable at ${url}: ${String(error)}. See docs/runbook-data-jobs.md.`,
      { cause: error },
    );
  }
  if (!response.ok) {
    throw new Error(
      `Map file missing at ${url} (HTTP ${response.status}). ` +
        `Set VITE_MAP_PMTILES_URL or run the map data job in docs/runbook-data-jobs.md.`,
    );
  }
}
