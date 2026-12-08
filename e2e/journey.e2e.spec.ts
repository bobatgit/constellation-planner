import { expect, test, type Page } from '@playwright/test';

/**
 * Gate P9-3: the key journey from PRD 1, an empty project through to an export, in whatever browser runs the suite.
 *
 * The test asserts the milestones a user would notice rather than the internals: a target exists, a design is sized,
 * the design is verified, and a file arrives with the content the dialog promised.
 */

async function ready(page: Page): Promise<void> {
  await page.waitForFunction(() => window.__cpMap?.loaded() === true, undefined, { timeout: 30_000 });
}

test.describe('key journey @gate-P9', () => {
  test('P9-3 an empty project reaches a sized design and a downloaded export', async ({ page }) => {
    await page.goto('/');
    await ready(page);

    // An empty project says so rather than showing a design it does not have.
    await expect(page.getByTestId('result-badge')).toContainText(/no design/i);

    // A target, from the place index rather than a coordinate the test invents.
    await page.getByTestId('region-input').fill('Switz');
    await page.getByTestId('region-results').getByRole('button').first().click();
    await expect
      .poll(() => page.evaluate(() => window.__cpStore?.getState().project.inputs.targets.length ?? 0))
      .toBeGreaterThan(0);

    // A design, sized and shown.
    await expect(page.getByTestId('result-tradeoff')).toBeVisible({ timeout: 120_000 });
    await expect(page.getByTestId('result-satellites')).not.toHaveText('—');
    await expect(page.getByTestId('result-badge')).toContainText(/estimated|verified|differs/i);

    // A file, with the header it promised.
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
    expect(text).toContain('longitude (deg)');
    expect(text).toContain('latitude (deg)');
  });
});
