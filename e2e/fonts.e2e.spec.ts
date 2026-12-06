import { expect, test } from '@playwright/test';

/**
 * Gate P1-14: every script renders from a local font, with no missing glyphs.
 * The specimen page is independent of map data (docs/phase-1-plan.md, D21).
 */

const ROWS = [
  ['latin', 'Noto Sans', 'Constellation Planner'],
  ['cyrillic', 'Noto Sans', 'Спутниковая группировка'],
  ['greek', 'Noto Sans', 'Δορυφορικός αστερισμός'],
  ['arabic', 'Noto Sans Arabic', 'كوكبة الأقمار الصناعية'],
  ['hebrew', 'Noto Sans Hebrew', 'קבוצת כוכבים מלאכותיים'],
  ['devanagari', 'Noto Sans Devanagari', 'उपग्रह नक्षत्र'],
  ['thai', 'Noto Sans Thai', 'กลุ่มดาวเทียม'],
  ['han', 'Noto Sans SC', '卫星星座规划'],
] as const;

test.describe('script coverage @gate-P1', () => {
  test('P1-14 eight scripts render from local fonts', async ({ page }) => {
    const external: string[] = [];
    await page.route('**/*', async (route) => {
      if (!route.request().url().startsWith('http://127.0.0.1:4173')) {
        external.push(route.request().url());
        await route.abort();
        return;
      }
      await route.continue();
    });

    await page.goto('/?specimen=1');
    await expect(page.getByTestId('specimen')).toBeVisible();

    for (const [script, family, text] of ROWS) {
      const row = page.getByTestId(`specimen-${script}`);
      await expect(row).toBeVisible();
      await expect(row).toContainText(text);

      const loaded = await page.evaluate(
        async ({ face, sample }) => {
          await document.fonts.load(`24px "${face}"`, sample);
          return document.fonts.check(`24px "${face}"`, sample);
        },
        { face: family, sample: text },
      );
      expect(loaded, `${family} must load for ${script}`).toBe(true);
    }

    expect(external).toEqual([]);
    // Pixel baselines are per project and platform, and only the Chromium one is
    // committed, so the comparison runs there; the assertions above run everywhere.
    if (test.info().project.name === 'chromium' && process.platform === 'win32') {
      await expect(page.getByTestId('specimen')).toHaveScreenshot('specimen.png');
    }
  });
});
