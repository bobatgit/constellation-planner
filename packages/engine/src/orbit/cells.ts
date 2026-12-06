import { EARTH_RADIUS_KM } from './constants';

/**
 * Latitude and longitude cell index for Tier 2 coverage.
 *
 * The index answers one question: which satellites could be within a given
 * angular reach of a ground point? Correctness rests on two bounds, both of
 * which are proved in the tests rather than assumed:
 *
 * - the angular separation is at least the latitude difference, so only the
 *   point's row and its two neighbours can hold a satellite in reach;
 * - the separation is at least the longitude difference times the cosine of the
 *   largest absolute latitude involved, which fixes how many columns to scan.
 */

const DEG = Math.PI / 180;

/** A direction in kilometres, as the propagator returns it. */
export type Direction = readonly [number, number, number];

/**
 * Latitude and longitude of a direction, in degrees.
 * @param direction the position vector
 * @returns latitude and longitude in degrees
 */
export function directionToLatLon(direction: Direction): { latDeg: number; lonDeg: number } {
  const [x, y, z] = direction;
  const horizontal = Math.hypot(x, y);
  return {
    latDeg: Math.atan2(z, horizontal) / DEG,
    lonDeg: Math.atan2(y, x) / DEG,
  };
}

/** A built index for one instant. */
export interface CellIndex {
  /** Cell size in degrees, the same in both directions. */
  cellDeg: number;
  rows: number;
  columns: number;
  /** Satellite indices per cell, row-major. */
  buckets: Int32Array[];
}

/**
 * Build a cell index for one instant.
 * @param positions satellite positions
 * @param reachDeg angular reach of a satellite in degrees
 * @returns the index
 */
export function buildCellIndex(positions: readonly Direction[], reachDeg: number): CellIndex {
  const cellDeg = Math.min(30, Math.max(1, reachDeg));
  const rows = Math.max(1, Math.ceil(180 / cellDeg));
  const columns = Math.max(1, Math.ceil(360 / cellDeg));
  const buckets: number[][] = Array.from({ length: rows * columns }, () => []);

  positions.forEach((position, satelliteIndex) => {
    const { latDeg, lonDeg } = directionToLatLon(position);
    const row = Math.min(rows - 1, Math.max(0, Math.floor((latDeg + 90) / cellDeg)));
    const column = Math.min(columns - 1, Math.max(0, Math.floor((lonDeg + 180) / cellDeg)));
    (buckets[row * columns + column] as number[]).push(satelliteIndex);
  });

  return {
    cellDeg,
    rows,
    columns,
    buckets: buckets.map((bucket) => Int32Array.from(bucket)),
  };
}

/**
 * Satellite indices that could be within reach of a ground point.
 *
 * The result is a superset of the satellites actually in reach, which is what
 * the coverage run needs; the caller still does the exact test.
 * @param index the cell index for this instant
 * @param groundPoint the ground point
 * @param reachDeg angular reach in degrees
 * @returns candidate satellite indices, without duplicates
 */
export function candidatesFor(index: CellIndex, groundPoint: Direction, reachDeg: number): number[] {
  const { cellDeg, rows, columns, buckets } = index;
  const { latDeg, lonDeg } = directionToLatLon(groundPoint);
  const row = Math.min(rows - 1, Math.max(0, Math.floor((latDeg + 90) / cellDeg)));
  const column = Math.min(columns - 1, Math.max(0, Math.floor((lonDeg + 180) / cellDeg)));
  const candidates: number[] = [];
  const seen = new Set<number>();
  // A value exactly on a cell edge rounds down, so a satellite in reach can sit
  // one cell further away than the ratio suggests; the extra cell covers that.
  const rowSpan = Math.ceil(reachDeg / cellDeg) + 1;

  for (let candidateRow = Math.max(0, row - rowSpan); candidateRow <= Math.min(rows - 1, row + rowSpan); candidateRow += 1) {
    // A satellite in this row has an absolute latitude no larger than the row's
    // far edge, so that edge bounds the cosine in the longitude window.
    const rowFarLat = Math.min(90, -90 + (candidateRow + 1) * cellDeg);
    const cosFar = Math.cos(Math.min(89.999, Math.max(Math.abs(latDeg), rowFarLat)) * DEG);
    const whole = cosFar < 1e-6;
    const spanDeg = whole ? 360 : reachDeg / cosFar;
    const spanColumns = whole ? columns : Math.min(columns, Math.ceil(spanDeg / cellDeg) + 2);

    if (spanColumns >= columns) {
      // The window covers every column, so take the whole row once.
      for (let offset = 0; offset < columns; offset += 1) {
        const bucket = buckets[candidateRow * columns + offset];
        if (bucket !== undefined) {
          for (const satelliteIndex of bucket) {
            if (!seen.has(satelliteIndex)) {
              seen.add(satelliteIndex);
              candidates.push(satelliteIndex);
            }
          }
        }
      }
      continue;
    }

    for (let offset = -spanColumns; offset <= spanColumns; offset += 1) {
      const candidateColumn = ((column + offset) % columns + columns) % columns;
      const bucket = buckets[candidateRow * columns + candidateColumn];
      if (bucket === undefined) {
        continue;
      }
      for (const satelliteIndex of bucket) {
        if (!seen.has(satelliteIndex)) {
          seen.add(satelliteIndex);
          candidates.push(satelliteIndex);
        }
      }
    }
  }

  return candidates;
}

/**
 * Angular reach of a satellite footprint at an elevation mask.
 * @param satelliteRadiusKm orbit radius
 * @param minElevationDeg elevation mask
 * @returns the reach in degrees, padded by one degree
 */
export function reachDegFor(satelliteRadiusKm: number, minElevationDeg: number): number {
  const earthRadius = EARTH_RADIUS_KM;
  return Math.acos((earthRadius / satelliteRadiusKm) * Math.cos(Math.max(0, minElevationDeg) * DEG)) / DEG + 1;
}
