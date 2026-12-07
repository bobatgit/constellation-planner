import { expect, test, type Page } from '@playwright/test';

/**
 * Gate P8-7's control half: the dialog prepares the bundle from the current design and offers each file with
 * its size, and a download delivers the file's own text rather than an empty blob.
 */

async function ready(page: Page): Promise<void> {
  await page.waitForFunction(() => window.__cpMap?.loaded() === true, undefined, { timeout: 30_000 });
}

test.describe('export dialog @gate-P8', () => {
  test('P8-7 prepares the bundle and offers each file', async ({ page }) => {
    await page.goto('/');
    await ready(page);

    // A design needs a target before anything design-dependent can be exported.
    await page.getByTestId('region-input').fill('Switz');
    await page.getByTestId('region-results').getByRole('button').first().click();
    await expect(page.getByTestId('result-tradeoff')).toBeVisible({ timeout: 120_000 });

    await page.getByTestId('export-prepare').click();
    const files = page.getByTestId('export-files');
    await expect(files).toBeVisible({ timeout: 60_000 });
    await expect(page.getByTestId('export-targets.csv')).toBeVisible();
    await expect(page.getByTestId('export-report.svg')).toBeVisible();
    await expect(page.getByTestId('export-design.tle')).toBeVisible();
  });

  test('P8-7 delivers the file text, not an empty download', async ({ page }) => {
    await page.goto('/');
    await ready(page);

    await page.getByTestId('region-input').fill('Switz');
    await page.getByTestId('region-results').getByRole('button').first().click();
    await expect(page.getByTestId('result-tradeoff')).toBeVisible({ timeout: 120_000 });

    await page.getByTestId('export-prepare').click();
    const link = page.getByTestId('export-targets.csv');
    await expect(link).toBeVisible({ timeout: 60_000 });

    const [download] = await Promise.all([page.waitForEvent('download'), link.click()]);
    const stream = await download.createReadStream();
    const chunks: Buffer[] = [];
    for await (const chunk of stream) {
      chunks.push(chunk as Buffer);
    }
    const text = Buffer.concat(chunks).toString('utf8');
    // The BOM is what makes a spreadsheet read the file as UTF-8, and the header proves the content.
    expect(text.startsWith('\uFEFF')).toBe(true);
    expect(text).toContain('longitude (deg)');
  });
});
