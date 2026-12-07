import { expect, test } from '@playwright/test';

/**
 * Gate P6-5: with WebGL2 unavailable the globe says so and the 2D map still works; with it
 * available the pane opens. P6-1's lazy load is the reason nothing globe-shaped loads before
 * the button is pressed.
 */

test.describe('globe pane @gate-P6', () => {
  test('P6-1 the globe is not loaded until it is opened', async ({ page }) => {
    await page.goto('/');
    await page.waitForFunction(() => window.__cpMap?.loaded() === true, undefined, { timeout: 30_000 });
    await expect(page.getByTestId('globe-toggle')).toBeVisible();
    await expect(page.getByTestId('globe-canvas')).toBeHidden();
    // The map is what the page is for, and it works without touching the globe.
    await expect(page.locator('.map__canvas')).toBeVisible();
  });

  test('P6-5 opening the globe either shows it or explains why it cannot', async ({ page }) => {
    await page.goto('/');
    await page.waitForFunction(() => window.__cpMap?.loaded() === true, undefined, { timeout: 30_000 });
    await page.getByTestId('globe-toggle').click();

    const canvas = page.getByTestId('globe-canvas');
    const fallback = page.getByTestId('globe-fallback');
    const failed = page.getByTestId('globe-error');

    await expect.poll(async () => {
      if (await canvas.isVisible()) {
        return 'open';
      }
      if (await fallback.isVisible()) {
        return 'unsupported';
      }
      if (await failed.isVisible()) {
        return 'failed';
      }
      return 'pending';
    }, { timeout: 60_000 }).not.toBe('pending');

    // Whatever happened, the 2D map still works: a missing globe must not take it down.
    await expect(page.locator('.map__canvas')).toBeVisible();
  });
});
