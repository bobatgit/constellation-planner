import { expect, test } from '@playwright/test';

/**
 * Layout regressions found by hand at 200 % zoom: the drawing toolbar left the map, and the shell could not scroll.
 * Both are measured against the box they belong to, so the assertions fail on the old behaviour rather than passing on
 * any layout at all.
 */
test.describe('layout at a small viewport @gate-P9', () => {
  test.setTimeout(30_000);

  test('the drawing toolbar sits inside the map pane', async ({ page }) => {
    await page.goto('/', { waitUntil: 'domcontentloaded' });
    const centre = await page.getByTestId('centre').boundingBox();
    const toolbar = await page.locator('.draw-toolbar').boundingBox();
    expect(centre).not.toBeNull();
    expect(toolbar).not.toBeNull();
    // Anchored to the page, the toolbar's left edge was the viewport's, not the pane's.
    expect(toolbar!.x).toBeGreaterThanOrEqual(centre!.x);
    expect(toolbar!.y).toBeGreaterThanOrEqual(centre!.y);
    expect(toolbar!.x + toolbar!.width).toBeLessThanOrEqual(centre!.x + centre!.width + 1);
  });

  test('a narrow window can scroll to the panels instead of losing them', async ({ page }) => {
    await page.setViewportSize({ width: 900, height: 600 });
    await page.goto('/', { waitUntil: 'domcontentloaded' });
    // The panels used to be display:none below 1280 px, so they were neither visible nor scrollable.
    await expect(page.getByTestId('left-panel')).toBeVisible();
    await expect(page.getByTestId('right-panel')).toBeVisible();

    // Results belong next to the map, so they come before the inputs when stacked.
    const results = await page.getByTestId('right-panel').boundingBox();
    const inputs = await page.getByTestId('left-panel').boundingBox();
    expect(results!.y).toBeLessThan(inputs!.y);

    // The collapse reported by hand: the inputs panel was 81 px tall while holding 2097 px of fields, so its text drew
    // over the panel below it. A panel must now contain its own content and the two must not intersect.
    const geometry = await page.evaluate(() => {
      const left = document.querySelector('[data-testid="left-panel"]') as HTMLElement;
      const right = document.querySelector('[data-testid="right-panel"]') as HTMLElement;
      const l = left.getBoundingClientRect();
      const r = right.getBoundingClientRect();
      return {
        contained: left.scrollHeight - left.clientHeight,
        overlap: Math.max(0, Math.min(l.bottom, r.bottom) - Math.max(l.top, r.top)),
      };
    });
    expect(geometry.contained).toBeLessThanOrEqual(2);
    expect(geometry.overlap).toBe(0);
    const scrollable = await page.evaluate(() => {
      const shell = document.querySelector('.app-shell');
      if (!shell) return { found: false, overflows: false, scrolls: false };
      const overflows = shell.scrollHeight > shell.clientHeight + 1;
      shell.scrollTop = shell.scrollHeight;
      return { found: true, overflows, scrolls: shell.scrollTop > 0 };
    });
    expect(scrollable.found).toBe(true);
    expect(scrollable.overflows).toBe(true);
    expect(scrollable.scrolls).toBe(true);
  });
});
