import type { Target } from '@cp/schema';
import { XMLParser } from 'fast-xml-parser';
import { unzipSync } from 'fflate';

/**
 * Import parsing, PRD sections 2.1 and 13.3.
 *
 * Every parser is pure: bytes in, targets out, and a named error when the file
 * cannot be used. Entities are never processed, so an XXE payload stays text.
 */

/** Largest file the app will read, PRD section 13.3. */
export const MAX_FILE_BYTES = 50_000_000;

/** Most targets one import may add, PRD section 2.1. */
export const MAX_TARGETS = 500;

/** Most vertices one polygon may carry, PRD section 2.1. */
export const MAX_VERTICES = 2000;

/** A file that cannot be imported, naming the file and the field at fault. */
export class ImportError extends Error {
  readonly file: string;

  readonly field: string;

  constructor(file: string, field: string, detail: string) {
    super(`${file}: ${field} — ${detail}`);
    this.name = 'ImportError';
    this.file = file;
    this.field = field;
  }
}

/** Parsed targets and anything the user should know. */
export interface ImportResult {
  targets: Target[];
  warnings: string[];
}

let counter = 0;

/**
 * A target id that cannot collide with a drawn one.
 * @param prefix short prefix for the source
 * @returns the id
 */
function nextId(prefix: string): string {
  counter += 1;
  return `${prefix}-${Date.now().toString(36)}-${counter}`;
}

/**
 * Check that a coordinate pair is on the globe.
 * @param lon latitude and longitude as read from the file
 * @param lat latitude in degrees
 * @returns nothing, or throws an ImportError
 */
function checkLonLat(file: string, field: string, lon: number, lat: number): void {
  if (!Number.isFinite(lon) || !Number.isFinite(lat) || Math.abs(lon) > 180 || Math.abs(lat) > 90) {
    throw new ImportError(file, field, `coordinate ${String(lon)},${String(lat)} is outside the globe`);
  }
}

/**
 * Enforce the target and vertex limits.
 * @param file file name for the error
 * @param targets parsed targets
 * @returns the targets
 */
function checkLimits(file: string, targets: Target[]): Target[] {
  if (targets.length > MAX_TARGETS) {
    throw new ImportError(file, 'targets', `${targets.length} targets exceeds the ${MAX_TARGETS} limit`);
  }
  for (const target of targets) {
    if (target.kind === 'polygon') {
      const vertices = target.polygon.reduce((total, ring) => total + ring.length, 0);
      if (vertices > MAX_VERTICES) {
        throw new ImportError(file, 'polygon', `${vertices} vertices exceeds the ${MAX_VERTICES} limit`);
      }
    }
  }
  return targets;
}

/** Minimal GeoJSON shapes this importer accepts. */
interface GeoJsonFeature {
  type: 'Feature';
  properties?: Record<string, unknown>;
  geometry?: { type: string; coordinates?: unknown } | null;
}

/**
 * Parse a GeoJSON FeatureCollection or a single Feature.
 * @param file file name for errors
 * @param text file contents
 * @returns targets and warnings
 */
export function parseGeoJson(file: string, text: string): ImportResult {
  let document: unknown;
  try {
    document = JSON.parse(text);
  } catch (error) {
    throw new ImportError(file, 'json', `not valid JSON (${error instanceof Error ? error.message : 'parse failed'})`);
  }
  const source = document as {
    type?: string;
    features?: GeoJsonFeature[];
    properties?: Record<string, unknown>;
    geometry?: GeoJsonFeature['geometry'];
  };
  const features = source.type === 'FeatureCollection' ? (source.features ?? []) : source.type === 'Feature' ? [source as GeoJsonFeature] : [];
  if (features.length === 0) {
    throw new ImportError(file, 'features', 'no features found');
  }

  const warnings: string[] = [];
  const targets: Target[] = [];

  features.forEach((feature, index) => {
    const name = typeof feature.properties?.['name'] === 'string' ? feature.properties['name'] : `Imported ${index + 1}`;
    const geometry = feature.geometry;
    if (geometry === null || geometry === undefined) {
      warnings.push(`${file}: feature ${index + 1} has no geometry and was skipped`);
      return;
    }
    if (geometry.type === 'Point' || geometry.type === 'MultiPoint') {
      const coordinates = geometry.coordinates as number[] | number[][];
      const points = geometry.type === 'Point' ? [coordinates as number[]] : (coordinates as number[][]);
      points.forEach((point, pointIndex) => {
        const [lon, lat] = point as [number, number];
        checkLonLat(file, 'geometry.coordinates', lon, lat);
        // A third ordinate is altitude in GeoJSON, so a radius is only taken
        // from an explicit property and is range-checked like a typed one.
        const declared = feature.properties?.['radiusKm'];
        const radiusKm = typeof declared === 'number' && declared > 0 ? declared : 0;
        if (radiusKm > 2000) {
          throw new ImportError(file, 'properties.radiusKm', `${radiusKm} km exceeds the 2000 km limit`);
        }
        targets.push({
          id: nextId('g'),
          name: points.length > 1 ? `${name} ${pointIndex + 1}` : name,
          kind: radiusKm > 0 ? 'circle' : 'point',
          position: [lon, lat],
          ...(radiusKm > 0 ? { radiusKm } : {}),
          priority: 'must',
        } as Target);
      });
      return;
    }
    if (geometry.type === 'Polygon' || geometry.type === 'MultiPolygon') {
      const rings =
        geometry.type === 'Polygon'
          ? [geometry.coordinates as number[][][]]
          : (geometry.coordinates as number[][][][]).map((polygon) => [polygon[0] ?? []]);
      rings.forEach((ringsOfPolygon) => {
        const outer = ringsOfPolygon[0] ?? [];
        const ring = outer.map(([lon, lat]) => {
          checkLonLat(file, 'geometry.coordinates', lon as number, lat as number);
          return [lon as number, lat as number] as [number, number];
        });
        targets.push({ id: nextId('g'), name, kind: 'polygon', polygon: [ring], priority: 'must' });
      });
      return;
    }
    warnings.push(`${file}: feature ${index + 1} is ${geometry.type}, which is not imported`);
  });

  return { targets: checkLimits(file, targets), warnings };
}

/**
 * Parse a CSV with a latitude and longitude column, PRD section 2.1.
 * @param file file name for errors
 * @param text file contents
 * @returns targets and warnings
 */
export function parseCsv(file: string, text: string): ImportResult {
  const lines = text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line !== '');
  if (lines.length < 2) {
    throw new ImportError(file, 'rows', 'needs a header row and at least one data row');
  }
  const header = (lines[0] as string).split(',').map((cell) => cell.trim().toLowerCase());
  const latIndex = header.findIndex((cell) => cell === 'lat' || cell === 'latitude');
  const lonIndex = header.findIndex((cell) => cell === 'lon' || cell === 'lng' || cell === 'longitude');
  if (latIndex < 0 || lonIndex < 0) {
    throw new ImportError(file, 'header', 'needs a lat and a lon column');
  }
  const radiusIndex = header.findIndex((cell) => cell === 'radius_km' || cell === 'radius');
  const nameIndex = header.findIndex((cell) => cell === 'name');

  const targets: Target[] = [];
  for (let row = 1; row < lines.length; row += 1) {
    const cells = (lines[row] as string).split(',').map((cell) => cell.trim());
    const lat = Number(cells[latIndex]);
    const lon = Number(cells[lonIndex]);
    if (Number.isNaN(lat) || Number.isNaN(lon)) {
      throw new ImportError(file, `row ${row + 1}`, 'latitude or longitude is not a number');
    }
    checkLonLat(file, `row ${row + 1}`, lon, lat);
    const radiusKm = radiusIndex < 0 ? 0 : Number(cells[radiusIndex] ?? '0');
    const name = nameIndex < 0 ? `Row ${row}` : (cells[nameIndex] ?? `Row ${row}`);
    targets.push({
      id: nextId('c'),
      name,
      kind: radiusKm > 0 ? 'circle' : 'point',
      position: [lon, lat],
      ...(radiusKm > 0 ? { radiusKm } : {}),
      priority: 'must',
    } as Target);
  }
  return { targets: checkLimits(file, targets), warnings: [] };
}

/** The parser used for KML: entities off, so no external entity is resolved. */
const KML_PARSER = new XMLParser({
  ignoreAttributes: true,
  processEntities: false,
  removeNSPrefix: true,
  isArray: (name) => name === 'Placemark',
});

/**
 * Split a KML coordinate string into longitude/latitude pairs.
 * @param text coordinate text from the file
 * @returns the pairs, in order
 */
function readCoordinates(text: string): Array<[number, number]> {
  return text
    .trim()
    .split(/\s+/)
    .map((tuple) => tuple.split(',').map((part) => Number(part)))
    .filter((parts) => parts.length >= 2)
    .map((parts) => [parts[0] as number, parts[1] as number]);
}

/**
 * Parse a KML document.
 * @param file file name for errors
 * @param text file contents
 * @returns targets and warnings
 */
export function parseKml(file: string, text: string): ImportResult {
  let document: unknown;
  try {
    document = KML_PARSER.parse(text);
  } catch (error) {
    throw new ImportError(file, 'kml', `not valid XML (${error instanceof Error ? error.message : 'parse failed'})`);
  }
  const root = (document as { kml?: { Document?: { Placemark?: unknown[] } } }).kml;
  const placemarks = root?.Document?.Placemark;
  if (!Array.isArray(placemarks)) {
    throw new ImportError(file, 'Placemark', 'no placemarks found');
  }

  const warnings: string[] = [];
  const targets: Target[] = [];
  placemarks.forEach((entry, index) => {
    const placemark = entry as {
      name?: string;
      Point?: { coordinates?: string };
      Polygon?: { outerBoundaryIs?: { LinearRing?: { coordinates?: string } } };
    };
    const name = typeof placemark.name === 'string' && placemark.name.trim() !== '' ? placemark.name : `Placemark ${index + 1}`;
    if (placemark.Point?.coordinates !== undefined) {
      const [point] = readCoordinates(placemark.Point.coordinates);
      if (point === undefined) {
        warnings.push(`${file}: placemark ${index + 1} has no usable coordinate`);
        return;
      }
      checkLonLat(file, 'Point.coordinates', point[0], point[1]);
      targets.push({ id: nextId('k'), name, kind: 'point', position: point, priority: 'must' });
      return;
    }
    const ringText = placemark.Polygon?.outerBoundaryIs?.LinearRing?.coordinates;
    if (ringText !== undefined) {
      const ring = readCoordinates(ringText);
      if (ring.length < 3) {
        warnings.push(`${file}: placemark ${index + 1} has fewer than three vertices`);
        return;
      }
      ring.forEach(([lon, lat]) => checkLonLat(file, 'Polygon.coordinates', lon, lat));
      targets.push({ id: nextId('k'), name, kind: 'polygon', polygon: [ring], priority: 'must' });
      return;
    }
    warnings.push(`${file}: placemark ${index + 1} is neither a point nor a polygon`);
  });

  return { targets: checkLimits(file, targets), warnings };
}

/**
 * Parse a KMZ archive, which is a zipped KML document.
 * @param file file name for errors
 * @param bytes archive contents
 * @returns targets and warnings
 */
export function parseKmz(file: string, bytes: Uint8Array): ImportResult {
  let entries: Record<string, Uint8Array>;
  try {
    entries = unzipSync(bytes, {
      // Decompress only entries whose declared size fits, so a small archive
      // cannot expand into gigabytes before the next check.
      filter: (entry) => entry.originalSize <= MAX_FILE_BYTES,
    });
  } catch (error) {
    throw new ImportError(file, 'archive', `not a readable zip (${error instanceof Error ? error.message : 'unzip failed'})`);
  }
  const entry = Object.keys(entries).find((name) => name.toLowerCase().endsWith('.kml'));
  if (entry === undefined) {
    throw new ImportError(file, 'archive', 'no .kml document inside');
  }
  const document = entries[entry] as Uint8Array;
  if (document.byteLength > MAX_FILE_BYTES) {
    throw new ImportError(file, 'archive', 'the KML inside is larger than the 50 MB limit');
  }
  const text = new TextDecoder().decode(document);
  return parseKml(`${file}:${entry}`, text);
}

/**
 * Import any supported file.
 * @param file file name, used in every message
 * @param bytes file contents
 * @returns targets and warnings
 */
export function importFile(file: string, bytes: Uint8Array): ImportResult {
  if (bytes.byteLength > MAX_FILE_BYTES) {
    throw new ImportError(file, 'size', `${Math.round(bytes.byteLength / 1e6)} MB exceeds the 50 MB limit`);
  }
  const lower = file.toLowerCase();
  if (lower.endsWith('.kmz')) {
    return parseKmz(file, bytes);
  }
  const text = new TextDecoder().decode(bytes);
  if (lower.endsWith('.geojson') || lower.endsWith('.json')) {
    return parseGeoJson(file, text);
  }
  if (lower.endsWith('.kml')) {
    return parseKml(file, text);
  }
  if (lower.endsWith('.csv')) {
    return parseCsv(file, text);
  }
  throw new ImportError(file, 'type', 'expected .geojson, .json, .kml, .kmz or .csv');
}
