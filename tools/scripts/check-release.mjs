#!/usr/bin/env node
/**
 * Release check, PRD section 13.3 and gate P9-9.
 *
 * Three things a release must be able to say about itself: the release files exist, the NOTICE names every data
 * licence, and no key or generated data set is committed. The fourth thing P9-9 asks for, that a clean clone can
 * rebuild the map file and the place index, cannot be proved from inside the repository, so it is reported as a
 * manual check rather than quietly passed.
 */

import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')), '../..');

const problems = [];
const notes = [];

/** The files a release must carry, PRD 14 Phase 9. */
const REQUIRED_FILES = ['README.md', 'CONTRIBUTING.md', 'NOTICE', 'LICENSE', 'CHANGELOG.md'];

/** Licence phrases the NOTICE must carry, PRD section 13.2. */
const REQUIRED_LICENCES = ['ODbL', 'CC BY 4.0', 'Natural Earth', 'Apache-2.0', 'ITU-R'];

/** Patterns that mean a credential reached the repository. */
const SECRET_PATTERNS = [
  /sk-[A-Za-z0-9]{20,}/,
  /gh[pousr]_[A-Za-z0-9]{20,}/,
  /-----BEGIN [A-Z ]*PRIVATE KEY-----/,
  /x-goog-api-key\s*[:=]\s*['"][^'"]{10,}['"]/i,
  /anthropic-version[\s\S]{0,40}x-api-key\s*[:=]\s*['"][^'"]{10,}['"]/i,
];

/** Generated data that must not be committed; the map extract is exempt by D21. */
const GENERATED_PATHS = [/^data\/places\.sqlite$/i, /^data\/.*\.sqlite$/i, /^fixtures\/.*\.sqlite$/i];
const GENERATED_ALLOWED = [/^fixtures\/places\/test\.sqlite$/];

/** Tracked files, from git. */
function trackedFiles() {
  return execFileSync('git', ['ls-files'], { cwd: ROOT, encoding: 'utf8' })
    .split('\n')
    .filter((line) => line !== '');
}

/**
 * Read a file as text, or undefined when it is binary or absent.
 * @param relative path from the repository root
 * @returns the text
 */
function readText(relative) {
  const full = path.join(ROOT, relative);
  if (!existsSync(full)) {
    return undefined;
  }
  const buffer = readFileSync(full);
  if (buffer.includes(0)) {
    return undefined;
  }
  return buffer.toString('utf8');
}

// 1. Release files.
for (const file of REQUIRED_FILES) {
  if (!existsSync(path.join(ROOT, file))) {
    problems.push(`missing release file: ${file}`);
  }
}

// 2. NOTICE licences.
const notice = readText('NOTICE') ?? '';
for (const licence of REQUIRED_LICENCES) {
  if (!notice.includes(licence)) {
    problems.push(`NOTICE does not name ${licence}`);
  }
}

// 3. Secrets and generated data in the tracked tree.
const files = trackedFiles();
let scanned = 0;
for (const file of files) {
  if (GENERATED_PATHS.some((pattern) => pattern.test(file)) && !GENERATED_ALLOWED.some((pattern) => pattern.test(file))) {
    problems.push(`generated data is committed: ${file}`);
  }
  const text = readText(file);
  if (text === undefined) {
    continue;
  }
  scanned += 1;
  for (const pattern of SECRET_PATTERNS) {
    if (pattern.test(text)) {
      problems.push(`possible credential in ${file} (${pattern.source.slice(0, 24)}…)'`);
      break;
    }
  }
}

notes.push(`scanned ${scanned} tracked text files for credentials`);
notes.push('manual check: a clean clone must rebuild the map extract and the place index, which this script cannot prove');

for (const note of notes) {
  console.log(`check-release: note: ${note}`);
}
if (problems.length > 0) {
  for (const problem of problems) {
    console.error(`check-release: ${problem}`);
  }
  process.exit(1);
}
console.log('check-release: pass');
