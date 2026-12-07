import { describe, expect, it } from 'vitest';
import { GlobeLoadError, loadGlobe, probeImagery } from './loader';

/**
 * W6.1's failure modes: a missing module or imagery bundle names what failed and where, so a
 * blank globe never reaches the user unexplained.
 */

describe('lazy globe import', () => {
  it('returns what the import resolved', async () => {
    await expect(loadGlobe(() => Promise.resolve({ version: 'test' }))).resolves.toEqual({ version: 'test' });
  });

  it('wraps a failure with what was loading and the underlying message', async () => {
    await expect(
      loadGlobe(() => Promise.reject(new Error('/assets/cesium/Widgets/widgets.css: 404'))),
    ).rejects.toThrow(GlobeLoadError);
    await expect(
      loadGlobe(() => Promise.reject(new Error('/assets/cesium/Widgets/widgets.css: 404'))),
    ).rejects.toThrow(/the globe module.*widgets\.css: 404/);
  });
});

describe('imagery probe', () => {
  const fetchOk = (() => Promise.resolve({ ok: true, status: 200 } as Response)) as unknown as typeof fetch;
  const fetch404 = (() => Promise.resolve({ ok: false, status: 404 } as Response)) as unknown as typeof fetch;
  const fetchThrows = (() => Promise.reject(new Error('network down'))) as unknown as typeof fetch;

  it('returns the resolved URL when the bundle is reachable', async () => {
    await expect(probeImagery('/maps/tiles.json', fetchOk)).resolves.toMatch(/\/maps\/tiles\.json$/);
  });

  it('names the resolved URL and the status when it is missing', async () => {
    await expect(probeImagery('maps/tiles.json', fetch404)).rejects.toThrow(/tiles\.json: HTTP 404/);
  });

  it('names the resolved URL when the request itself fails', async () => {
    await expect(probeImagery('/maps/tiles.json', fetchThrows)).rejects.toThrow(/tiles\.json.*network down/);
  });
});
