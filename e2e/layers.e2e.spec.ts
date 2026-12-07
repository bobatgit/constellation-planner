import { expect, test, type Page } from '@playwright/test';

/**
 * Gate P3-9, the structural half: after a target exists, the result layers are on
 * the map and carry features. The pixel comparison runs on the reference machine
 * (D19), because a software renderer in CI does not draw the same bytes as a GPU.
 *
 * The counts are read from the map container's dataset, which the layer hook
 * publishes, so the test does not reach into MapLibre internals.
 */

async function ready(page: Page): Promise<void> {
  await page.waitForFunction(() => window.__cpMap?.loaded() === true, undefined, { timeout: 30_000 });
}

const layerCount = (page: Page, key: string): Promise<number> =>
  page.evaluate((name) => {
    const container = document.querySelector('.map__canvas');
    const value = container instanceof HTMLElement ? container.dataset[name] : undefined;
    return value === undefined ? -1 : Number(value);
  }, key);

test.describe('result layers @gate-P3', () => {
  test('P3-9 the footprint and coverage layers fill once a target exists', async ({ page }) => {
    await page.goto('/');
    await ready(page);

    // With no targets there is nothing to draw, and the hook says so rather than
    // leaving the counts undefined.
    await expect.poll(() => layerCount(page, 'footprintFeatures')).toBe(0);

    await page.getByTestId('region-input').fill('Switz');
    await page.getByTestId('region-results').getByRole('button').first().click();
    await expect
      .poll(() => page.evaluate(() => window.__cpStore?.getState().project.inputs.targets.length))
      .toBeGreaterThan(0);

    await expect.poll(() => layerCount(page, 'footprintFeatures'), { timeout: 15_000 }).toBeGreaterThan(0);
    await expect.poll(() => layerCount(page, 'coverageFeatures'), { timeout: 15_000 }).toBeGreaterThan(0);
  });
});
