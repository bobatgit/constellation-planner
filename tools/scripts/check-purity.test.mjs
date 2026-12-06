import { spawnSync } from 'node:child_process';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';

const SCRIPT = path.resolve('tools/scripts/check-purity.mjs');

/** Directories created by a test, removed afterwards. */
const created = [];

afterEach(async () => {
  for (const dir of created.splice(0)) {
    await rm(dir, { recursive: true, force: true });
  }
});

/**
 * Run the scanner against a directory.
 * @param {string} dir
 * @returns {{ status: number, output: string }}
 */
function scan(dir) {
  const result = spawnSync(process.execPath, [SCRIPT, dir], { encoding: 'utf8' });
  return { status: result.status ?? 1, output: `${result.stdout}${result.stderr}` };
}

describe('engine purity scan @gate-P0', () => {
  test('accepts pure engine code', async () => {
    const dir = await mkdtemp(path.join(tmpdir(), 'cp-purity-clean-'));
    created.push(dir);
    await writeFile(path.join(dir, 'ok.ts'), 'export const add = (a: number, b: number): number => a + b;\n');
    const result = scan(dir);
    expect(result.output).toContain('check-purity: pass');
    expect(result.status).toBe(0);
  });

  test('rejects a browser global', async () => {
    const dir = await mkdtemp(path.join(tmpdir(), 'cp-purity-dom-'));
    created.push(dir);
    await writeFile(path.join(dir, 'bad.ts'), 'export const w = window.innerWidth;\n');
    const result = scan(dir);
    expect(result.status).toBe(1);
    expect(result.output).toContain('dom-global');
  });

  test('rejects a non-deterministic source', async () => {
    const dir = await mkdtemp(path.join(tmpdir(), 'cp-purity-random-'));
    created.push(dir);
    await writeFile(path.join(dir, 'bad.ts'), 'export const r = Math.random();\n');
    const result = scan(dir);
    expect(result.status).toBe(1);
    expect(result.output).toContain('non-determinism');
  });

  test('rejects a timer read', async () => {
    const dir = await mkdtemp(path.join(tmpdir(), 'cp-purity-time-'));
    created.push(dir);
    await writeFile(path.join(dir, 'bad.ts'), 'export const t = () => Date.now();\n');
    const result = scan(dir);
    expect(result.status).toBe(1);
    expect(result.output).toContain('non-determinism');
  });

  test('ignores comments that mention a banned name', async () => {
    const dir = await mkdtemp(path.join(tmpdir(), 'cp-purity-comment-'));
    created.push(dir);
    await writeFile(path.join(dir, 'ok.ts'), '/** Never read window here. */\nexport const x = 1;\n');
    const result = scan(dir);
    expect(result.status).toBe(0);
  });
});
