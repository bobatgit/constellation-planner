/// <reference types="node" />
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { hashInputs } from '@cp/engine';
import { cplanFileName, exportProject, importProject, roundTrip } from './cplan';
import { emptyProject } from './project';

/**
 * Gate P1-5: state survives. A saved file reads back with the same inputs hash,
 * a damaged file is refused with a message, and an older file is migrated.
 */

const withTarget = () => {
  const project = emptyProject('Round trip', '2026-12-06T00:00:00.000Z');
  project.inputs.targets.push({
    id: 't1',
    name: 'Zürich',
    kind: 'circle',
    position: [8.5417, 47.3769],
    radiusKm: 250,
    priority: 'must',
  });
  return project;
};

describe('cplan round trip', () => {
  it('reads back the same document', () => {
    const project = withTarget();
    const { project: read, resultsTrustworthy } = roundTrip(project);
    expect(resultsTrustworthy).toBe(true);
    expect(read.inputs).toEqual(project.inputs);
    expect(read.schemaVersion).toBe(project.schemaVersion);
    expect(read.assumed).toEqual(project.assumed);
    // The gate names the inputs hash explicitly: it must survive the round trip.
    expect(hashInputs(read.inputs)).toBe(hashInputs(project.inputs));
  });

  it('keeps a multibyte name intact through the file', () => {
    const project = withTarget();
    project.inputs.targets[0]!.name = '慕尼黑';
    expect(roundTrip(project).project.inputs.targets[0]?.name).toBe('慕尼黑');
  });

  it('refuses text that is not a project', () => {
    expect(() => importProject('{"hello":true}')).toThrow();
  });

  it('refuses a document whose targets are not an array', () => {
    const project = withTarget();
    const damaged = JSON.parse(exportProject(project)) as { inputs: { targets: unknown } };
    damaged.inputs.targets = 'none';
    expect(() => importProject(JSON.stringify(damaged))).toThrow();
  });

  it('reports when stored results no longer match the inputs', () => {
    const project = withTarget();
    project.results = {
      engineVersion: '0.1.0',
      tableVersions: {},
      inputsHash: 'not-the-real-hash',
      candidates: [],
      recommendedId: 'c1',
      overrides: [],
      verification: { status: 'pending', checkedAt: '2026-12-06T00:00:00.000Z', differences: [] },
    };
    expect(importProject(exportProject(project)).resultsTrustworthy).toBe(false);
  });

  it('migrates the older schema fixture', () => {
    const legacy = readFileSync(path.resolve('fixtures/projects/legacy-0.9.0-sample.cplan'), 'utf8');
    const { project } = importProject(legacy);
    expect(project.schemaVersion).toBe('1.0.0');
  });
});

describe('file names', () => {
  it('builds a safe name', () => {
    expect(cplanFileName('Zürich metro')).toBe('z-rich-metro.cplan');
    expect(cplanFileName('  ')).toBe('project.cplan');
    expect(cplanFileName('a/b\\c')).toBe('a-b-c.cplan');
  });
});
