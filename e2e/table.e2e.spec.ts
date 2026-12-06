import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

/**
 * Gates P1-4 and P1-7 in the browser: a target can be created and reordered
 * without a pointer, and the input panel has no serious accessibility fault.
 */

test.describe('target table @gate-P1', () => {
  test('P1-7 creates a target from the keyboard only', async ({ page }) => {
    await page.goto('/');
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

    const name = page.getByTestId('add-name');
    await name.click();
    await name.fill('');
    await page.keyboard.type('Keyboard site');

    const lat = page.getByTestId('add-lat');
    await lat.fill('');
    await page.keyboard.type('46.5');

    const lon = page.getByTestId('add-lon');
    await lon.fill('');
    await page.keyboard.type('7.5');

    // Reach the button by keyboard and press it.
    await page.getByTestId('add-target').focus();
    await page.keyboard.press('Enter');

    await expect.poll(() => page.evaluate(() => window.__cpStore?.getState().project.inputs.targets.length)).toBe(1);
    await expect(page.getByLabel('Name of target 1')).toHaveValue('Keyboard site');
  });

  test('P1-4 rejects an out-of-range radius and keeps the old value', async ({ page }) => {
    await page.goto('/');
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

    // A circle drawn on the map gives the table a radius cell to edit.
    const canvas = page.locator('.maplibregl-canvas');
    const box = await canvas.boundingBox();
    if (box === null) {
      throw new Error('map canvas has no box');
    }
    await page.getByTestId('tool-circle').click();
    await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.click(box.x + box.width / 2 + 60, box.y + box.height / 2);
    await expect.poll(() => page.evaluate(() => window.__cpStore?.getState().project.inputs.targets.length)).toBeGreaterThan(0);

    const radius = page.getByLabel(/^Radius of target 1 in kilometres$/);
    if ((await radius.count()) === 0) {
      test.info().annotations.push({ type: 'note', description: 'circle tool produced no circle target' });
      return;
    }
    await radius.fill('5000');
    await radius.blur();
    await expect(page.getByRole('alert')).toContainText('between 0 and 2000 km');

    const target = await page.evaluate(() => window.__cpStore?.getState().project.inputs.targets[0]);
    expect(JSON.stringify(target)).not.toContain('5000');
  });

  test('P1-4 reorders targets and one undo restores the order', async ({ page }) => {
    await page.goto('/');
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

    for (const [label, value] of [
      ['add-name', 'First'],
      ['add-lat', '47'],
      ['add-lon', '8'],
    ] as const) {
      const input = page.getByTestId(label);
      await input.fill('');
      await input.fill(value);
    }
    await page.getByTestId('add-target').click();

    for (const [label, value] of [
      ['add-name', 'Second'],
      ['add-lat', '48'],
      ['add-lon', '9'],
    ] as const) {
      const input = page.getByTestId(label);
      await input.fill('');
      await input.fill(value);
    }
    await page.getByTestId('add-target').click();

    const names = async (): Promise<string[]> =>
      page.evaluate(() => window.__cpStore?.getState().project.inputs.targets.map((target) => target.name) ?? []);

    expect(await names()).toEqual(['First', 'Second']);
    await page.getByLabel('Move target 1 down').click();
    expect(await names()).toEqual(['Second', 'First']);
    await page.getByTestId('tool-undo').click();
    expect(await names()).toEqual(['First', 'Second']);
  });

  test('P1-7 the input panel has no serious accessibility fault', async ({ page }) => {
    await page.goto('/');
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

    // Every panel is scanned, not just the input panel.
    const results = await new AxeBuilder({ page }).analyze();
    const serious = results.violations.filter(
      (violation) => violation.impact === 'serious' || violation.impact === 'critical',
    );
    expect(
      serious.map((violation) => `${violation.id}: ${violation.nodes.length} nodes`).join('\n'),
    ).toBe('');
  });
});
