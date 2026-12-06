/// <reference types="node" />
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { zipSync } from 'fflate';
import { describe, expect, it } from 'vitest';
import { ImportError, MAX_FILE_BYTES, MAX_TARGETS, importFile, parseCsv, parseGeoJson, parseKml } from './parse';

/**
 * Gate P1-3: imports are safe and honest. Valid files become targets;
 * malformed ones name the file and the field; an XXE payload stays text.
 */

const fixture = (name: string): Uint8Array => new Uint8Array(readFileSync(path.resolve('fixtures/imports', name)));
const fixtureText = (name: string): string => readFileSync(path.resolve('fixtures/imports', name), 'utf8');

describe('GeoJSON', () => {
  it('reads points and polygons', () => {
    const result = parseGeoJson('valid.geojson', fixtureText('valid.geojson'));
    expect(result.targets).toHaveLength(3);
    expect(result.targets.filter((target) => target.kind === 'point')).toHaveLength(2);
    expect(result.targets.filter((target) => target.kind === 'polygon')).toHaveLength(1);
    expect(result.warnings).toEqual([]);
  });

  it('names the field when a coordinate is off the globe', () => {
    expect(() => parseGeoJson('malformed.geojson', fixtureText('malformed.geojson'))).toThrow(ImportError);
    expect(() => parseGeoJson('malformed.geojson', fixtureText('malformed.geojson'))).toThrow(
      'malformed.geojson: geometry.coordinates',
    );
  });

  it('names the file when the JSON is broken', () => {
    expect(() => parseGeoJson('broken.geojson', '{"features": [')).toThrow('not valid JSON');
  });

  it('reports an empty collection rather than adding nothing silently', () => {
    expect(() => parseGeoJson('empty.geojson', '{"type":"FeatureCollection","features":[]}')).toThrow(
      'no features found',
    );
  });
});

describe('CSV', () => {
  it('reads latitude, longitude, radius and name', () => {
    const result = parseCsv('valid.csv', fixtureText('valid.csv'));
    expect(result.targets).toHaveLength(3);
    const zurich = result.targets.find((target) => target.name === 'Zurich');
    expect(zurich?.kind).toBe('circle');
    expect(zurich?.kind === 'circle' && zurich.radiusKm).toBe(25);
    const lucerne = result.targets.find((target) => target.name === 'Lucerne');
    expect(lucerne?.kind).toBe('point');
  });

  it('names the row when a value is not a number', () => {
    expect(() => parseCsv('bad.csv', 'lat,lon\nnorth,8\n')).toThrow('bad.csv: row 2');
  });

  it('asks for the columns it needs', () => {
    expect(() => parseCsv('no-columns.csv', 'a,b\n1,2\n')).toThrow('needs a lat and a lon column');
  });
});

describe('KML', () => {
  it('reads a point and a polygon', () => {
    const result = parseKml('valid.kml', fixtureText('valid.kml'));
    expect(result.targets).toHaveLength(2);
    expect(result.targets[0]?.kind).toBe('point');
    expect(result.targets[1]?.kind).toBe('polygon');
  });

  it('refuses external entities instead of resolving them', () => {
    let caught: unknown;
    try {
      parseKml('xxe.kml', fixtureText('xxe.kml'));
    } catch (error) {
      caught = error;
    }
    expect(caught).toBeInstanceOf(ImportError);
    const message = caught instanceof Error ? caught.message : '';
    expect(message).toContain('xxe.kml: kml');
    expect(message).not.toContain('root:');
    expect(message).not.toContain('/bin/');
  });

  it('reports a document without placemarks', () => {
    expect(() => parseKml('empty.kml', '<kml><Document></Document></kml>')).toThrow('no placemarks found');
  });
});

describe('KMZ', () => {
  it('reads the KML inside an archive', () => {
    const archive = zipSync({ 'doc.kml': new TextEncoder().encode(fixtureText('valid.kml')) });
    const result = importFile('archive.kmz', archive);
    expect(result.targets).toHaveLength(2);
  });

  it('reports an archive without a KML document', () => {
    const archive = zipSync({ 'readme.txt': new TextEncoder().encode('nothing here') });
    expect(() => importFile('empty.kmz', archive)).toThrow('no .kml document inside');
  });
});

describe('import limits', () => {
  it('refuses a file above 50 MB before reading it', () => {
    const stub = { byteLength: MAX_FILE_BYTES + 1 } as unknown as Uint8Array;
    expect(() => importFile('huge.geojson', stub)).toThrow('exceeds the 50 MB limit');
  });

  it('refuses more than 500 targets', () => {
    const rows = ['lat,lon', ...Array.from({ length: MAX_TARGETS + 1 }, (_, index) => `47.${index % 900},8.0`)];
    expect(() => parseCsv('many.csv', rows.join('\n'))).toThrow(`exceeds the ${MAX_TARGETS} limit`);
  });

  it('refuses a polygon above 2000 vertices', () => {
    const ring = Array.from({ length: 2001 }, (_, index) => `8.${index % 900},47.0`).join(' ');
    expect(() => parseKml('big.kml', `<kml><Document><Placemark><Polygon><outerBoundaryIs><LinearRing><coordinates>${ring} 8.0,47.0</coordinates></LinearRing></outerBoundaryIs></Polygon></Placemark></Document></kml>`)).toThrow(
      'exceeds the 2000 limit',
    );
  });

  it('refuses an unsupported type', () => {
    expect(() => importFile('notes.txt', new TextEncoder().encode('hello'))).toThrow('expected .geojson');
  });

  it('accepts every fixture through the front door', () => {
    for (const name of ['valid.geojson', 'valid.csv', 'valid.kml']) {
      expect(importFile(name, fixture(name)).targets.length).toBeGreaterThan(0);
    }
  });
});
