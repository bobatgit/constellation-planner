import { describe, expect, it } from 'vitest';
import {
  coarsenRing,
  coarsenToBudget,
  escapeKml,
  featureCount,
  fitFeatures,
  vertexCount,
  writeKml,
  type KmlInput,
  type Ring,
} from './kmz';

/**
 * P8-3: a static KMZ carries no time elements, and coarsening follows D54's order while keeping a ring
 * closed. The zip packaging and the 50 MB check are the animated writer's business.
 */

const square: Ring = [
  [8, 47],
  [9, 47],
  [9, 48],
  [8, 48],
];

const document: KmlInput = {
  name: 'Constellation',
  description: 'Static design view',
  polygons: [{ name: 'Footprint 1', ring: square }],
  lines: [{ name: 'Ground track', path: square }],
};

describe('the document', () => {
  const kml = writeKml(document);

  it('is a KML document with the namespace', () => {
    expect(kml).toContain('<kml xmlns="http://www.opengis.net/kml/2.2">');
    expect(kml).toContain('<Document>');
    expect(kml).toContain('</kml>');
  });

  it('carries no time element at all', () => {
    expect(kml).not.toContain('<TimeStamp');
    expect(kml).not.toContain('<TimeSpan');
  });

  it('closes each ring', () => {
    const coordinates = /<coordinates>(.*?)<\/coordinates>/.exec(kml)?.[1] ?? '';
    const points = coordinates.trim().split(/\s+/);
    expect(points[0]).toBe(points[points.length - 1]);
  });

  it('escapes a name with an ampersand', () => {
    expect(writeKml({ name: 'A & B' })).toContain('A &amp; B');
  });

  it('escapes the five characters', () => {
    expect(escapeKml('<&>')).toBe('&lt;&amp;&gt;');
  });
});

describe('coarsening a ring', () => {
  it('leaves a ring alone at stride one', () => {
    expect(coarsenRing(square, 1)).toEqual(square);
  });

  it('keeps every second vertex and still closes', () => {
    const ring = Array.from({ length: 9 }, (_, index) => [index, index] as [number, number]);
    const thinned = coarsenRing(ring, 2);
    expect(thinned.length).toBeLessThan(ring.length);
    expect(thinned[0]).toEqual(thinned[thinned.length - 1]);
  });

  it('does not thin a triangle', () => {
    const triangle: Ring = [
      [0, 0],
      [1, 0],
      [0, 1],
    ];
    expect(coarsenRing(triangle, 8)).toEqual(triangle);
  });
});

describe('the vertex budget', () => {
  const big: KmlInput = {
    name: 'big',
    polygons: Array.from({ length: 10 }, (_, index) => ({
      name: `p${index}`,
      ring: Array.from({ length: 200 }, (_, step) => [step / 10, index] as [number, number]),
    })),
    lines: [{ name: 'track', path: Array.from({ length: 500 }, (_, step) => [step / 10, 0] as [number, number]) }],
  };

  it('counts what the document draws', () => {
    expect(vertexCount(document)).toBe(8);
  });

  it('leaves a document inside the budget untouched', () => {
    const result = coarsenToBudget(document, 100);
    expect(result.coarsened).toBe(false);
  });

  it('thins a document over the budget until it fits', () => {
    const result = coarsenToBudget(big, 1_000);
    expect(result.coarsened).toBe(true);
    expect(vertexCount(result.input)).toBeLessThanOrEqual(1_000);
  });
});

describe('the feature budget', () => {
  const many: KmlInput = {
    name: 'many',
    polygons: Array.from({ length: 5 }, (_, index) => ({ name: `p${index}`, ring: square })),
    lines: Array.from({ length: 5 }, (_, index) => ({ name: `l${index}`, path: square })),
  };

  it('counts placemarks, not vertices', () => {
    expect(featureCount(many)).toBe(10);
  });

  it('leaves a document inside its feature budget alone', () => {
    const result = fitFeatures(many, 20);
    expect(result.dropped).toBe(0);
    expect(result.droppedKind).toBe('none');
  });

  it('drops lines before polygons and says how many', () => {
    const result = fitFeatures(many, 6);
    expect(featureCount(result.input)).toBe(6);
    expect(result.dropped).toBe(4);
    expect(result.droppedKind).toBe('lines');
  });

  it('drops polygons too when the lines are gone', () => {
    const result = fitFeatures(many, 3);
    expect(featureCount(result.input)).toBe(3);
    expect(result.droppedKind).toBe('lines');
    expect((result.input.polygons ?? []).length).toBe(3);
    expect((result.input.lines ?? []).length).toBe(0);
  });
});
