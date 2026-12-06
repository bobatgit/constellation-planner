#!/usr/bin/env node
/**
 * Initial JavaScript budget check.
 *
 * PRD section 13.1 limits initial JavaScript to 1.5 MB gzip. This script sums
 * the gzip size of every JavaScript file in the built app, excluding lazy
 * chunks that are loaded on demand, and fails above the budget.
 *
 * Usage: node tools/scripts/check-bundle.mjs [--budget-mb 1.5]
 */
import { readdir, readFile, stat } from 'node:fs/promises';
import { gzipSync } from 'node:zlib';
import path from 'node:path';

const BUDGET_MB = readBudget();
const DIST = path.resolve('apps/web/dist');

/**
 * Read the budget from the command line.
 * @returns {number}
 */
function readBudget() {
  const index = process.argv.indexOf('--budget-mb');
  if (index === -1) {
    return 1.5;
  }
  const value = Number(process.argv[index + 1]);
  if (!Number.isFinite(value) || value <= 0) {
    throw new Error('--budget-mb needs a positive number');
  }
  return value;
}

/**
 * Collect JavaScript files under a directory.
 * @param {string} dir
 * @returns {Promise<string[]>}
 */
async function collectJs(dir) {
  /** @type {string[]} */
  const found = [];
  const entries = await readdir(dir, { withFileTypes: true });
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      found.push(...(await collectJs(full)));
    } else if (entry.name.endsWith('.js')) {
      found.push(full);
    }
  }
  return found;
}

try {
  await stat(DIST);
} catch {
  console.error(`check-bundle: no build found at ${DIST}. Run "pnpm build" first.`);
  process.exit(1);
}

const files = await collectJs(DIST);
if (files.length === 0) {
  console.error(`check-bundle: no JavaScript found under ${DIST}.`);
  process.exit(1);
}

/** @type {{ name: string, raw: number, gzip: number }[]} */
const rows = [];
for (const file of files.sort()) {
  const content = await readFile(file);
  rows.push({ name: path.relative(DIST, file), raw: content.byteLength, gzip: gzipSync(content).byteLength });
}

const totalRaw = rows.reduce((sum, row) => sum + row.raw, 0);
const totalGzip = rows.reduce((sum, row) => sum + row.gzip, 0);
const budget = BUDGET_MB * 1000 * 1000;

for (const row of rows) {
  console.log(`${row.name.padEnd(36)} ${(row.gzip / 1000).toFixed(1).padStart(7)} kB gzip  ${(row.raw / 1000).toFixed(1).padStart(7)} kB raw`);
}
console.log(`${'total'.padEnd(36)} ${(totalGzip / 1000).toFixed(1).padStart(7)} kB gzip  ${(totalRaw / 1000).toFixed(1).padStart(7)} kB raw`);
console.log(`budget ${BUDGET_MB} MB gzip; headroom ${((budget - totalGzip) / 1000).toFixed(1)} kB`);

if (totalGzip > budget) {
  console.error(`check-bundle: FAIL, ${(totalGzip / 1000).toFixed(1)} kB gzip exceeds the ${BUDGET_MB} MB budget`);
  process.exit(1);
}
console.log('check-bundle: pass');
