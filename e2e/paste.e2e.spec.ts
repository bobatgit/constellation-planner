import { expect, test } from '@playwright/test';

/**
 * Gate P1-9 in the browser: a paste is previewed with its source and added as
 * targets, and unusable text is reported rather than silently dropped.
 */

test.describe('paste @gate-P1', () => {
  test('P1-9 previews and adds coordinates and a map link', async ({ page }) => {
    await page.goto('/');
    await page.waitForFunction(() => window.__cpFields !== undefined, undefined, { timeout: 30_000 });

    await page.getByTestId('paste-input').fill('47.3769, 8.5417\nhttps://www.google.com/maps/@48.1372,11.5756,14z');
    await page.getByTestId('paste-input').blur();

    await expect(page.getByTestId('paste-preview')).toContainText('47.3769');
    await expect(page.getByTestId('paste-preview')).toContainText('48.1372');

    await page.getByTestId('paste-add').click();
    await expect.poll(() => page.evaluate(() => window.__cpStore?.getState().project.inputs.targets.length)).toBe(2);

    const targets = await page.evaluate(() =>
      window.__cpStore?.getState().project.inputs.targets.map((target) => target.position ?? null) ?? [],
    );
    expect(targets[0]).toEqual([8.5417, 47.3769]);
    expect(targets[1]).toEqual([11.5756, 48.1372]);
  });

  test('P1-9 reports text that carries no location', async ({ page }) => {
    await page.goto('/');
    await page.waitForFunction(() => window.__cpFields !== undefined, undefined, { timeout: 30_000 });

    await page.getByTestId('paste-input').fill('the meeting is on Tuesday');
    await page.getByTestId('paste-input').blur();

    await expect(page.getByTestId('paste-error')).toContainText('No coordinates');
    await expect(page.getByTestId('paste-preview')).toHaveCount(0);
  });

  test('P1-9 reads an MGRS reference and a Plus Code', async ({ page }) => {
    await page.goto('/');
    await page.waitForFunction(() => window.__cpFields !== undefined, undefined, { timeout: 30_000 });

    await page.getByTestId('paste-input').fill('32TMT6540347150\n8FVC9G8F+6W');
    await page.getByTestId('paste-input').blur();

    await expect(page.getByTestId('paste-preview')).toContainText('MGRS');
    await expect(page.getByTestId('paste-preview')).toContainText('Plus Code');
  });
});
