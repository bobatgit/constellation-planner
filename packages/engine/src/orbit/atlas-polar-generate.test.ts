/// <reference types="node" />
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { sha256 } from '@cp/tables';
import { describe, expect, it } from 'vitest';
import { decodeAtlas, encodeAtlas } from './atlas';
import { polarRows } from './atlas-polar';

/**
 * Builder for the polar atlas slice.
 *
 * The rows come from the streets-of-coverage criterion, so nothing is sampled
 * here: the build is arithmetic. The sampler is used afterwards, by
 * `atlas-verify.test.ts`, as an independent judge.
 *
 * Run with ATLAS_BUILD=1 to regenerate:
 *
 *   node tools/scripts/build-atlas.mjs
 */

const IS_BUILD = process.env['ATLAS_BUILD'] === '1';
const OUT_DIR = path.resolve('fixtures/atlas');
const TABLE = path.join(OUT_DIR, 'polar-atlas-v1.cbt1');
const MANIFEST = path.join(OUT_DIR, 'polar-atlas-v1.manifest.json');

const TOTALS = [12, 24, 30, 36, 42, 48, 54, 60, 66, 72, 78, 84, 90, 96, 102, 108, 114, 120];
const BINS = [45, 60, 75];
const INCLINATION_DEG = 86;
const ELEVATION_DEG = 8.2;

describe('polar atlas build', () => {
  it('writes a table and manifest when asked', () => {
    if (!IS_BUILD) {
      expect(IS_BUILD).toBe(false);
      return;
    }

    const rows = polarRows(TOTALS, INCLINATION_DEG, BINS);
    expect(rows.length).toBe(TOTALS.length * BINS.length);

    const bytes = encodeAtlas(rows, {
      id: 'polar-atlas',
      version: '1.0.0',
      source: 'streets of coverage, PRD 4.4',
      generatorCommit: 'working tree',
    });

    mkdirSync(OUT_DIR, { recursive: true });
    writeFileSync(TABLE, bytes);
    writeFileSync(
      MANIFEST,
      `${JSON.stringify(
        {
          id: 'polar-atlas',
          version: '1.0.0',
          layout: 'f64[6]:totalSatellites,planes,inclinationDeg,latitudeBinDeg,nInView,halfAngleDeg',
          rows: rows.length,
          bytes: bytes.byteLength,
          sha256: sha256(bytes),
          method: 'streets of coverage: lambda solved by bisection, no sampling',
          coverage: {
            totals: TOTALS,
            latitudeBinsDeg: BINS,
            inclinationDeg: INCLINATION_DEG,
            elevationDeg: ELEVATION_DEG,
            nInView: 1,
          },
          note: 'Polar slice only. Walker Delta rows need a method that is not sampling.',
        },
        null,
        2,
      )}\n`,
      'utf8',
    );

    expect(decodeAtlas(bytes).rowCount).toBe(rows.length);
  });
});
