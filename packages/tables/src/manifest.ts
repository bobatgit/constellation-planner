import { decodeTable, type TableFile } from './format';

/** One entry in the table manifest. */
export interface ManifestEntry {
  version: string;
  checksumSha256: string;
  dtype: string;
  rows: number;
  source: string;
}

/** The manifest that lists every table the app may load. */
export interface TableManifest {
  schemaVersion: number;
  tables: Record<string, ManifestEntry>;
}

/** A table was loaded that the manifest does not list. */
export class TableNotInManifestError extends Error {
  constructor(id: string) {
    super(`Table ${id} is not listed in the manifest`);
    this.name = 'TableNotInManifestError';
  }
}

/** A table disagrees with its manifest entry. */
export class TableManifestMismatchError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'TableManifestMismatchError';
  }
}

/**
 * Validate a manifest document.
 * @param value parsed JSON
 * @returns the manifest
 */
export function parseManifest(value: unknown): TableManifest {
  if (typeof value !== 'object' || value === null) {
    throw new TableManifestMismatchError('Manifest must be a JSON object');
  }
  const manifest = value as Partial<TableManifest>;
  if (manifest.schemaVersion !== 1 || typeof manifest.tables !== 'object' || manifest.tables === null) {
    throw new TableManifestMismatchError('Manifest needs schemaVersion 1 and a tables object');
  }
  return { schemaVersion: 1, tables: manifest.tables };
}

/**
 * Load a table and check it against the manifest.
 * @param bytes table file bytes
 * @param manifest the manifest the app loaded
 * @returns the table
 */
export function loadTable(bytes: Uint8Array, manifest: TableManifest): TableFile {
  const table = decodeTable(bytes);
  const entry = manifest.tables[table.header.id];
  if (entry === undefined) {
    throw new TableNotInManifestError(table.header.id);
  }
  if (entry.checksumSha256 !== table.header.checksumSha256) {
    throw new TableManifestMismatchError(
      `Table ${table.header.id} payload checksum differs from the manifest entry`,
    );
  }
  if (entry.version !== table.header.version) {
    throw new TableManifestMismatchError(
      `Table ${table.header.id} is version ${table.header.version}, manifest says ${entry.version}`,
    );
  }
  return table;
}
