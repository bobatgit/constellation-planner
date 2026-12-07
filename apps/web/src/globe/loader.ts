/**
 * Lazy globe loading, PRD 13.1 and 13.4, work package W6.1, decision D45.
 *
 * The globe library is imported on first open, so the initial answer does not wait for it.
 * The import function is injected: the dependency itself is added when the viewer is wired,
 * and the failure path can be tested now.
 */

/** A failure that names the artefact it could not load. */
export class GlobeLoadError extends Error {
  /**
   * @param what what failed to load
   * @param detail the underlying message, kept so the resolved path survives
   */
  constructor(
    public readonly what: string,
    detail: string,
  ) {
    super(`The globe could not load ${what}: ${detail}`);
    this.name = 'GlobeLoadError';
  }
}

/**
 * Import the globe library on demand.
 *
 * A failure is wrapped with what was being loaded and the underlying message, which is what
 * carries a resolved asset path to the user. A blank globe is not an acceptable outcome, so
 * the error is thrown rather than swallowed.
 * @param importGlobe the dynamic import to run
 * @returns whatever the import resolved to
 */
export async function loadGlobe<Globe>(importGlobe: () => Promise<Globe>): Promise<Globe> {
  try {
    return await importGlobe();
  } catch (error) {
    throw new GlobeLoadError('the globe module', error instanceof Error ? error.message : String(error));
  }
}

/**
 * Check that an imagery bundle is reachable before the viewer is created.
 *
 * A missing tile set is the failure that produces a blank globe, so it is detected here and
 * reported with the resolved URL rather than left to the renderer.
 * @param url the imagery URL
 * @param fetchFn the fetch to use
 * @returns the resolved URL
 */
export async function probeImagery(url: string, fetchFn: typeof fetch): Promise<string> {
  const resolved = new URL(url, globalThis.location?.href ?? 'http://localhost/').href;
  let response: Response;
  try {
    response = await fetchFn(resolved, { method: 'HEAD' });
  } catch (error) {
    throw new GlobeLoadError('the imagery bundle', `${resolved}: ${error instanceof Error ? error.message : String(error)}`);
  }
  if (!response.ok) {
    throw new GlobeLoadError('the imagery bundle', `${resolved}: HTTP ${response.status}`);
  }
  return resolved;
}
