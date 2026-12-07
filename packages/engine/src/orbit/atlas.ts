import { TableFormatError, decodeTable, encodeTable, type TableHeader } from '@cp/tables';

/**
 * Walker atlas, PRD section 7 and decision D29.
 *
 * The atlas is a CBT1 table of one row per (total satellites, inclination,
 * latitude bin, N in view) with the half-angle that achieves it. Lookup is an
 * exact match on a quantised key: no interpolation, so a missing row is a miss
 * rather than a guess.
 */

/** How the payload is laid out, recorded in the header. */
export const ATLAS_LAYOUT =
  'f64[6]:totalSatellites,planes,inclinationDeg,latitudeBinDeg,nInView,halfAngleDeg';

/** Half-angles are stored to this many degrees, D29. */
export const HALF_ANGLE_QUANTUM_DEG = 0.01;

/** Latitude bins are stored to this many degrees. */
export const LATITUDE_BIN_QUANTUM_DEG = 5;

const VALUES_PER_ROW = 6;

/** One atlas entry. */
export interface AtlasRow {
  totalSatellites: number;
  /** The split matters: 6 x 11 and 22 x 3 need different half-angles. */
  planes: number;
  inclinationDeg: number;
  latitudeBinDeg: number;
  nInView: number;
  halfAngleDeg: number;
}

/** Header fields the caller supplies. */
export interface AtlasIdentity {
  id: string;
  version: string;
  source: string;
  generatorCommit: string;
}

/** A loaded atlas. */
export interface AtlasTable {
  header: TableHeader;
  rowCount: number;
  /** Every row, in file order. */
  rows: AtlasRow[];
  /** Exact lookup, or undefined when the key is absent. */
  lookup: (key: AtlasKey) => number | undefined;
}

/**
 * Quantise a half-angle the way the table stores it.
 * @param degrees half-angle in degrees
 * @returns the stored value
 */
export function quantiseHalfAngle(degrees: number): number {
  return Math.round(degrees / HALF_ANGLE_QUANTUM_DEG) * HALF_ANGLE_QUANTUM_DEG;
}

/**
 * Quantise a latitude to its bin centre.
 * @param latitudeDeg latitude in degrees
 * @returns the bin centre
 */
export function latitudeBin(latitudeDeg: number): number {
  return Math.round(latitudeDeg / LATITUDE_BIN_QUANTUM_DEG) * LATITUDE_BIN_QUANTUM_DEG;
}

/**
 * Encode rows into a CBT1 table.
 * @param rows atlas rows
 * @param identity header identity
 * @returns the table bytes
 */
export function encodeAtlas(rows: readonly AtlasRow[], identity: AtlasIdentity): Uint8Array {
  const payload = new Float64Array(rows.length * VALUES_PER_ROW);
  rows.forEach((row, index) => {
    const offset = index * VALUES_PER_ROW;
    payload[offset] = row.totalSatellites;
    payload[offset + 1] = row.planes;
    payload[offset + 2] = row.inclinationDeg;
    payload[offset + 3] = row.latitudeBinDeg;
    payload[offset + 4] = row.nInView;
    payload[offset + 5] = quantiseHalfAngle(row.halfAngleDeg);
  });
  return encodeTable(
    {
      id: identity.id,
      version: identity.version,
      source: identity.source,
      generatorCommit: identity.generatorCommit,
      rows: rows.length,
      dtype: 'f64',
      layout: ATLAS_LAYOUT,
    },
    new Uint8Array(payload.buffer),
  );
}

/** A key that identifies one atlas row. */
export interface AtlasKey {
  totalSatellites: number;
  planes: number;
  inclinationDeg: number;
  latitudeBinDeg: number;
  nInView: number;
}

/**
 * Build the lookup key string, so a comparison is exact.
 * @param key the key parts
 * @returns a canonical string
 */
function keyOf(key: AtlasKey): string {
  return [key.totalSatellites, key.planes, key.inclinationDeg, key.latitudeBinDeg, key.nInView]
    .map((part) => String(part))
    .join('|');
}

/**
 * Decode a CBT1 atlas.
 * @param bytes the table bytes
 * @returns the table with its exact lookup
 */
export function decodeAtlas(bytes: Uint8Array): AtlasTable {
  const table = decodeTable(bytes);
  if (table.header.layout !== ATLAS_LAYOUT) {
    throw new TableFormatError(`Atlas layout is ${table.header.layout}, expected ${ATLAS_LAYOUT}`);
  }
  // The CBT1 header has no fixed length, so the payload is copied to a fresh
  // buffer: a Float64Array view needs an eight-byte aligned offset.
  const aligned = table.payload.slice();
  const values = new Float64Array(aligned.buffer, 0, Math.floor(aligned.byteLength / Float64Array.BYTES_PER_ELEMENT));
  const rows: AtlasRow[] = [];
  const index = new Map<string, number>();
  for (let row = 0; row < table.header.rows; row += 1) {
    const offset = row * VALUES_PER_ROW;
    const entry: AtlasRow = {
      totalSatellites: values[offset] as number,
      planes: values[offset + 1] as number,
      inclinationDeg: values[offset + 2] as number,
      latitudeBinDeg: values[offset + 3] as number,
      nInView: values[offset + 4] as number,
      halfAngleDeg: values[offset + 5] as number,
    };
    rows.push(entry);
    index.set(keyOf(entry), entry.halfAngleDeg);
  }

  return {
    header: table.header,
    rowCount: rows.length,
    rows,
    lookup: (key) => index.get(keyOf(key)),
  };
}
