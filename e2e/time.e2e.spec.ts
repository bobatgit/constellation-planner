import { expect, test, type Page } from '@playwright/test';

/**
 * Gate P6-3, the control half: one scrubber, one clock, an instant a reader can see, and a
 * span that follows the coverage mode.
 */

async function ready(page: Page): Promise<void> {
  await page.waitForFunction(() => window.__cpMap?.loaded() === true, undefined, { timeout: 30_000 });
}

test.describe('time scrubber @gate-P6', () => {
  test('P6-3 shows one clock and moves it', async ({ page }) => {
    await page.goto('/');
    await ready(page);

    const instant = page.getByTestId('scrubber-instant');
    await expect(instant).toBeVisible();
    const first = await instant.textContent();
    expect(first).toMatch(/UTC$/);

    // Move the scrubber the way a user does: focus it and press End, which takes it to the
    // end of its span. Assigning the value from script was swallowed by React's tracker.
    const range = page.getByTestId('scrubber').locator('input[type="range"]');
    await range.focus();
    await page.keyboard.press('End');

    await expect.poll(() => instant.textContent()).not.toBe(first);
  });

  test('P6-3 widens the span when the design asks for windows coverage', async ({ page }) => {
    await page.goto('/');
    await ready(page);

    await expect(page.getByTestId('scrubber-span')).toHaveText('24 h');
    await page.getByTestId('field-coverage.mode').selectOption('windows');
    await expect(page.getByTestId('scrubber-span')).toHaveText('72 h');
  });
});
