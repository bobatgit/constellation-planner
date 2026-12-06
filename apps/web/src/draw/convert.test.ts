import type { Target } from '@cp/schema';
import { describe, expect, it } from 'vitest';
import { circleRing, diffTargets, drawnToTarget, nearestTarget, ringCentre, ringRadiusKm, targetToDrawn } from './convert';

/**
 * Drawing conversion: the part of W1.3 that can be tested without a map.
 */

const point = (id: string, name = 'Site'): Target => ({
  id,
  name,
  kind: 'point',
  position: [8.6, 47.37],
  priority: 'must',
});

describe('drawn feature to target', () => {
  it('reads a point', () => {
    const target = drawnToTarget({
      id: 'a',
      type: 'Feature',
      geometry: { type: 'Point', coordinates: [8.541, 47.376] },
      properties: {},
    });
    expect(target.kind).toBe('point');
    expect(target.kind === 'point' && target.position).toEqual([8.541, 47.376]);
  });

  it('reads a circle and keeps its radius when the centre moves', () => {
    const existing: Target = { ...point('c'), kind: 'circle', position: [8.6, 47.37], radiusKm: 250 };
    const target = drawnToTarget(
      { id: 'c', type: 'Feature', geometry: { type: 'Point', coordinates: [9, 48] }, properties: {} },
      existing,
    );
    expect(target.kind).toBe('circle');
    expect(target.kind === 'circle' && target.radiusKm).toBe(250);
    expect(target.kind === 'circle' && target.position).toEqual([9, 48]);
  });

  it('reads a polygon', () => {
    const ring: [number, number][] = [[8, 47], [9, 47], [9, 48], [8, 48], [8, 47]];
    const target = drawnToTarget({
      id: 'p',
      type: 'Feature',
      geometry: { type: 'Polygon', coordinates: [ring] },
      properties: {},
    });
    expect(target.kind).toBe('polygon');
    expect(target.kind === 'polygon' && target.polygon[0]).toHaveLength(5);
  });

  it('reads a corridor with the PRD default width', () => {
    const target = drawnToTarget({
      id: 'k',
      type: 'Feature',
      geometry: { type: 'LineString', coordinates: [[8, 47], [9, 48]] },
      properties: {},
    });
    expect(target.kind).toBe('corridor');
    expect(target.kind === 'corridor' && target.widthKm).toBe(100);
  });

  it('keeps the user name and priority through an edit', () => {
    const existing: Target = { ...point('a', 'Named site'), priority: 'should' };
    const target = drawnToTarget(
      { id: 'a', type: 'Feature', geometry: { type: 'Point', coordinates: [1, 2] }, properties: {} },
      existing,
    );
    expect(target.name).toBe('Named site');
    expect(target.priority).toBe('should');
  });
});

describe('circle geometry', () => {
  it('round trips a circle through its ring', () => {
    const ring = circleRing([8.6, 47.37], 500, 128);
    const radius = ringRadiusKm(ring);
    expect(Math.abs(radius - 500)).toBeLessThanOrEqual(3);
    const centre = ringCentre(ring);
    expect(Math.abs(centre[0] - 8.6)).toBeLessThan(0.02);
    expect(Math.abs(centre[1] - 47.37)).toBeLessThan(0.02);
  });

  it('builds a closed ring', () => {
    const ring = circleRing([0, 0], 100, 8);
    expect(ring).toHaveLength(9);
    expect(ring[0]).toEqual(ring[8]);
  });
});

describe('target to drawn feature', () => {
  it('draws a region as nothing', () => {
    const region: Target = { id: 'r', name: 'Area', kind: 'region', regionCode: 'CH', priority: 'must' };
    expect(targetToDrawn(region)).toBeUndefined();
  });

  it('draws each geometric kind', () => {
    expect(targetToDrawn(point('a'))?.geometry.type).toBe('Point');
    expect(
      targetToDrawn({ id: 'c', name: 'C', kind: 'circle', position: [8, 47], radiusKm: 100, priority: 'must' })?.geometry
        .type,
    ).toBe('Polygon');
    expect(
      targetToDrawn({ id: 'k', name: 'K', kind: 'corridor', path: [[8, 47], [9, 48]], widthKm: 50, priority: 'must' })
        ?.geometry.type,
    ).toBe('LineString');
  });
});

describe('target diff', () => {
  const drawn = (id: string, lon = 8.6, lat = 47.37) => ({
    id,
    type: 'Feature' as const,
    geometry: { type: 'Point' as const, coordinates: [lon, lat] as [number, number] },
    properties: {},
  });

  it('reports an addition', () => {
    const diff = diffTargets([], [drawn('new')]);
    expect(diff.added).toHaveLength(1);
    expect(diff.updated).toHaveLength(0);
    expect(diff.removed).toHaveLength(0);
  });

  it('reports a move as an update, not as add and remove', () => {
    const diff = diffTargets([point('a')], [drawn('a', 9, 48)]);
    expect(diff.added).toHaveLength(0);
    expect(diff.removed).toHaveLength(0);
    expect(diff.updated).toHaveLength(1);
  });

  it('reports a deletion', () => {
    const diff = diffTargets([point('a'), point('b')], [drawn('a')]);
    expect(diff.removed).toEqual(['b']);
  });

  it('reports nothing when the map matches the store', () => {
    expect(diffTargets([point('a')], [drawn('a')])).toEqual({ added: [], updated: [], removed: [] });
  });
});

describe('hit testing', () => {
  const project = ([lon, lat]: [number, number]) => ({ x: lon * 10, y: lat * 10 });

  it('finds the target under the click', () => {
    const targets: Target[] = [
      point('a'),
      { id: 'b', name: 'Site b', kind: 'point', position: [10, 50], priority: 'must' },
    ];
    expect(nearestTarget(targets, { x: 86, y: 474 }, project)?.id).toBe('a');
    expect(nearestTarget(targets, { x: 100, y: 500 }, project)?.id).toBe('b');
  });

  it('ignores clicks far from every target', () => {
    expect(nearestTarget([point('a')], { x: 900, y: 100 }, project)).toBeUndefined();
  });

  it('uses the polygon centre and the corridor middle', () => {
    const polygon: Target = {
      id: 'p',
      name: 'P',
      kind: 'polygon',
      polygon: [[[8, 47], [9, 47], [9, 48], [8, 48]]],
      priority: 'must',
    };
    const corridor: Target = {
      id: 'k',
      name: 'K',
      kind: 'corridor',
      path: [[0, 0], [10, 10]],
      widthKm: 50,
      priority: 'must',
    };
    expect(nearestTarget([polygon], { x: 85, y: 470 }, project)?.id).toBe('p');
    expect(nearestTarget([corridor], { x: 100, y: 100 }, project)?.id).toBe('k');
  });
});
