import type { Target } from '@cp/schema';
import { describe, expect, it } from 'vitest';
import { MAX_GRID_POINTS, buildGrid, distanceToSegmentKm, fibonacciLattice, gridSpacingKm, ringContains, targetContains } from './grid';

/**
 * Gate P2-6's grid requirements: near equal-area spacing, clipping to targets,
 * a 5,000 point cap, and determinism.
 */

const circle: Target = {
  id: 'c',
  name: 'Circle',
  kind: 'circle',
  position: [8.5, 47.4],
  radiusKm: 300,
  priority: 'must',
};

const square: Target = {
  id: 'p',
  name: 'Square',
  kind: 'polygon',
  polygon: [
    [
      [8, 47],
      [9, 47],
      [9, 48],
      [8, 48],
    ],
  ],
  priority: 'must',
};

const corridor: Target = {
  id: 'k',
  name: 'Corridor',
  kind: 'corridor',
  path: [
    [6, 45],
    [8, 47],
  ],
  widthKm: 100,
  priority: 'must',
};

describe('spacing and lattice', () => {
  it('uses lambda over three, capped at 100 km', () => {
    // A 30 degree half-angle gives a 1,112 km footprint radius, so the cap wins.
    expect(gridSpacingKm(30)).toBe(100);
    expect(gridSpacingKm(60)).toBe(100);
    // A 2 degree half-angle gives 74 km, which is under the cap.
    expect(gridSpacingKm(2)).toBeCloseTo(74, 0);
  });

  it('spreads a lattice evenly over the sphere', () => {
    const points = fibonacciLattice(1000);
    expect(points).toHaveLength(1000);
    const northern = points.filter((point) => point[1] > 0).length;
    expect(Math.abs(northern - 500)).toBeLessThan(40);
  });
});

describe('containment', () => {
  it('knows inside from outside a circle', () => {
    expect(targetContains([8.5, 47.4], circle)).toBe(true);
    expect(targetContains([15, 47.4], circle)).toBe(false);
  });

  it('knows inside from outside a polygon', () => {
    expect(targetContains([8.5, 47.5], square)).toBe(true);
    expect(targetContains([10, 47.5], square)).toBe(false);
  });

  it('measures distance to a corridor segment', () => {
    expect(distanceToSegmentKm([7, 46], [6, 45], [8, 47])).toBeLessThan(5);
    expect(distanceToSegmentKm([7, 49], [6, 45], [8, 47])).toBeGreaterThan(100);
  });

  it('treats a corridor as a buffered line', () => {
    expect(targetContains([7, 46], corridor)).toBe(true);
    expect(targetContains([7, 49], corridor)).toBe(false);
  });

  it('ray-casts a ring', () => {
    const ring: Array<[number, number]> = [
      [0, 0],
      [2, 0],
      [2, 2],
      [0, 2],
    ];
    expect(ringContains(ring, [1, 1])).toBe(true);
    expect(ringContains(ring, [3, 1])).toBe(false);
  });
});

describe('grid build', () => {
  it('clips to a circle and respects the cap', () => {
    const grid = buildGrid([circle], 20);
    expect(grid.points.length).toBeGreaterThan(20);
    expect(grid.points.length).toBeLessThanOrEqual(MAX_GRID_POINTS);
    for (const point of grid.points) {
      expect(targetContains(point.lonLat, circle)).toBe(true);
    }
  });

  it('coarsens a very large target rather than exceed the cap', () => {
    const world: Target = { ...circle, radiusKm: 2000 };
    const grid = buildGrid([world], 5);
    expect(grid.points.length).toBeLessThanOrEqual(MAX_GRID_POINTS);
  });

  it('keeps a point target even when the grid is coarse', () => {
    const site: Target = { id: 's', name: 'Site', kind: 'point', position: [8.5417, 47.3769], priority: 'must' };
    const grid = buildGrid([site], 5);
    expect(grid.points).toHaveLength(1);
    expect(grid.points[0]?.lonLat).toEqual([8.5417, 47.3769]);
  });

  it('keeps a tiny circle and a narrow corridor in the grid', () => {
    // A 1 km circle is far smaller than the 100 km spacing, so without rim
    // points it would produce an empty grid and a clean-looking summary.
    const tiny: Target = {
      id: 'tiny',
      name: 'Tiny',
      kind: 'circle',
      position: [8.5, 47.4],
      radiusKm: 1,
      priority: 'must',
    };
    const tinyGrid = buildGrid([tiny], 5);
    expect(tinyGrid.points.length).toBeGreaterThanOrEqual(9);
    expect(tinyGrid.points.every((point) => point.exact)).toBe(true);

    const narrow: Target = {
      id: 'narrow',
      name: 'Narrow',
      kind: 'corridor',
      path: [
        [8, 47],
        [9, 48],
      ],
      widthKm: 20,
      priority: 'must',
    };
    const narrowGrid = buildGrid([narrow], 5);
    expect(narrowGrid.points.length).toBeGreaterThan(2);
    expect(narrowGrid.points.some((point) => point.exact)).toBe(true);
  });

  it('is deterministic', () => {
    const first = JSON.stringify(buildGrid([square], 20).points);
    const second = JSON.stringify(buildGrid([square], 20).points);
    expect(first).toBe(second);
  });
});

describe('grid cap', () => {
  it('reaches a small cap without building the whole world lattice', () => {
    // A region target has no boundary before Phase 2's table, so its bounds are the
    // whole globe. Building the fine lattice first cost 4,484 points and 393 ms; the
    // spacing estimate must land near the cap instead.
    const region = {
      id: 'r',
      name: 'Region',
      kind: 'region' as const,
      regionCode: 'CH',
      priority: 'must' as const,
    };
    const started = performance.now();
    const grid = buildGrid([region], 5, 240);
    const spent = performance.now() - started;

    expect(grid.points.length).toBeLessThanOrEqual(240);
    expect(grid.points.length).toBeGreaterThan(0);
    expect(grid.coarsened).toBe(true);
    expect(spent).toBeLessThan(500);
  });
});
