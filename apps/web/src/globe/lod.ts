/**
 * Level of detail for the globe, PRD 13.1 and work package W6.4.
 *
 * P6-2 asks for 2,000 satellites at 30 fps. Two things decide whether that is reachable: how
 * many objects the renderer is asked to draw, and how large each one is. This module answers
 * both from the camera height and the design size, so the renderer follows a budget instead of
 * hoping.
 */

/** How the renderer should draw the constellation at this distance. */
export interface LodSettings {
  /** Satellites drawn per frame, after thinning. */
  maxDrawn: number;
  /** Point size in pixels. */
  pixelSize: number;
  /** Draw every `stride`-th satellite; 1 means all of them. */
  stride: number;
  /** True when the constellation was thinned, so the interface can say so. */
  thinned: boolean;
}

/** Satellites the renderer is expected to carry at full frame rate, P6-2. */
export const DRAW_BUDGET = 2_000;

/**
 * Level of detail for a camera height.
 *
 * Close to the surface every satellite is distinct and drawn at four pixels; pulled back, they
 * are drawn smaller so they do not merge into a band. Above the draw budget the constellation is
 * thinned evenly rather than truncated, so a globe still shows the whole design.
 * @param cameraHeightKm camera altitude above the surface
 * @param totalSatellites satellites in the design
 * @param budget satellites the renderer is expected to carry
 * @returns what the renderer should draw
 */
export function levelOfDetail(
  cameraHeightKm: number,
  totalSatellites: number,
  budget: number = DRAW_BUDGET,
): LodSettings {
  if (cameraHeightKm < 0) {
    throw new Error('Camera height must not be negative');
  }
  if (totalSatellites < 0) {
    throw new Error('Satellite count must not be negative');
  }
  if (budget <= 0) {
    throw new Error('Draw budget must be positive');
  }

  const pixelSize = cameraHeightKm < 2_000 ? 4 : cameraHeightKm < 10_000 ? 3 : 2;
  if (totalSatellites <= budget) {
    return { maxDrawn: totalSatellites, pixelSize, stride: 1, thinned: false };
  }
  const stride = Math.ceil(totalSatellites / budget);
  return { maxDrawn: Math.ceil(totalSatellites / stride), pixelSize, stride, thinned: true };
}

/**
 * The satellites to draw for a level of detail.
 *
 * Thinning takes every `stride`-th entry from the design's own order, which keeps planes evenly
 * represented instead of drawing the first planes and none of the rest.
 * @param totalSatellites satellites in the design
 * @param settings the level of detail
 * @returns the indices to draw
 */
export function drawnIndices(totalSatellites: number, settings: LodSettings): number[] {
  const indices: number[] = [];
  for (let index = 0; index < totalSatellites; index += settings.stride) {
    indices.push(index);
  }
  return indices;
}
