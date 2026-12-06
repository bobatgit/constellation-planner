import { expect, test, type Page } from '@playwright/test';

/**
 * Gate P1-12 in the browser: the type-ahead reaches the relay, answers in the
 * language the user typed, and adds the chosen place as a target.
 */

async function ready(page: Page): Promise<void> {
  await page.goto('/');
  await page.waitForFunction(() => window.__cpFields !== undefined, undefined, { timeout: 30_000 });
}

test.describe('place search @gate-P1', () => {
  test('P1-12 finds a place from an accented name and adds it', async ({ page }) => {
    await ready(page);

    await page.getByTestId('place-input').fill('Münch');
    await expect(page.getByTestId('place-results')).toContainText('München');

    await page.getByRole('button', { name: /München/ }).click();
    await expect.poll(() => page.evaluate(() => window.__cpStore?.getState().project.inputs.targets.length)).toBe(1);

    const target = await page.evaluate(() => window.__cpStore?.getState().project.inputs.targets[0]);
    expect(target?.name).toBe('München');
  });

  test('P1-12 finds the same place from an English name', async ({ page }) => {
    await ready(page);

    await page.getByTestId('place-input').fill('Munich');
    await expect(page.getByTestId('place-results')).toContainText('München');
  });

  test('P1-12 finds the same place from a Chinese name', async ({ page }) => {
    await ready(page);

    await page.getByTestId('place-input').fill('慕尼黑');
    await expect(page.getByTestId('place-results')).toContainText('München');
  });

  test('P1-12 shows nothing for an obscure query rather than an error', async ({ page }) => {
    await ready(page);

    await page.getByTestId('place-input').fill('zzzznotaplace');
    await expect(page.getByTestId('place-results')).toHaveCount(0);
    await expect(page.getByRole('alert')).toHaveCount(0);
  });
});
