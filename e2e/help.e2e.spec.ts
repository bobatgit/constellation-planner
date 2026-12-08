import { expect, test, type Page } from '@playwright/test';

/**
 * W9.5 and P9-4: the help panel answers the first questions a new user asks, and the feedback link carries the
 * version and the browser without sending anything by itself.
 */

/**
 * The help panel does not depend on the map, so the test does not wait for it: waiting tied these tests to a map load
 * they never use, and under a loaded CI runner the wait consumed the whole test timeout.
 */
async function ready(page: Page): Promise<void> {
  await expect(page.getByTestId('help-toggle')).toBeVisible({ timeout: 15_000 });
}

test.describe('help and feedback @gate-P9', () => {
  test('W9.5 opens the topics and closes again', async ({ page }) => {
    await page.goto('/', { waitUntil: 'domcontentloaded' });
    await ready(page);

    const toggle = page.getByTestId('help-toggle');
    await expect(toggle).toHaveAttribute('aria-expanded', 'false');
    await toggle.click();

    const panel = page.getByTestId('help-panel');
    await expect(panel).toBeVisible();
    await expect(toggle).toHaveAttribute('aria-expanded', 'true');
    // The first question a user asks is why there is no design yet.
    await expect(page.getByTestId('help-start')).toContainText(/no design/i);

    await toggle.click();
    await expect(panel).toBeHidden();
  });

  test('P9-4 the feedback link is pre-filled and sends nothing by itself', async ({ page }) => {
    await page.goto('/', { waitUntil: 'domcontentloaded' });
    await ready(page);

    await page.getByTestId('help-toggle').click();
    await page.getByTestId('help-problem').fill('The export dialog closed itself');
    const link = page.getByTestId('feedback-link');
    const href = await link.getAttribute('href');

    expect(href).toMatch(/^https:\/\/github\.com\/[^/]+\/[^/]+\/issues\/new\?/);
    const url = new URL(href ?? '');
    expect(url.searchParams.get('title')).toContain('The export dialog closed itself');
    expect(url.searchParams.get('body')).toContain('Browser:');
    expect(url.searchParams.get('body')).toContain('Version:');
  });
});
