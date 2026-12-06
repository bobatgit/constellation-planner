import { expect, test, type Page } from '@playwright/test';

/**
 * Gate P1-2, Chromium leg: draw a target on the map, undo it, redo it, delete
 * it. Firefox, WebKit and Edge run the same spec in the nightly matrix (D25).
 */

async function ready(page: Page): Promise<void> {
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

const targetCount = (page: Page): Promise<number> =>
  page.evaluate(() => window.__cpStore?.getState().project.inputs.targets.length ?? -1);

test.describe('drawing tools @gate-P1', () => {
  test('P1-2 draws a point, undoes, redoes and deletes it', async ({ page }) => {
    await page.goto('/');
    await ready(page);
    await expect(page.getByTestId('draw-toolbar')).toBeVisible();

    const canvas = page.locator('.maplibregl-canvas');
    const box = await canvas.boundingBox();
    if (box === null) {
      throw new Error('map canvas has no box');
    }

    // Draw a point in the middle of the map.
    await page.getByTestId('tool-point').click();
    await expect(page.getByTestId('tool-point')).toHaveAttribute('aria-pressed', 'true');
    await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);

    await expect.poll(() => targetCount(page)).toBe(1);
    const drawn = await page.evaluate(() => window.__cpStore?.getState().project.inputs.targets[0]);
    expect(drawn?.kind).toBe('point');

    // Undo removes it, redo brings it back.
    await page.getByTestId('tool-undo').click();
    await expect.poll(() => targetCount(page)).toBe(0);
    await expect(page.getByTestId('tool-redo')).toBeEnabled();
    await page.getByTestId('tool-redo').click();
    await expect.poll(() => targetCount(page)).toBe(1);

    // Select the mark, then delete it.
    await page.getByTestId('tool-select').click();
    await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
    await page.getByTestId('tool-delete').click();
    await expect.poll(() => targetCount(page)).toBe(0);
  });

  test('P1-2 drawing a second point keeps both and one undo step each', async ({ page }) => {
    await page.goto('/');
    await ready(page);
    const canvas = page.locator('.maplibregl-canvas');
    const box = await canvas.boundingBox();
    if (box === null) {
      throw new Error('map canvas has no box');
    }

    await page.getByTestId('tool-point').click();
    await page.mouse.click(box.x + box.width * 0.4, box.y + box.height * 0.4);
    await page.mouse.click(box.x + box.width * 0.6, box.y + box.height * 0.6);
    await expect.poll(() => targetCount(page)).toBe(2);

    await page.getByTestId('tool-undo').click();
    await expect.poll(() => targetCount(page)).toBe(1);
  });
});
