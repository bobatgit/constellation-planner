import { describe, expect, it } from 'vitest';
import { DRAW_BUDGET, drawnIndices, levelOfDetail } from './lod';

/**
 * W6.4: the draw budget P6-2 depends on. The properties asserted here are the ones the
 * renderer relies on: never more than the budget, every plane still represented, and a smaller
 * point as the camera pulls back.
 */

describe('level of detail', () => {
  it('draws everything when the design fits the budget', () => {
    const settings = levelOfDetail(1_000, 500);
    expect(settings.maxDrawn).toBe(500);
    expect(settings.stride).toBe(1);
    expect(settings.thinned).toBe(false);
  });

  it('thins a design larger than the budget', () => {
    const settings = levelOfDetail(5_000, 20_000);
    expect(settings.thinned).toBe(true);
    expect(settings.maxDrawn).toBeLessThanOrEqual(DRAW_BUDGET);
    expect(settings.stride).toBeGreaterThan(1);
    // The thinning is even: every satellite up to the last one is covered by a stride step.
    expect(settings.maxDrawn * settings.stride).toBeGreaterThanOrEqual(20_000 - settings.stride);
  });

  it('uses a smaller point as the camera pulls back', () => {
    expect(levelOfDetail(500, 100).pixelSize).toBe(4);
    expect(levelOfDetail(5_000, 100).pixelSize).toBe(3);
    expect(levelOfDetail(20_000, 100).pixelSize).toBe(2);
  });

  it('keeps a design of exactly the budget unthinned', () => {
    expect(levelOfDetail(5_000, DRAW_BUDGET).thinned).toBe(false);
    expect(levelOfDetail(5_000, DRAW_BUDGET + 1).thinned).toBe(true);
  });

  it('refuses values it cannot draw', () => {
    expect(() => levelOfDetail(-1, 10)).toThrow(/Camera height/);
    expect(() => levelOfDetail(1, -1)).toThrow(/Satellite count/);
    expect(() => levelOfDetail(1, 10, 0)).toThrow(/budget/);
  });
});

describe('drawn indices', () => {
  it('takes every stride-th entry, so planes stay represented', () => {
    const settings = levelOfDetail(5_000, 66);
    expect(drawnIndices(66, settings)).toHaveLength(66);
    const thinned = levelOfDetail(5_000, 10_000);
    const indices = drawnIndices(10_000, thinned);
    expect(indices.length).toBeLessThanOrEqual(DRAW_BUDGET);
    expect(indices[0]).toBe(0);
    // The last drawn satellite is within one stride of the end, not beyond it: with a stride
    // of two, the last index of ten thousand is 9,998.
    expect(indices.at(-1)).toBeGreaterThanOrEqual(10_000 - thinned.stride);
  });

  it('returns nothing for an empty design', () => {
    expect(drawnIndices(0, levelOfDetail(1_000, 0))).toEqual([]);
  });
});
