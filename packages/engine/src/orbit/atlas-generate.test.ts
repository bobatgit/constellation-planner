/// <reference types="node" />
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { decodeAtlas, encodeAtlas, type AtlasRow } from './atlas';
import { requiredHalfAngleDeg, type AtlasRequest } from './atlas-build';
import { sha256 } from '@cp/tables';

/**
 * Atlas table builder.
 *
 * The full PRD table covers totals 1 to 300 at 5 degree inclination steps over
 * five degree latitude bins, which is a long data job. This builds a committed
 * slice so the pipeline exists end to end: table, manifest and checksum.
 *
 * Run with ATLAS_BUILD=1 to regenerate the artifact:
 *
 *   node tools/scripts/build-atlas.mjs
 */

const IS_BUILD = process.env['ATLAS_BUILD'] === '1';
const OUT_DIR = path.resolve('fixtures/atlas');
const TABLE = path.join(OUT_DIR, 'walker-atlas-v1.cbt1');
const MANIFEST = path.join(OUT_DIR, 'walker-atlas-v1.manifest.json');

const TOTALS = [24, 36, 48, 66, 72, 96];
const INCLINATIONS = [53, 70, 86];
const BINS = [45, 60, 75];
const N_LEVELS = [1, 2];
const ELEVATION_DEG = 8.2;

/** Plane counts that divide each total exactly, as buildWalker requires. */
const PLANES: Record<number, number> = { 24: 6, 36: 6, 48: 12, 66: 6, 72: 12, 96: 12 };

/**
 * The requests this slice covers.
 * @returns requests in a fixed order
 */
function requests(): AtlasRequest[] {
  const list: AtlasRequest[] = [];
  for (const inclinationDeg of INCLINATIONS) {
    for (const totalSatellites of TOTALS) {
      for (const latitudeBinDeg of BINS) {
        for (const nInView of N_LEVELS) {
          list.push({
            totalSatellites,
            planes: PLANES[totalSatellites] as number,
            inclinationDeg,
            latitudeBinDeg,
            nInView,
            elevationDeg: ELEVATION_DEG,
          });
        }
      }
    }
  }
  return list;
}

describe('walker atlas build', () => {
  it('produces a table and manifest when asked', { timeout: 900_000 }, () => {
    if (!IS_BUILD) {
      // The normal test run checks the committed artifact rather than rebuilding.
      const committed = requiresArtifact();
      expect(committed).toBe(true);
      return;
    }

    const rows: AtlasRow[] = [];
    for (const request of requests()) {
      const halfAngleDeg = requiredHalfAngleDeg(request);
      if (halfAngleDeg === undefined) {
        continue;
      }
      rows.push({
        totalSatellites: request.totalSatellites,
        planes: request.planes,
        inclinationDeg: request.inclinationDeg,
        latitudeBinDeg: request.latitudeBinDeg,
        nInView: request.nInView,
        halfAngleDeg,
      });
    }

    expect(rows.length).toBeGreaterThan(20);
    const bytes = encodeAtlas(rows, {
      id: 'walker-atlas',
      version: '1.0.0',
      source: 'atlas-build.ts',
      generatorCommit: 'working tree',
    });

    mkdirSync(OUT_DIR, { recursive: true });
    writeFileSync(TABLE, bytes);
    writeFileSync(
      MANIFEST,
      `${JSON.stringify(
        {
          id: 'walker-atlas',
          version: '1.0.0',
          layout: 'f64[6]:totalSatellites,planes,inclinationDeg,latitudeBinDeg,nInView,halfAngleDeg',
          rows: rows.length,
          bytes: bytes.byteLength,
          sha256: sha256(bytes),
          coverage: {
            totals: TOTALS,
            inclinationsDeg: INCLINATIONS,
            latitudeBinsDeg: BINS,
            nInView: N_LEVELS,
            elevationDeg: ELEVATION_DEG,
          },
          note: 'A committed slice of the PRD section 7 atlas; the full 1-300 table is a data job.',
        },
        null,
        2,
      )}\n`,
      'utf8',
    );

    // The artifact must decode back to the rows that produced it.
    const decoded = decodeAtlas(bytes);
    expect(decoded.rowCount).toBe(rows.length);
  });
});

/**
 * Whether the committed artifact exists and decodes.
 * @returns true when the table and manifest are present and consistent
 */
function requiresArtifact(): boolean {
  if (!existsSync(TABLE) || !existsSync(MANIFEST)) {
    return false;
  }
  const bytes = new Uint8Array(readFileSync(TABLE));
  const manifest = JSON.parse(readFileSync(MANIFEST, 'utf8')) as { rows: number; sha256: string };
  const table = decodeAtlas(bytes);
  return table.rowCount === manifest.rows && sha256(bytes) === manifest.sha256;
}
