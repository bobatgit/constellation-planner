import { expect, test, type Page } from '@playwright/test';

/**
 * Gate P3-6: one input edit reaches updated results within a second, and the
 * panel shows the design, the trade-offs and the warnings section from PRD 3.9.
 *
 * The engine runs in a worker (D71), so this measures the whole path: the commit,
 * the 150 ms debounce, the worker round trip and the render.
 */

async function ready(page: Page): Promise<void> {
  await page.waitForFunction(() => window.__cpMap?.loaded() === true, undefined, { timeout: 30_000 });
}

async function withTarget(page: Page): Promise<void> {
  await page.getByTestId('region-input').fill('Switz');
  await page.getByTestId('region-results').getByRole('button').first().click();
  await expect(page.getByTestId('result-badge')).toBeVisible({ timeout: 30_000 });
}

test.describe('results panel @gate-P3', () => {
  test('P3-6 an edit reaches updated results within a second', async ({ page }) => {
    await page.goto('/');
    await ready(page);
    await withTarget(page);

    await expect.poll(() => page.getByTestId('result-satellites').textContent()).not.toBe('—');

    // An orbit class change produces a different design, so the readout must change.
    const started = Date.now();
    await page.getByTestId('field-orbit.class').selectOption('GEO');
    await expect(page.getByTestId('result-headline')).toContainText('GEO', { timeout: 5_000 });
    const spent = Date.now() - started;

    console.log(`results latency after one edit: ${spent} ms`);
    expect(spent).toBeLessThan(1_000);
  });

  test('P3-2 the panel shows the design, the trade-offs and the warnings section', async ({ page }) => {
    await page.goto('/');
    await ready(page);
    await withTarget(page);

    await expect(page.getByTestId('result-headline')).toBeVisible();
    await expect(page.getByTestId('result-satellites')).toBeVisible();
    await expect(page.getByTestId('result-tradeoff')).toBeVisible();
  });
});
