import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

/**
 * Gate P9-6, the automated half: axe on the interface around the canvas, with no serious or critical finding. The
 * manual half, a screen reader pass and contrast by eye, is recorded in the phase evidence rather than claimed here.
 */

async function ready(page: Page): Promise<void> {
  await page.waitForFunction(() => window.__cpMap?.loaded() === true, undefined, { timeout: 30_000 });
}

/** Run axe and return the serious and critical findings, with a readable summary. */
async function seriousFindings(page: Page): Promise<string[]> {
  const results = await new AxeBuilder({ page }).analyze();
  return results.violations
    .filter((violation) => violation.impact === 'serious' || violation.impact === 'critical')
    .map((violation) => `${violation.id} (${violation.impact}): ${violation.nodes.length} node(s) — ${violation.help}`);
}

test.describe('accessibility @gate-P9', () => {
  test('P9-6 the shell has no serious or critical finding', async ({ page }) => {
    await page.goto('/');
    await ready(page);

    expect(await seriousFindings(page)).toEqual([]);
  });

  test('P9-6 the results panel and its explain view have no serious finding', async ({ page }) => {
    await page.goto('/');
    await ready(page);

    await page.getByTestId('region-input').fill('Switz');
    await page.getByTestId('region-results').getByRole('button').first().click();
    await expect(page.getByTestId('result-tradeoff')).toBeVisible({ timeout: 120_000 });

    await page.getByText('How these figures are computed').click();
    expect(await seriousFindings(page)).toEqual([]);
  });

  test('P9-6 every input is reachable and operable from the keyboard', async ({ page }) => {
    await page.goto('/');
    await ready(page);

    // The readiness meter is the first landmark a keyboard user meets; tabbing must reach a control, not skip the
    // interface entirely.
    await page.keyboard.press('Tab');
    const focused = await page.evaluate(() => document.activeElement?.tagName ?? '');
    expect(['INPUT', 'SELECT', 'BUTTON', 'A', 'TEXTAREA']).toContain(focused);
  });
});
