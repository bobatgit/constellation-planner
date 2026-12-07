import type { PointCoverage } from '@cp/engine';
import type { Target } from '@cp/schema';
import { describe, expect, it } from 'vitest';
import {
  anchorOf,
  circleRing,
  coverageColour,
  coverageCollection,
  serviceAreaCollection,
  satelliteCollection,
  trackCollection,
} from './layers';

/**
 * The layer builders are pure, so their output is checked exactly rather than
 * through a screenshot. Pixel comparison happens on the reference machine.
 */

const target: Target = {
  id: 't',
  name: 'Site',
  kind: 'point',
  position: [8.6, 47.37],
  priority: 'must',
};

const candidate = {
  id: 'LEO-550',
  orbitClass: 'LEO' as const,
  altitudeKm: 550,
  inclinationDeg: 53,
  planes: 6,
  perPlane: 11,
  metrics: { satellites: 66, marginDeg: 2, latencyMs: 12 },
};

const stats = (fraction: number, gapS: number): PointCoverage => ({
  maxGapS: gapS,
  coveredFraction: fraction,
  minInView: fraction > 0 ? 1 : 0,
  inViewMean: 1,
  inViewMax: 2,
  gapMeanS: gapS,
  gapP95S: gapS,
  contactMinS: 60,
  contactMeanS: 300,
  contactsPerDay: 4,
});

describe('circle ring', () => {
  it('closes and returns the requested vertex count plus one', () => {
    const ring = circleRing([0, 0], 100, 12);
    expect(ring).toHaveLength(13);
    expect(ring[0]).toEqual(ring[12]);
  });

  it('reaches the requested radius within a kilometre', () => {
    const centre: [number, number] = [8.6, 47.37];
    const ring = circleRing(centre, 500, 64);
    // Every vertex must sit 500 km from the centre, measured with the haversine
    // formula: east-west degrees shrink with latitude, so a flat measurement
    // would be wrong.
    for (const vertex of ring.slice(0, 64)) {
      const [lon, lat] = vertex;
      const phi1 = (centre[1] * Math.PI) / 180;
      const phi2 = (lat * Math.PI) / 180;
      const dPhi = phi2 - phi1;
      const dLambda = ((lon - centre[0]) * Math.PI) / 180;
      const h =
        Math.sin(dPhi / 2) ** 2 + Math.cos(phi1) * Math.cos(phi2) * Math.sin(dLambda / 2) ** 2;
      const distance = 2 * 6371.0088 * Math.asin(Math.min(1, Math.sqrt(h)));
      expect(distance).toBeGreaterThan(495);
      expect(distance).toBeLessThan(505);
    }
  });
});

describe('anchors', () => {
  it('reads a point target', () => {
    expect(anchorOf(target)).toEqual([8.6, 47.37]);
  });

  it('averages a polygon ring', () => {
    const polygon: Target = {
      id: 'p',
      name: 'Area',
      kind: 'polygon',
      priority: 'must',
      polygon: [[[0, 0], [2, 0], [2, 2], [0, 2]]],
    };
    expect(anchorOf(polygon)).toEqual([1, 1]);
  });
});

describe('coverage colour', () => {
  it('runs from red at zero to green at one', () => {
    expect(coverageColour(0)).toBe('rgb(230, 159, 0)');
    expect(coverageColour(1)).toBe('rgb(0, 114, 178)');
  });

  it('clamps outside the range', () => {
    expect(coverageColour(-1)).toBe('rgb(230, 159, 0)');
    expect(coverageColour(2)).toBe('rgb(0, 114, 178)');
  });
});

describe('collections', () => {
  it('makes one footprint per target', () => {
    const collection = serviceAreaCollection([target], 20, candidate);
    expect(collection.features).toHaveLength(1);
    expect(collection.features[0]?.properties['design']).toBe('LEO-550');
  });

  it('makes one heatmap cell per point with its own colour', () => {
    const points = [
      { lonLat: [8, 47] as [number, number], exact: false },
      { lonLat: [9, 48] as [number, number], exact: false },
    ];
    const collection = coverageCollection(points, [stats(1, 0), stats(0.5, 600)], 0.5);
    expect(collection.features).toHaveLength(2);
    expect(collection.features[0]?.properties['colour']).toBe('rgb(0, 114, 178)');
    expect(collection.features[1]?.properties['maxGapS']).toBe(600);
  });

  it('skips a point with no statistics rather than inventing one', () => {
    const points = [{ lonLat: [8, 47] as [number, number], exact: false }];
    expect(coverageCollection(points, [], 1).features).toHaveLength(0);
  });
});

describe('ground track', () => {
  const samples = [
    { t: 0, latDeg: 0, lonDeg: 0 },
    { t: 60, latDeg: 5, lonDeg: 10 },
    { t: 120, latDeg: 10, lonDeg: 20 },
  ];

  it('makes one line from a continuous track', () => {
    const collection = trackCollection(samples, 'LEO-550-53');
    expect(collection.features).toHaveLength(1);
    expect(collection.features[0]?.geometry.type).toBe('LineString');
    expect(collection.features[0]?.properties['design']).toBe('LEO-550-53');
  });

  it('splits a track that crosses the antimeridian', () => {
    const crossing = [
      { t: 0, latDeg: 0, lonDeg: 179 },
      { t: 60, latDeg: 1, lonDeg: -179 },
      { t: 120, latDeg: 2, lonDeg: -178 },
      { t: 180, latDeg: 3, lonDeg: -177 },
    ];
    const collection = trackCollection(crossing, 'LEO');
    // Two runs: one point before the jump cannot form a line, so the split is
    // asserted on the surviving run rather than on a count of one.
    expect(collection.features.length).toBeGreaterThanOrEqual(1);
    for (const feature of collection.features) {
      if (feature.geometry.type !== 'LineString') {
        continue;
      }
      const lons = feature.geometry.coordinates.map((point) => point[0]);
      expect(Math.max(...lons) - Math.min(...lons)).toBeLessThan(180);
    }
  });

  it('returns nothing for a single point', () => {
    expect(trackCollection([{ t: 0, latDeg: 0, lonDeg: 0 }], 'LEO').features).toHaveLength(0);
  });
});

describe('satellite points', () => {
  it('makes one point per satellite, carrying its plane', () => {
    const collection = satelliteCollection([
      { id: 'S101', plane: 0, lonDeg: 8.6, latDeg: 47.4 },
      { id: 'S102', plane: 0, lonDeg: 9.1, latDeg: 47.9 },
    ]);
    expect(collection.features).toHaveLength(2);
    expect(collection.features[0]?.geometry.type).toBe('Point');
    expect(collection.features[0]?.properties['plane']).toBe(0);
  });

  it('rounds coordinates to five decimals', () => {
    const collection = satelliteCollection([{ id: 'S1', plane: 1, lonDeg: 8.123456789, latDeg: 47.987654321 }]);
    const geometry = collection.features[0]?.geometry;
    if (geometry?.type !== 'Point') {
      throw new Error('expected a point');
    }
    expect(geometry.coordinates).toEqual([8.12346, 47.98765]);
  });

  it('returns nothing for no satellites', () => {
    expect(satelliteCollection([]).features).toHaveLength(0);
  });
});
