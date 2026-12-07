import { expect, test, type Page } from '@playwright/test';

/**
 * Gate P7-8: with no key and no provider the assistant says so, and every core flow still works.
 * A planner that needed a language model to size a constellation would have a dependency it does not
 * need, so the test proves the results path runs with the assistant switched off.
 */

async function ready(page: Page): Promise<void> {
  await page.waitForFunction(() => window.__cpMap?.loaded() === true, undefined, { timeout: 30_000 });
}

test.describe('assistant availability @gate-P7', () => {
  test('P7-8 says the assistant is off and why', async ({ page }) => {
    await page.goto('/');
    await ready(page);

    const status = page.getByTestId('ai-status');
    await expect(status).toBeVisible();
    await expect(status).toContainText(/assistant is off/i);
    // With no provider configured there is nowhere for a key to go, so no key field is offered.
    await expect(page.getByTestId('ai-key')).toHaveCount(0);
  });

  test('P7-8 the core flow works with the assistant off', async ({ page }) => {
    await page.goto('/');
    await ready(page);

    await page.getByTestId('region-input').fill('Switz');
    await page.getByTestId('region-results').getByRole('button').first().click();

    await expect(page.getByTestId('result-badge')).toBeVisible({ timeout: 30_000 });
    await expect(page.getByTestId('result-tradeoff')).toBeVisible({ timeout: 120_000 });
    await expect(page.getByTestId('ai-status')).toContainText(/assistant is off/i);
  });
});
