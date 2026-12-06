/// <reference types="node" />
import { readFileSync } from 'node:fs';
import { describe, expect, test } from 'vitest';
import { MissingMigrationError } from './migrations';
import { ProjectTooLargeError } from './load';
import { parseProjectText } from './load';

const LEGACY = 'fixtures/projects/legacy-0.9.0-sample.cplan';

/**
 * Read a fixture from the repository root.
 * @param relativePath path below the repository root
 * @returns file text
 */
function fixture(relativePath: string): string {
  return readFileSync(relativePath, 'utf8');
}

describe('project migrations @gate-P0', () => {
  test('P0-3: a 0.9.0 file migrates with no data loss', () => {
    const project = parseProjectText(fixture(LEGACY));

    expect(project.schemaVersion).toBe('1.0.0');
    expect(project.meta.name).toBe('North Sea legacy study');
    expect(project.inputs.targets).toHaveLength(2);

    // Renamed coverage keys.
    expect(project.inputs.coverage).toEqual({ mode: 'windows', maxGapMin: 30, minContactMin: 4 });

    // The decision block is added with the documented defaults.
    expect(project.inputs.decision.audience).toBe('engineer');
    expect(project.inputs.decision.ranking[0]).toBe('mustTargets');

    // Defaults filled by the schema, not by the migration.
    expect(project.inputs.targets[0]?.priority).toBe('must');

    // Values the legacy file carried forward unchanged.
    expect(project.assumed).toEqual(['inputs.minElevationDeg', 'inputs.orbit.altitudeKm']);
    expect(project.meta.appVersion).toBe('0.9.0-legacy');

    // Unknown fields from the legacy file are kept.
    const meta = project.meta as unknown as Record<string, unknown>;
    expect(meta['owner']).toBe('hand-authored before 1.0.0');
    const inputs = project.inputs as unknown as Record<string, unknown>;
    expect(inputs['notes']).toContain('Legacy file');
  });

  test('P0-3: an unsupported version reports a missing migration', () => {
    const doc = JSON.stringify({ schemaVersion: '0.1.0', meta: {}, inputs: {} });
    expect(() => parseProjectText(doc)).toThrow(MissingMigrationError);
  });

  test('the loader refuses a file above the size limit', () => {
    const text = JSON.stringify({ schemaVersion: '1.0.0' });
    expect(() => parseProjectText(text, { maxBytes: 4 })).toThrow(ProjectTooLargeError);
  });

  test('invalid JSON is reported, not swallowed', () => {
    expect(() => parseProjectText('{ not json')).toThrow(SyntaxError);
  });
});
