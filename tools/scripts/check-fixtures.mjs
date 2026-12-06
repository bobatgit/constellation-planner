#!/usr/bin/env node
/**
 * Gate P0-4: two runs of the geometry generator must produce identical output.
 *
 * Usage: node tools/scripts/check-fixtures.mjs
 */
import { spawn } from 'node:child_process';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';

const GENERATOR = 'tools/generators/geometry/generate_geometry.py';
const PROJECT = 'tools/generators';

/**
 * Run a command and collect its output.
 * @param {string} file executable
 * @param {string[]} args arguments
 * @returns {Promise<{ code: number, stdout: string, stderr: string }>}
 */
function run(file, args) {
  return new Promise((resolve, reject) => {
    const child = spawn(file, args, { stdio: ['ignore', 'pipe', 'pipe'] });
    let stdout = '';
    let stderr = '';
    child.stdout.on('data', (chunk) => (stdout += chunk.toString()));
    child.stderr.on('data', (chunk) => (stderr += chunk.toString()));
    child.on('error', reject);
    child.on('close', (code) => resolve({ code: code ?? 1, stdout, stderr }));
  });
}

/**
 * Run the generator into a given output path, preferring uv.
 * @param {string} outPath
 * @returns {Promise<{ code: number, stdout: string, stderr: string }>}
 */
async function generate(outPath) {
  try {
    return await run('uv', ['run', '--project', PROJECT, 'python', GENERATOR, '--out', outPath]);
  } catch (error) {
    if (error.code !== 'ENOENT') {
      throw error;
    }
    console.warn('check-fixtures: uv not found, trying python -m uv');
    const moduleRun = await run('python', ['-m', 'uv', 'run', '--project', PROJECT, 'python', GENERATOR, '--out', outPath]).catch(() => undefined);
    if (moduleRun !== undefined && moduleRun.code === 0) return moduleRun;
    return run('python', [GENERATOR, '--out', outPath]);
  }
}

/**
 * Extract the printed digest.
 * @param {string} stdout
 * @returns {string}
 */
function digestOf(stdout) {
  const match = /sha256 ([0-9a-f]{64})/.exec(stdout);
  if (match === null || match[1] === undefined) {
    throw new Error(`Generator did not print a digest: ${stdout.trim()}`);
  }
  return match[1];
}

const workDir = await mkdtemp(path.join(tmpdir(), 'cp-fixtures-'));
try {
  const first = path.join(workDir, 'run1.json');
  const second = path.join(workDir, 'run2.json');

  const runOne = await generate(first);
  if (runOne.code !== 0) {
    console.error(`check-fixtures: first run failed\n${runOne.stderr}`);
    process.exit(1);
  }
  const runTwo = await generate(second);
  if (runTwo.code !== 0) {
    console.error(`check-fixtures: second run failed\n${runTwo.stderr}`);
    process.exit(1);
  }

  const digestOne = digestOf(runOne.stdout);
  const digestTwo = digestOf(runTwo.stdout);
  const textOne = await readFile(first, 'utf8');
  const textTwo = await readFile(second, 'utf8');

  if (digestOne !== digestTwo || textOne !== textTwo) {
    console.error(`check-fixtures: FAIL, run1 ${digestOne} run2 ${digestTwo}`);
    process.exit(1);
  }

  const committed = await readFile('fixtures/geometry/golden-geometry.json', 'utf8');
  if (committed !== textOne) {
    console.error('check-fixtures: FAIL, the committed fixture differs from a fresh run');
    process.exit(1);
  }

  console.log(`check-fixtures: pass, two identical runs, sha256 ${digestOne}, committed fixture matches`);
} finally {
  await rm(workDir, { recursive: true, force: true });
}
