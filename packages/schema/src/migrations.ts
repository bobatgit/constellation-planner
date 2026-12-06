import {
  DEFAULT_RANKING,
  DEFAULT_WEIGHTS,
  SCHEMA_VERSION,
  type Project,
} from './project';
import { cloneJson } from './json';
import { isRecord, preserveUnknown, renameKey, type UnknownRecord } from './unknown';
import { ProjectSchema } from './project';

/** A project document cannot be read. */
export class ProjectFormatError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ProjectFormatError';
  }
}

/** No migration chain reaches the current schema version. */
export class MissingMigrationError extends ProjectFormatError {
  constructor(version: string) {
    super(`No migration from schema version ${version}`);
    this.name = 'MissingMigrationError';
  }
}

/** One step in the migration chain. */
export interface Migration {
  readonly from: string;
  readonly to: string;
  upgrade(doc: UnknownRecord): UnknownRecord;
}

/**
 * 0.9.0 to 1.0.0: the coverage windows keys lost their unit word, and the
 * decision block became mandatory.
 */
const migration0_9_0To1_0_0: Migration = {
  from: '0.9.0',
  to: '1.0.0',
  upgrade(doc) {
    const next = cloneJson(doc);
    const inputs = isRecord(next['inputs']) ? next['inputs'] : {};
    const coverage = isRecord(inputs['coverage']) ? inputs['coverage'] : {};
    const coverageNext = renameKey(
      renameKey(coverage, 'maxGapMinutes', 'maxGapMin'),
      'minContactMinutes',
      'minContactMin',
    );
    const decision = isRecord(inputs['decision'])
      ? inputs['decision']
      : { ranking: [...DEFAULT_RANKING], weights: { ...DEFAULT_WEIGHTS }, audience: 'engineer' };
    const meta = isRecord(next['meta']) ? next['meta'] : {};
    return {
      ...next,
      schemaVersion: SCHEMA_VERSION,
      meta: { appVersion: '0.9.0-legacy', ...meta },
      inputs: { decision, ...inputs, coverage: coverageNext },
      assumed: Array.isArray(next['assumed']) ? next['assumed'] : [],
    };
  },
};

/** The migration chain, oldest first. */
export const MIGRATIONS: readonly Migration[] = [migration0_9_0To1_0_0];

/**
 * Upgrade a document to the current schema version and validate it.
 * @param doc parsed JSON of any supported version
 * @returns the project and the migrations that were applied
 */
export function migrateProject(doc: unknown): { project: Project; applied: string[] } {
  if (!isRecord(doc)) {
    throw new ProjectFormatError('Project document must be a JSON object');
  }

  let current: UnknownRecord = doc;
  const applied: string[] = [];

  for (let step = 0; step <= MIGRATIONS.length; step += 1) {
    const version = current['schemaVersion'];
    if (version === SCHEMA_VERSION) {
      const migrated: unknown = current;
      return { project: preserveUnknown(ProjectSchema.parse(migrated), migrated), applied };
    }
    const migration = MIGRATIONS.find((candidate) => candidate.from === version);
    if (migration === undefined) {
      throw new MissingMigrationError(typeof version === 'string' ? version : 'missing');
    }
    current = migration.upgrade(current);
    applied.push(`${migration.from}->${migration.to}`);
  }

  throw new ProjectFormatError('Migration chain does not reach the current schema version');
}
