import { expect, test } from '@playwright/test';

/**
 * Gate P0-6: the app shell loads with no console errors in 2 seconds or less
 * and shows the four regions of PRD section 9.1.
 */
test.describe('app shell @gate-P0', () => {
  test('loads four regions with no console errors', async ({ page }) => {
    const messages: string[] = [];
    page.on('console', (message) => {
      if (message.type() === 'error') {
        messages.push(message.text());
      }
    });
    page.on('pageerror', (error) => {
      messages.push(error.message);
    });

    const started = Date.now();
    await page.goto('/');
    await expect(page.getByTestId('shell')).toBeVisible();
    const loadMs = Date.now() - started;

    await expect(page).toHaveTitle(/Constellation Planner/);
    for (const region of ['topbar', 'left-panel', 'centre', 'right-panel']) {
      await expect(page.getByTestId(region)).toBeVisible();
    }

    // PRD section 9.4: every input is reachable by keyboard.
    await page.keyboard.press('Tab');
    await expect(page.locator(':focus')).toBeVisible();

    expect(messages).toEqual([]);
    expect(loadMs).toBeLessThanOrEqual(2000);
  });
});
