import { expect, test, type Page } from '@playwright/test';

/**
 * Gates P1-8 and P1-13: attribution stays visible at every zoom, and the map
 * works with the network blocked, serving tiles by range request.
 */

async function waitForMap(page: Page): Promise<void> {
  // A blind timeout hides why the map never loaded, so the page is asked.
  await page
    .waitForFunction(() => window.__cpMap?.loaded() === true, undefined, { timeout: 30_000 })
    .catch(async (error: unknown) => {
      const diagnosis = await page.evaluate(() => ({
        fields: typeof (globalThis as unknown as { __cpFields?: unknown }).__cpFields,
        map: typeof (globalThis as unknown as { __cpMap?: unknown }).__cpMap,
        canvas: document.querySelectorAll('canvas').length,
        text: document.body.innerText.slice(0, 200),
      }));
      throw new Error(
        'The map never reported loaded. ' +
          JSON.stringify(diagnosis) +
          ' underlying: ' +
          (error instanceof Error ? error.message : String(error)),
      );
    });
}

test.describe('map foundation @gate-P1', () => {
  test('P1-8 attribution line is visible at zooms 0, 6 and 12', async ({ page }) => {
    await page.goto('/');
    await waitForMap(page);

    const attribution = page.getByTestId('map-attribution');
    await expect(attribution).toContainText('OpenStreetMap');

    for (const zoom of [0, 6, 12]) {
      await page.evaluate((value) => window.__cpMap?.setZoom(value), zoom);
      await expect(attribution).toBeVisible();
      await expect(attribution).toContainText('GeoNames');
    }
  });

  test('P1-13 map is offline, ranged and overzooms past the deepest tile', async ({ page }) => {
    const external: string[] = [];
    const ranged: string[] = [];
    const errors: string[] = [];

    await page.route('**/*', async (route) => {
      const url = route.request().url();
      if (!url.startsWith('http://127.0.0.1:4173')) {
        external.push(url);
        await route.abort();
        return;
      }
      await route.continue();
    });

    page.on('response', (response) => {
      if (response.url().includes('.pmtiles') && response.status() === 206) {
        ranged.push(response.url());
      }
    });
    page.on('pageerror', (error) => errors.push(error.message));

    await page.goto('/');
    await waitForMap(page);

    for (const zoom of [0, 1.5, 3, 4, 5]) {
      await page.evaluate((value) => window.__cpMap?.setZoom(value), zoom);
      await page.waitForTimeout(600);
    }

    expect(external).toEqual([]);
    expect(ranged.length).toBeGreaterThan(0);
    expect(errors).toEqual([]);

    // Past the deepest tile (zoom 5 in the committed world extract) PMTiles overzooms and the map still draws.
    await page.evaluate(() => window.__cpMap?.setZoom(9));
    await page.waitForTimeout(1200);
    const zoom = await page.evaluate(() => window.__cpMap?.getZoom());
    expect(zoom).toBeCloseTo(9, 1);
    await expect(page.getByTestId('map-error')).toHaveCount(0);
  });
});
