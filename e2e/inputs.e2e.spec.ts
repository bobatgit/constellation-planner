import { expect, test } from '@playwright/test';

/**
 * Gate P1-4, form half: every field in the catalogue has a control, the two
 * conditional groups appear when their mode is chosen, and the "Assumed" badge
 * is data that clears when the user sets the value.
 */

/** Fields that only appear once their mode is selected. */
const CONDITIONAL = [
  'coverage.maxGapMin',
  'coverage.minContactMin',
  'comms.users',
  'comms.activity',
  'comms.storeForward.mbPerTerminalDay',
  'comms.storeForward.maxLatencyMin',
];

test.describe('input forms @gate-P1', () => {
  test('P1-4 renders a control for every catalogued field', async ({ page }) => {
    await page.goto('/');
    await page.waitForFunction(() => window.__cpFields !== undefined, undefined, { timeout: 30_000 });

    const fields = await page.evaluate(() => window.__cpFields ?? []);
    expect(fields.length).toBeGreaterThan(15);

    for (const id of fields) {
      if (id.startsWith('targets.') || CONDITIONAL.includes(id)) {
        continue;
      }
      await expect(page.getByTestId(`field-${id}`), `control for ${id}`).toBeVisible();
    }
  });

  test('P1-4 shows the conditional fields once their mode is chosen', async ({ page }) => {
    await page.goto('/');
    await page.waitForFunction(() => window.__cpFields !== undefined, undefined, { timeout: 30_000 });

    await expect(page.getByTestId('field-coverage.nInView')).toBeVisible();
    await page.getByTestId('field-coverage.mode').selectOption('windows');
    await expect(page.getByTestId('field-coverage.maxGapMin')).toBeVisible();
    await expect(page.getByTestId('field-coverage.minContactMin')).toBeVisible();

    // Demand fields appear once a downlink exists, because comms must be valid.
    await expect(page.getByTestId('field-comms.users')).toHaveCount(0);
    const downlink = page.getByTestId('field-comms.downlinkMHz');
    await downlink.fill('2000');
    await downlink.press('Tab');
    await expect
      .poll(() => page.evaluate(() => window.__cpStore?.getState().project.inputs.comms !== undefined))
      .toBe(true);
    await expect(page.getByTestId('field-comms.users')).toBeVisible();

    await expect(page.getByTestId('field-comms.storeForward.mbPerTerminalDay')).toHaveCount(0);
    await page.getByTestId('field-comms.linkType').selectOption('storeForward');
    await expect(page.getByTestId('field-comms.storeForward.mbPerTerminalDay')).toBeVisible();
    await expect(page.getByTestId('field-comms.storeForward.maxLatencyMin')).toBeVisible();
  });

  test('P1-6 the assumed badge is data and clears when the user sets the field', async ({ page }) => {
    await page.goto('/');
    await page.waitForFunction(() => window.__cpFields !== undefined, undefined, { timeout: 30_000 });

    const badge = page.getByTestId('assumed-coverage.nInView');
    await expect(badge).toBeVisible();

    const input = page.getByTestId('field-coverage.nInView');
    await input.fill('2');
    await input.blur();

    await expect(badge).toHaveCount(0);
    await expect
      .poll(() => page.evaluate(() => window.__cpStore?.getState().project.assumed.includes('coverage.nInView')))
      .toBe(false);
  });

  test('P1-4 rejects an out-of-range value and refuses to store it', async ({ page }) => {
    await page.goto('/');
    await page.waitForFunction(() => window.__cpFields !== undefined, undefined, { timeout: 30_000 });

    const elevation = page.getByTestId('field-minElevationDeg');
    await elevation.fill('90');
    await elevation.blur();

    await expect(page.getByRole('alert')).toContainText('between 0 and 60 degrees');
    const stored = await page.evaluate(() => {
      const inputs = window.__cpStore?.getState().project.inputs as { minElevationDeg?: number };
      return inputs.minElevationDeg;
    });
    expect(stored).toBeUndefined();
  });
});
