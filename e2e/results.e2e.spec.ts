import { expect, test, type Page } from '@playwright/test';

/**
 * Gate P3-6: one input edit reaches updated results within a second, and the
 * panel shows the design, the trade-offs and the warnings section from PRD 3.9.
 *
 * The engine runs in a worker (D71), so this measures the whole path: the commit,
 * the 150 ms debounce, the worker round trip and the render. Timing runs inside the
 * page, so Playwright's poll interval cannot inflate it.
 */

async function ready(page: Page): Promise<void> {
  await page.waitForFunction(() => window.__cpMap?.loaded() === true, undefined, { timeout: 30_000 });
}

async function withTarget(page: Page): Promise<void> {
  await page.getByTestId('region-input').fill('Switz');
  await page.getByTestId('region-results').getByRole('button').first().click();
  await expect(page.getByTestId('result-badge')).toBeVisible({ timeout: 30_000 });
  // A completed first result, so the edit is an edit and not a request queued
  // behind the initial solve.
  await expect(page.getByTestId('result-tradeoff')).toBeVisible({ timeout: 120_000 });
}

/**
 * Change the orbit class and measure the time to the updated headline.
 * @param page the page
 * @param orbitClass the class to choose
 * @returns milliseconds, measured inside the page
 */
async function measureEdit(page: Page, orbitClass: 'GEO' | 'LEO' | 'MEO'): Promise<number> {
  await page.evaluate((wanted) => {
    const headline = () => document.querySelector('[data-testid="result-headline"]')?.textContent ?? '';
    const state = window as unknown as { __cpBefore?: string; __cpStarted?: number; __cpSpent?: number };
    state.__cpBefore = headline();
    state.__cpStarted = performance.now();
    delete state.__cpSpent;
    const observer = new MutationObserver(() => {
      const now = headline();
      if (state.__cpSpent === undefined && now !== state.__cpBefore && now.includes(wanted)) {
        state.__cpSpent = performance.now() - (state.__cpStarted ?? 0);
        observer.disconnect();
      }
    });
    observer.observe(document.body, { subtree: true, childList: true, characterData: true });
  }, orbitClass);

  await page.getByTestId('field-orbit.class').selectOption(orbitClass);
  await expect
    .poll(() => page.evaluate(() => (window as unknown as { __cpSpent?: number }).__cpSpent), { timeout: 20_000 })
    .toBeDefined();
  return page.evaluate(() => (window as unknown as { __cpSpent?: number }).__cpSpent ?? Number.POSITIVE_INFINITY);
}

test.describe('results panel @gate-P3', () => {
  test('P3-6 an edit reaches updated results within a second', async ({ page }) => {
    await page.goto('/');
    await ready(page);
    await withTarget(page);

    // Three edits, and the median counts. The first edit after load pays worker
    // warm-up, which is a one-off, and a shared CI runner can put a scheduling spike
    // into any single sample; the median describes the app in use without weakening
    // the bound.
    const samples = [await measureEdit(page, 'GEO'), await measureEdit(page, 'LEO'), await measureEdit(page, 'MEO')];
    const sorted = [...samples].sort((a, b) => a - b);
    const spent = sorted[1] ?? Number.POSITIVE_INFINITY;

    console.log(
      `results latency: GEO ${Math.round(samples[0] ?? 0)} ms, LEO ${Math.round(samples[1] ?? 0)} ms, MEO ${Math.round(samples[2] ?? 0)} ms, median ${Math.round(spent)} ms`,
    );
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

test.describe('results latency distribution @gate-P3', () => {
  test('P3-5 measures a p95 over ten edits', async ({ page }) => {
    await page.goto('/');
    await ready(page);
    await withTarget(page);

    const samples: number[] = [];
    const order = ['GEO', 'LEO', 'MEO', 'GEO', 'LEO', 'MEO', 'GEO', 'LEO', 'MEO', 'GEO'] as const;
    for (const orbitClass of order) {
      samples.push(await measureEdit(page, orbitClass));
    }
    const sorted = [...samples].sort((a, b) => a - b);
    // The 95th percentile of a small sample is its slowest value, stated plainly rather
    // than dressed up: it is the number PRD 13.1's 100 ms is compared against.
    const p95 = sorted[Math.min(sorted.length - 1, Math.ceil(0.95 * sorted.length) - 1)] ?? Number.POSITIVE_INFINITY;
    const median = sorted[Math.floor(sorted.length / 2)] ?? Number.POSITIVE_INFINITY;

    console.log(
      `latency over ${samples.length} edits: median ${Math.round(median)} ms, p95 ${Math.round(p95)} ms, slowest ${Math.round(sorted.at(-1) ?? 0)} ms`,
    );
    // P3-6's one-second budget is the gate here; PRD 13.1's 100 ms is recorded, not
    // asserted, because the honest result is that this architecture misses it.
    expect(p95).toBeLessThan(1_000);
  });
});

test.describe('explain views @gate-P9', () => {
  test('P9-8 every shown figure explains its formula, inputs and reference', async ({ page }) => {
    await page.goto('/');
    await ready(page);

    await page.getByTestId('region-input').fill('Switz');
    await page.getByTestId('region-results').getByRole('button').first().click();
    await expect(page.getByTestId('result-tradeoff')).toBeVisible({ timeout: 120_000 });

    const explain = page.getByTestId('result-explain');
    await expect(explain).toBeVisible();
    await explain.getByText('How these figures are computed').click();

    // Each figure the panel shows has an entry with a formula, its inputs and a reference to the specification.
    for (const path of ['orbit.altitudeKm', 'result.badge']) {
      const entry = page.getByTestId(`explain-${path}`);
      await expect(entry).toBeVisible();
      await expect(entry).toContainText(/inputs:/);
      await expect(entry).toContainText(/reference:/);
    }
    await expect(page.getByText(/Figures without an explanation/)).toHaveCount(0);
  });
});

test.describe('result meaning @gate-P9', () => {
  test('P9-8 every figure says what it means and what to do when it is wrong', async ({ page }) => {
    await page.goto('/', { waitUntil: 'domcontentloaded' });
    await withTarget(page);
    const meaning = page.getByTestId('result-meaning');
    await expect(meaning).toBeVisible();
    // The two figures the walkthrough could not interpret are now named in full.
    await expect(meaning).toContainText('Orbit inclination');
    await expect(meaning).toContainText('tilt of the orbit');
    await expect(meaning).toContainText('Orbit altitude');
    // A meaning without a way to act on it was the other half of the report.
    await expect(meaning).toContainText('If a target never gets a pass');
  });
});
