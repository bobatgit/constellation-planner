#!/usr/bin/env node
/**
 * Engine purity scan.
 *
 * Gate P0-7 forbids browser globals and non-deterministic sources in the
 * engine. dependency-cruiser catches import edges; this scan catches direct
 * use of the environment inside the engine sources.
 *
 * Usage: node tools/scripts/check-purity.mjs [directory]
 */
import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';

/** Each rule name and the pattern that must not appear. */
const RULES = [
  { name: 'dom-global', pattern: /\bwindow\b/ },
  { name: 'dom-global', pattern: /\bdocument\b/ },
  { name: 'dom-global', pattern: /\bnavigator\b/ },
  { name: 'storage', pattern: /\blocalStorage\b/ },
  { name: 'storage', pattern: /\bsessionStorage\b/ },
  { name: 'network', pattern: /\bfetch\s*\(/ },
  { name: 'network', pattern: /\bXMLHttpRequest\b/ },
  { name: 'non-determinism', pattern: /\bMath\.random\b/ },
  { name: 'non-determinism', pattern: /\bDate\.now\b/ },
  { name: 'non-determinism', pattern: /\bperformance\.now\b/ },
  { name: 'non-determinism', pattern: /\bnew Date\s*\(/ },
  { name: 'dom-global', pattern: /\brequestAnimationFrame\b/ },
  { name: 'dom-global', pattern: /\bgetComputedStyle\b/ },
];

const target = path.resolve(process.argv[2] ?? 'packages/engine/src');

/**
 * Remove line comments and block comments so prose cannot trip a rule.
 * @param {string} source file text
 * @returns {string} text with comments blanked out
 */
function stripComments(source) {
  return source
    .replace(/\/\*[\s\S]*?\*\//g, (match) => match.replace(/[^\n]/g, ' '))
    .replace(/(^|[^:])\/\/[^\n]*/g, (match, prefix) => prefix + ' '.repeat(match.length - prefix.length));
}

/**
 * Collect TypeScript sources, skipping tests.
 * @param {string} dir
 * @returns {Promise<string[]>}
 */
async function collect(dir) {
  /** @type {string[]} */
  const found = [];
  const entries = await readdir(dir, { withFileTypes: true });
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      found.push(...(await collect(full)));
    } else if (entry.name.endsWith('.ts') && !entry.name.endsWith('.test.ts') && !entry.name.endsWith('.spec.ts')) {
      found.push(full);
    }
  }
  return found;
}

const files = await collect(target);
/** @type {string[]} */
const problems = [];

for (const file of files) {
  const source = stripComments(await readFile(file, 'utf8'));
  const lines = source.split('\n');
  lines.forEach((line, index) => {
    for (const rule of RULES) {
      if (rule.pattern.test(line)) {
        problems.push(`${path.relative(process.cwd(), file)}:${index + 1} ${rule.name} ${rule.pattern}`);
      }
    }
  });
}

if (problems.length > 0) {
  console.error(`check-purity: FAIL, ${problems.length} violation(s) in ${path.relative(process.cwd(), target)}`);
  for (const problem of problems) {
    console.error(`  ${problem}`);
  }
  process.exit(1);
}

console.log(`check-purity: pass, ${files.length} file(s) scanned in ${path.relative(process.cwd(), target)}`);
