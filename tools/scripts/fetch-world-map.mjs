#!/usr/bin/env node
/**
 * Cut the world base map from the OpenFreeMap planet archive.
 *
 * The PRD's full map is a zoom 0-12 cut, which is 10-20 GB and takes hours, so it is a deferred job. This script builds
 * the smaller world extract that ships with the app: enough zoom for coastlines, borders, cities and roads at region
 * scale, in a file small enough to commit. The app reads the archive's own deepest zoom, so a deeper cut can replace it
 * without a code change.
 *
 * Usage:
 *   pnpm maps:world           # zoom 5, about 54 MB
 *   pnpm maps:world 6         # zoom 6, larger
 *
 * Requires the pmtiles CLI on PATH: https://github.com/protomaps/go-pmtiles/releases
 */
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '..', '..');

/** A dated planet build. Change this and the recorded checksum together. */
const SOURCE = 'https://btrfs.openfreemap.com/areas/planet/20261122_124456_pt/tiles.pmtiles';

const zoom = Number(process.argv[2] ?? 5);
if (!Number.isInteger(zoom) || zoom < 0 || zoom > 12) {
  console.error(`zoom must be an integer from 0 to 12, received ${process.argv[2]}`);
  process.exit(1);
}

try {
  execFileSync('pmtiles', ['version'], { stdio: 'ignore' });
} catch {
  console.error('the pmtiles CLI is not on PATH. Download it from');
  console.error('https://github.com/protomaps/go-pmtiles/releases and put it on PATH, then run this again.');
  process.exit(1);
}

const outDir = path.join(ROOT, 'apps', 'web', 'public', 'maps');
mkdirSync(outDir, { recursive: true });
const out = path.join(outDir, `world-z${zoom}.pmtiles`);

console.log(`cutting z0-${zoom} from ${SOURCE}`);
execFileSync('pmtiles', ['extract', SOURCE, out, `--maxzoom=${zoom}`], { stdio: 'inherit' });

const bytes = statSync(out).size;
const digest = createHash('sha256').update(readFileSync(out)).digest('hex');
console.log(`\n${path.relative(ROOT, out)}`);
console.log(`  size   ${(bytes / 1048576).toFixed(1)} MB`);
console.log(`  sha256 ${digest}`);
console.log('\nRecord the size and checksum in docs/decisions.md (D81) and in docs/runbook-data-jobs.md.');
