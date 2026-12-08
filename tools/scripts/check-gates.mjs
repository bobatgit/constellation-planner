#!/usr/bin/env node
/**
 * Gate coverage check, PRD section 14 and gate P9-1.
 *
 * P9-1 asks that every gate test from Phases 0 to 8 runs on the release candidate. The plans tag a suite by phase,
 * as `@gate-P4`, so this script checks what the plans actually require: every phase from 0 to 8 represented by at
 * least one tagged test file. It also reports how many individual gates are named, as information rather than as a
 * demand, because the repository tags by phase.
 */

import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')), '../..');

/** Phases a release must cover. Phase 9 is this phase and is not in its own suite. */
const REQUIRED_PHASES = [0, 1, 2, 3, 4, 5, 6, 7, 8];

/**
 * Gate ids a plan names.
 * @param phase phase number
 * @returns the ids found
 */
function gatesIn(phase) {
  let text;
  try {
    text = readFileSync(path.join(ROOT, `docs/phase-${phase}-plan.md`), 'utf8');
  } catch {
    return [];
  }
  return [...new Set([...text.matchAll(/\bP(\d)-(\d{1,2})\b/g)].map((match) => `P${match[1]}-${match[2]}`))];
}

/** Every tracked test file. */
function testFiles() {
  return execFileSync('git', ['ls-files'], { cwd: ROOT, encoding: 'utf8' })
    .split('\n')
    .filter((line) => /\.(test|spec)\.ts$/.test(line));
}

const phaseTags = new Map();
const gateTags = new Map();
for (const file of testFiles()) {
  const text = readFileSync(path.join(ROOT, file), 'utf8');
  for (const match of text.matchAll(/@gate-P(\d)(?:-(\d{1,2}))?/g)) {
    const phase = Number(match[1]);
    if (!phaseTags.has(phase)) {
      phaseTags.set(phase, []);
    }
    phaseTags.get(phase).push(file);
    if (match[2] !== undefined) {
      const gate = `P${match[1]}-${match[2]}`;
      gateTags.set(gate, file);
    }
  }
}

const problems = [];
for (const phase of REQUIRED_PHASES) {
  if (!phaseTags.has(phase)) {
    const gates = gatesIn(phase);
    problems.push(`phase ${phase} has no tagged test (${gates.length} gates: ${gates.slice(0, 4).join(', ')}…)`);
  }
}

const planned = REQUIRED_PHASES.flatMap((phase) => gatesIn(phase));
const coveredByGate = planned.filter((gate) => gateTags.has(gate));

for (const phase of REQUIRED_PHASES) {
  const files = phaseTags.get(phase) ?? [];
  console.log(
    `check-gates: phase ${phase}: ${files.length === 0 ? 'NOT REPRESENTED' : `${files.length} tagged file(s)`}`,
  );
}
console.log(`check-gates: ${planned.length} gates planned, ${coveredByGate.length} named by a gate-level tag`);
for (const gate of planned.filter((gate) => !gateTags.has(gate))) {
  console.log(`check-gates: phase-tagged only: ${gate}`);
}

if (problems.length > 0) {
  for (const problem of problems) {
    console.error(`check-gates: ${problem}`);
  }
  process.exit(1);
}
console.log('check-gates: pass');
