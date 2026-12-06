#!/usr/bin/env node
/**
 * End-to-end server harness.
 *
 * Playwright needs a server that behaves like production: HTTP range requests
 * for the PMTiles file (a static dev server does not send 206) and the same
 * origin for tiles, glyphs and fonts. This script builds the web app, then
 * starts the relay on it.
 *
 * Usage: node tools/scripts/serve-e2e.mjs
 */
import { spawn } from 'node:child_process';
import path from 'node:path';

const REPO_ROOT = path.resolve(import.meta.dirname, '../..');
const PORT = process.env['E2E_PORT'] ?? '4173';

/**
 * Run one command to completion.
 * @param {string} file executable
 * @param {string[]} args arguments
 * @param {string} cwd working directory
 * @returns {Promise<number>} exit code
 */
function run(file, args, cwd = REPO_ROOT) {
  return new Promise((resolve, reject) => {
    const child = spawn(file, args, { stdio: 'inherit', cwd });
    child.on('error', reject);
    child.on('close', (code) => resolve(code ?? 1));
  });
}

// Always rebuild: a stale bundle once hid two real bugs behind a cached hash.
const VITE_BIN = path.join(REPO_ROOT, 'apps/web/node_modules/vite/bin/vite.js');
const code = await run(process.execPath, [VITE_BIN, 'build'], path.join(REPO_ROOT, 'apps/web'));
if (code !== 0) {
  throw new Error(`web build failed with exit code ${code}`);
}

const relay = spawn(process.execPath, ['--experimental-strip-types', 'services/relay/src/server.ts'], {
  cwd: REPO_ROOT,
  stdio: 'inherit',
  env: {
    ...process.env,
    PORT,
    HOST: '127.0.0.1',
    WEB_ROOT: path.join(REPO_ROOT, 'apps/web/dist'),
    // The committed fixture index, so place search works without the data job.
    PLACES_INDEX: path.join(REPO_ROOT, 'fixtures/places/test.sqlite'),
  },
});

const shutdown = () => {
  relay.kill();
  process.exit(0);
};
process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
relay.on('close', (code) => process.exit(code ?? 1));
