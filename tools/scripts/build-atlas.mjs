#!/usr/bin/env node
/**
 * Rebuild the committed Walker atlas slice.
 *
 * The builder lives in a vitest test because it uses the TypeScript engine; this
 * script only sets the flag and runs that one file, cross-platform.
 *
 * Usage: node tools/scripts/build-atlas.mjs
 */
import { spawn } from 'node:child_process';
import path from 'node:path';

const REPO_ROOT = path.resolve(import.meta.dirname, '../..');
const VITEST = path.join(REPO_ROOT, 'node_modules/vitest/vitest.mjs');

const child = spawn(
  process.execPath,
  [VITEST, 'run', 'packages/engine/src/orbit/atlas-generate.test.ts', '--reporter=basic'],
  {
    cwd: REPO_ROOT,
    stdio: 'inherit',
    env: { ...process.env, ATLAS_BUILD: '1' },
  },
);

child.on('close', (code) => process.exit(code ?? 1));
