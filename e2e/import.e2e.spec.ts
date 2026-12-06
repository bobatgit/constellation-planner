import path from 'node:path';
import { expect, test } from '@playwright/test';

/**
 * Gate P1-3 in the browser: a valid file is previewed and added, a broken file
 * names the field, and an XXE document is refused rather than resolved.
 */

const fixture = (name: string): string => path.resolve('fixtures/imports', name);

test.describe('imports @gate-P1', () => {
  test('P1-3 previews and adds a GeoJSON file', async ({ page }) => {
    await page.goto('/');
    await page.waitForFunction(() => window.__cpFields !== undefined, undefined, { timeout: 30_000 });

    await page.getByTestId('import-file').setInputFiles(fixture('valid.geojson'));
    await expect(page.getByTestId('import-preview')).toContainText('3 targets ready to add');

    await page.getByTestId('import-add').click();
    await expect.poll(() => page.evaluate(() => window.__cpStore?.getState().project.inputs.targets.length)).toBe(3);
    await expect(page.getByTestId('import-preview')).toHaveCount(0);
  });

  test('P1-3 names the field when a coordinate is off the globe', async ({ page }) => {
    await page.goto('/');
    await page.waitForFunction(() => window.__cpFields !== undefined, undefined, { timeout: 30_000 });

    await page.getByTestId('import-file').setInputFiles(fixture('malformed.geojson'));
    await expect(page.getByTestId('import-error')).toContainText('geometry.coordinates');
    await expect.poll(() => page.evaluate(() => window.__cpStore?.getState().project.inputs.targets.length)).toBe(0);
  });

  test('P1-3 refuses an XXE document and adds nothing', async ({ page }) => {
    await page.goto('/');
    await page.waitForFunction(() => window.__cpFields !== undefined, undefined, { timeout: 30_000 });

    await page.getByTestId('import-file').setInputFiles(fixture('xxe.kml'));
    const error = page.getByTestId('import-error');
    await expect(error).toContainText('xxe.kml');
    await expect(error).not.toContainText('root:');
    await expect.poll(() => page.evaluate(() => window.__cpStore?.getState().project.inputs.targets.length)).toBe(0);
  });

  test('P1-3 reads a CSV with a radius column', async ({ page }) => {
    await page.goto('/');
    await page.waitForFunction(() => window.__cpFields !== undefined, undefined, { timeout: 30_000 });

    await page.getByTestId('import-file').setInputFiles(fixture('valid.csv'));
    await expect(page.getByTestId('import-preview')).toContainText('3 targets ready to add');
    await page.getByTestId('import-add').click();
    await expect.poll(() => page.evaluate(() => window.__cpStore?.getState().project.inputs.targets.length)).toBe(3);

    const kinds = await page.evaluate(() =>
      window.__cpStore?.getState().project.inputs.targets.map((target) => target.kind) ?? [],
    );
    // Zurich 25 km and Bern 15 km are circles; Lucerne has no radius, so it is a point.
    expect(kinds.filter((kind) => kind === 'circle')).toHaveLength(2);
    expect(kinds.filter((kind) => kind === 'point')).toHaveLength(1);
  });
});
