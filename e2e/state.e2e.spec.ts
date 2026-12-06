import { expect, test, type Page } from '@playwright/test';

/**
 * Gates P1-5 and P1-6 in the browser: a project survives a reload and a save
 * and open round trip, and the readiness meter follows the inputs.
 */

async function addTarget(page: Page, name: string): Promise<void> {
  for (const [testId, value] of [
    ['add-name', name],
    ['add-lat', '47'],
    ['add-lon', '8'],
  ] as const) {
    const input = page.getByTestId(testId);
    await input.fill('');
    await input.fill(value);
  }
  await page.getByTestId('add-target').click();
  await expect
    .poll(() => page.evaluate(() => window.__cpStore?.getState().project.inputs.targets.length))
    .toBeGreaterThan(0);
}

test.describe('state @gate-P1', () => {
  test('P1-5 a reload restores the project', async ({ page }) => {
    await page.goto('/');
    await page.waitForFunction(() => window.__cpFields !== undefined, undefined, { timeout: 30_000 });
    await addTarget(page, 'Survives reload');

    // Let the 250 ms autosave debounce settle; pagehide flushes any remainder.
    await page.waitForTimeout(800);
    await page.reload();
    await page.waitForFunction(() => window.__cpFields !== undefined, undefined, { timeout: 30_000 });

    await expect
      .poll(() => page.evaluate(() => window.__cpStore?.getState().project.inputs.targets.length), { timeout: 10_000 })
      .toBe(1);
    await expect(page.getByLabel('Name of target 1')).toHaveValue('Survives reload');
  });

  test('P1-5 a saved file opens again with the same inputs', async ({ page }) => {
    await page.goto('/');
    await page.waitForFunction(() => window.__cpFields !== undefined, undefined, { timeout: 30_000 });
    await addTarget(page, 'Round trip');

    const [download] = await Promise.all([page.waitForEvent('download'), page.getByTestId('save').click()]);
    const file = await download.path();
    expect(file).toBeTruthy();
    expect(download.suggestedFilename()).toMatch(/\.cplan$/);

    // A fresh context has no autosave, so the open must be doing the work.
    const fresh = await page.context().newPage();
    await fresh.goto('/');
    await fresh.waitForFunction(() => window.__cpFields !== undefined, undefined, { timeout: 30_000 });
    await fresh.getByTestId('open-file').setInputFiles(file);

    await expect
      .poll(() => fresh.evaluate(() => window.__cpStore?.getState().project.inputs.targets.length))
      .toBe(1);
    await expect(fresh.getByLabel('Name of target 1')).toHaveValue('Round trip');
    await fresh.close();
  });

  test('P1-6 the readiness meter follows the inputs', async ({ page }) => {
    await page.goto('/');
    await page.waitForFunction(() => window.__cpFields !== undefined, undefined, { timeout: 30_000 });

    await expect(page.getByTestId('readiness-R0')).toHaveAttribute('aria-current', 'step');
    await expect(page.getByTestId('readiness-next')).toContainText('Add at least one target');

    await addTarget(page, 'Readiness');

    await expect(page.getByTestId('readiness-R1')).toHaveAttribute('aria-current', 'step');
    await expect(page.getByTestId('readiness-next')).toContainText('downlink frequency');
  });
});
