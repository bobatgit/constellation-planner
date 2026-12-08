#!/usr/bin/env node
/**
 * Licence check, PRD section 13.3 and gate P9-5.
 *
 * Every dependency must be GPL-3.0-compatible. The allow-list is deliberate and short: permissive licences that
 * impose nothing on the project's own licence, and MPL-2.0, which is compatible through its secondary-licence
 * clause. Anything else is reported for a decision rather than assumed acceptable, and an unknown licence is a
 * failure rather than a warning.
 */

import { execFileSync } from 'node:child_process';

/** Licences this project can carry, with the reason each is on the list. */
const ALLOWED = new Map([
  ['MIT', 'permissive'],
  ['ISC', 'permissive'],
  ['BSD-2-Clause', 'permissive'],
  ['BSD-3-Clause', 'permissive'],
  ['Apache-2.0', 'permissive, patent grant'],
  ['0BSD', 'permissive'],
  ['BlueOak-1.0.0', 'permissive'],
  ['CC0-1.0', 'public domain dedication'],
  ['Unlicense', 'public domain dedication'],
  ['Python-2.0', 'permissive'],
  ['MPL-2.0', 'GPL-compatible through the secondary-licence clause'],
]);

/**
 * Read the installed licence inventory from pnpm.
 * @returns a map from licence to the packages carrying it
 */
function inventory() {
  const output = execFileSync('pnpm', ['licenses', 'list', '--json'], {
    encoding: 'utf8',
    shell: process.platform === 'win32',
    maxBuffer: 32 * 1024 * 1024,
  });
  return JSON.parse(output);
}

const licences = inventory();
const problems = [];
let packages = 0;

for (const [licence, entries] of Object.entries(licences)) {
  const names = entries.map((entry) => entry.name);
  packages += names.length;
  // A package can declare several licences as an SPDX expression; "MIT OR Apache-2.0" is satisfied by MIT.
  const alternatives = licence.split(/\s+OR\s+/i).map((part) => part.trim());
  const allowed = alternatives.some((alternative) => ALLOWED.has(alternative));
  if (allowed) {
    const reason = alternatives.map((alternative) => ALLOWED.get(alternative)).find((value) => value !== undefined);
    console.log(`check-licences: allowed: ${licence} (${reason}) — ${names.length} package(s)`);
    continue;
  }
  problems.push(`${licence}: ${names.slice(0, 5).join(', ')}${names.length > 5 ? `, and ${names.length - 5} more` : ''}`);
}

console.log(`check-licences: ${packages} packages across ${Object.keys(licences).length} licence(s)`);
if (problems.length > 0) {
  for (const problem of problems) {
    console.error(`check-licences: not allowed: ${problem}`);
  }
  process.exit(1);
}
console.log('check-licences: pass');
