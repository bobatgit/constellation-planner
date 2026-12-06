import { defineConfig, devices } from '@playwright/test';

const BASE_URL = 'http://127.0.0.1:4173';

/**
 * Browsers to run. Chromium runs on every push; the nightly workflow sets
 * PW_BROWSERS to firefox, webkit and edge (D25).
 */
const requested = (process.env['PW_BROWSERS'] ?? 'chromium')
  .split(',')
  .map((name) => name.trim().toLowerCase())
  .filter((name) => name !== '');

const PROJECTS = requested.map((name) => {
  if (name === 'firefox') {
    // Headless Linux Firefox ships with WebGL off, so MapLibre cannot create a
    // context and the map never loads. Software rendering turns it on.
    return {
      name: 'firefox',
      use: {
        ...devices['Desktop Firefox'],
        // Headless Linux Firefox has no reliable GL; PW_HEADED runs it under Xvfb.
        headless: process.env['PW_HEADED'] !== '1',
        launchOptions: {
          firefoxUserPrefs: {
            'webgl.force-enabled': true,
            'webgl.disabled': false,
            'webgl.disable-fail-if-major-performance-caveat': true,
            'gfx.webrender.software': true,
            'layers.acceleration.disabled': true,
          },
        },
      },
    };
  }
  if (name === 'webkit') {
    return { name: 'webkit', use: { ...devices['Desktop Safari'] } };
  }
  if (name === 'edge') {
    return { name: 'edge', use: { ...devices['Desktop Edge'], channel: 'msedge' } };
  }
  return { name: 'chromium', use: { ...devices['Desktop Chrome'] } };
});

export default defineConfig({
  testDir: './e2e',
  fullyParallel: true,
  forbidOnly: process.env['CI'] !== undefined,
  retries: process.env['CI'] !== undefined ? 2 : 0,
  reporter: process.env['CI'] !== undefined ? [['github'], ['html', { open: 'never' }]] : [['list']],
  expect: {
    toHaveScreenshot: { maxDiffPixelRatio: 0.01 },
  },
  use: {
    baseURL: BASE_URL,
    trace: 'on-first-retry',
  },
  projects: PROJECTS,
  // Firefox opens many parallel connections to the relay and starves under the
  // default worker count, so its suite runs serially; the others stay parallel.
  ...(requested.includes('firefox') ? { workers: 1 } : {}),
  // The relay serves the built app, so range requests behave as in production.
  webServer: {
    command: 'node tools/scripts/serve-e2e.mjs',
    url: `${BASE_URL}/healthz`,
    reuseExistingServer: false,
    timeout: 240_000,
  },
});
