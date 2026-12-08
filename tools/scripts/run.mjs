#!/usr/bin/env node
/**
 * Sequential task runner.
 *
 * Package scripts hold one command each so no shell operators are needed and
 * the same scripts work in cmd.exe, PowerShell, Git Bash and Linux CI. This
 * runner chains them.
 *
 * Usage: node tools/scripts/run.mjs <task>
 */
import { spawn } from 'node:child_process';

/** @type {Record<string, string[]>} */
const TASKS = {
  lint: ['lint:eslint', 'lint:zones', 'lint:purity'],
  release: ['check:gates', 'check:release', 'check:licences'],
  verify: ['lint', 'typecheck', 'test', 'build', 'bundle', 'release'],
  gate: ['verify', 'e2e'],
};

const PNPM_JS = process.env['npm_execpath'];

/**
 * Build the command that runs one package script.
 *
 * Node on Windows refuses to spawn a .cmd shim without a shell, so the runner
 * re-enters the pnpm JavaScript entry point that npm_execpath points at when
 * this file itself was started by pnpm.
 * @param {string} script the package script name
 * @returns {{ file: string, args: string[], shell?: boolean }}
 */
function commandFor(script) {
  if (PNPM_JS !== undefined && (PNPM_JS.endsWith('.js') || PNPM_JS.endsWith('.cjs'))) {
    return { file: process.execPath, args: [PNPM_JS, 'run', script] };
  }
  return { file: 'pnpm', args: ['run', script], shell: process.platform === 'win32' };
}

/**
 * Run one package script and resolve when it exits.
 * @param {string} script
 * @returns {Promise<number>}
 */
function runScript(script) {
  return new Promise((resolve, reject) => {
    const { file, args, shell } = commandFor(script);
    const child = spawn(file, args, shell === undefined ? { stdio: 'inherit' } : { stdio: 'inherit', shell });
    child.on('error', reject);
    child.on('close', (code) => resolve(code ?? 1));
  });
}

/**
 * Run one task name or script name.
 * @param {string} name
 * @returns {Promise<number>}
 */
async function run(name) {
  const steps = TASKS[name];
  if (steps === undefined) {
    return runScript(name);
  }
  for (const step of steps) {
    const code = await run(step);
    if (code !== 0) {
      return code;
    }
  }
  return 0;
}

const task = process.argv[2];
if (task === undefined) {
  console.error(`Usage: node tools/scripts/run.mjs <task>\nTasks: ${Object.keys(TASKS).join(', ')}`);
  process.exit(2);
}

process.exitCode = await run(task);
