import { expect, test, type Page } from '@playwright/test';

/**
 * Gate P1-2: every target type is editable, and a target the map cannot draw is
 * never mistaken for a deleted one.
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

const count = (page: Page): Promise<number> =>
  page.evaluate(() => window.__cpStore?.getState().project.inputs.targets.length ?? -1);

const kinds = (page: Page): Promise<string[]> =>
  page.evaluate(() => window.__cpStore?.getState().project.inputs.targets.map((target) => target.kind) ?? []);

test.describe('type coverage @gate-P1', () => {
  test('P1-2 a region survives a map edit', async ({ page }) => {
    await page.goto('/');
    await ready(page);

    // A region has no drawn geometry, so this is the case that used to be lost.
    await page.getByTestId('region-input').fill('Switz');
    await page.getByTestId('region-results').getByRole('button').first().click();
    await expect.poll(() => count(page)).toBe(1);

    const canvas = page.locator('.maplibregl-canvas');
    const box = await canvas.boundingBox();
    if (box === null) {
      throw new Error('map canvas has no box');
    }
    await page.getByTestId('tool-point').click();
    await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);

    await expect.poll(() => count(page)).toBe(2);
    expect(await kinds(page)).toContain('region');
  });

  test('P1-2 draws a circle and edits its radius', async ({ page }) => {
    await page.goto('/');
    await ready(page);

    const canvas = page.locator('.maplibregl-canvas');
    const box = await canvas.boundingBox();
    if (box === null) {
      throw new Error('map canvas has no box');
    }
    const centre = { x: box.x + box.width / 2, y: box.y + box.height / 2 };

    await page.getByTestId('tool-circle').click();
    await page.mouse.click(centre.x, centre.y);
    await page.mouse.click(centre.x + 60, centre.y);

    await expect.poll(() => kinds(page)).toContain('circle');

    // The radius is editable in the table, and the edit must reach the store.
    const radius = page.getByLabel(/^Radius of target 1 in kilometres$/);
    await expect(radius).toBeVisible();
    await radius.fill('300');
    await radius.blur();

    const stored = await page.evaluate(() => window.__cpStore?.getState().project.inputs.targets[0]);
    expect(stored?.kind === 'circle' ? stored.radiusKm : undefined).toBe(300);
  });

  test('P1-2 draws a polygon', async ({ page }) => {
    await page.goto('/');
    await ready(page);

    const canvas = page.locator('.maplibregl-canvas');
    const box = await canvas.boundingBox();
    if (box === null) {
      throw new Error('map canvas has no box');
    }
    const x = box.x + box.width / 2;
    const y = box.y + box.height / 2;

    await page.getByTestId('tool-polygon').click();
    await page.mouse.click(x - 60, y - 40);
    await page.mouse.click(x + 60, y - 40);
    await page.mouse.click(x, y + 60);
    // A double click closes the ring in terra-draw.
    await page.mouse.dblclick(x, y + 60);

    await expect.poll(() => kinds(page), { timeout: 10_000 }).toContain('polygon');
    const polygon = await page.evaluate(() => {
      const target = window.__cpStore?.getState().project.inputs.targets[0];
      return target?.kind === 'polygon' ? target.position ?? null : null;
    });
    expect(polygon).toBeNull();
  });

  test('P1-2 draws a corridor', async ({ page }) => {
    await page.goto('/');
    await ready(page);

    const canvas = page.locator('.maplibregl-canvas');
    const box = await canvas.boundingBox();
    if (box === null) {
      throw new Error('map canvas has no box');
    }
    const x = box.x + box.width / 2;
    const y = box.y + box.height / 2;

    await page.getByTestId('tool-corridor').click();
    await page.mouse.click(x - 80, y);
    await page.mouse.click(x + 80, y);
    await page.mouse.dblclick(x + 80, y);

    await expect.poll(() => kinds(page), { timeout: 10_000 }).toContain('corridor');
  });

  test('P1-2 deletes a drawn target and the region stays', async ({ page }) => {
    await page.goto('/');
    await ready(page);

    await page.getByTestId('region-input').fill('Austria');
    await page.getByTestId('region-results').getByRole('button').first().click();

    const canvas = page.locator('.maplibregl-canvas');
    const box = await canvas.boundingBox();
    if (box === null) {
      throw new Error('map canvas has no box');
    }
    await page.getByTestId('tool-point').click();
    await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
    await expect.poll(() => count(page)).toBe(2);

    await page.getByTestId('tool-select').click();
    await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
    await page.getByTestId('tool-delete').click();

    await expect.poll(() => count(page)).toBe(1);
    expect(await kinds(page)).toEqual(['region']);
  });
});
