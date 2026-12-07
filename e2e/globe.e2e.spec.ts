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

test.describe('no WebGL2 @gate-P6', () => {
  test('P6-5 explains the missing context instead of leaving a blank pane', async ({ page }) => {
    // Take WebGL2 away before any script runs, so both the probe and MapLibre see the same
    // browser a locked-down or older client would present.
    await page.addInitScript(() => {
      // The prototype method is taken off its object on purpose, to be restored through
      // Reflect.apply with an explicit receiver.
      // eslint-disable-next-line @typescript-eslint/unbound-method
      const original = HTMLCanvasElement.prototype.getContext as unknown as (
        this: HTMLCanvasElement,
        kind: string,
        ...rest: unknown[]
      ) => unknown;
      HTMLCanvasElement.prototype.getContext = function patched(this: HTMLCanvasElement, kind: string, ...rest: unknown[]) {
        if (kind === 'webgl2' || kind === 'webgl') {
          return null;
        }
        return Reflect.apply(original as (...args: unknown[]) => unknown, this, [kind, ...rest]);
      } as typeof HTMLCanvasElement.prototype.getContext;
    });

    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));

    await page.goto('/');

    await expect(page.getByTestId('map-error')).toBeVisible({ timeout: 30_000 });
    await expect(page.getByTestId('map-error')).toContainText(/WebGL2/);

    await page.getByTestId('globe-toggle').click();
    await expect(page.getByTestId('globe-fallback')).toBeVisible({ timeout: 30_000 });

    // The page must fail visibly, not by throwing.
    expect(errors.join(' ')).not.toMatch(/WebGL/i);
  });
});
