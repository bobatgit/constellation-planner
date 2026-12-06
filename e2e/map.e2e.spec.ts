import { expect, test, type Page } from '@playwright/test';

/**
 * Gates P1-8 and P1-13: attribution stays visible at every zoom, and the map
 * works with the network blocked, serving tiles by range request.
 */

declare global {
  interface Window {
    __cpMap?: {
      loaded: () => boolean;
      setZoom: (zoom: number) => void;
      getZoom: () => number;
      once: (event: string, listener: () => void) => void;
    };
  }
}

async function waitForMap(page: Page): Promise<void> {
  await page.waitForFunction(() => window.__cpMap?.loaded() === true, undefined, { timeout: 30_000 });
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

  test('P1-13 map is offline, ranged and overzooms past 12', async ({ page }) => {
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

    for (const zoom of [0, 3, 6, 9, 12]) {
      await page.evaluate((value) => window.__cpMap?.setZoom(value), zoom);
      await page.waitForTimeout(600);
    }

    expect(external).toEqual([]);
    expect(ranged.length).toBeGreaterThan(0);
    expect(errors).toEqual([]);

    // Zoom 13 and beyond still draws: PMTiles overzooms the zoom 12 tiles.
    await page.evaluate(() => window.__cpMap?.setZoom(14));
    await page.waitForTimeout(1200);
    const zoom = await page.evaluate(() => window.__cpMap?.getZoom());
    expect(zoom).toBeCloseTo(14, 1);
    await expect(page.getByTestId('map-error')).toHaveCount(0);
  });
});
