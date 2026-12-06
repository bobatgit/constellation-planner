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

/**
 * Reusable workspace for the cell index, so a run does not allocate per point.
 *
 * The arrays are sized once from the satellite count and the cell grid, then
 * refilled each step. Candidate collection writes into `buffer` and marks
 * satellites in `stamp`, which removes the per-point set.
 */
export interface CellWorkspace {
  cellDeg: number;
  rows: number;
  columns: number;
  /** First index of each cell in `order`. */
  starts: Int32Array;
  /** Satellite indices, grouped by cell. */
  order: Int32Array;
  /** Scratch counts while filling. */
  counts: Int32Array;
  /** Candidate indices for the point being evaluated. */
  buffer: Int32Array;
  /** Visited generation per satellite. */
  stamp: Int32Array;
  generation: number;
}

/**
 * Create a workspace for a satellite count.
 * @param satelliteCount how many satellites a run has
 * @param reachDeg angular reach in degrees
 * @returns the workspace
 */
export function createCellWorkspace(satelliteCount: number, reachDeg: number): CellWorkspace {
  const cellDeg = Math.min(30, Math.max(1, reachDeg));
  const rows = Math.max(1, Math.ceil(180 / cellDeg));
  const columns = Math.max(1, Math.ceil(360 / cellDeg));
  const cells = rows * columns;
  return {
    cellDeg,
    rows,
    columns,
    starts: new Int32Array(cells + 1),
    order: new Int32Array(satelliteCount),
    counts: new Int32Array(cells + 1),
    buffer: new Int32Array(satelliteCount),
    stamp: new Int32Array(satelliteCount).fill(-1),
    generation: 0,
  };
}

/**
 * Fill the workspace for one instant, by counting sort into cells.
 * @param workspace the workspace
 * @param positions satellite positions for this instant
 * @returns nothing
 */
export function fillCells(workspace: CellWorkspace, positions: readonly Direction[]): void {
  const { cellDeg, rows, columns, starts, order, counts } = workspace;
  counts.fill(0);
  const cellOf = new Int32Array(positions.length);
  for (let index = 0; index < positions.length; index += 1) {
    const { latDeg, lonDeg } = directionToLatLon(positions[index] as Direction);
    const row = Math.min(rows - 1, Math.max(0, Math.floor((latDeg + 90) / cellDeg)));
    const column = Math.min(columns - 1, Math.max(0, Math.floor((lonDeg + 180) / cellDeg)));
    const cell = row * columns + column;
    cellOf[index] = cell;
    counts[cell + 1] = (counts[cell + 1] as number) + 1;
  }
  for (let cell = 0; cell < rows * columns; cell += 1) {
    counts[cell + 1] = (counts[cell + 1] as number) + (counts[cell] as number);
  }
  starts.set(counts);
  const cursor = new Int32Array(rows * columns);
  for (let index = 0; index < positions.length; index += 1) {
    const cell = cellOf[index] as number;
    const at = (starts[cell] as number) + (cursor[cell] as number);
    order[at] = index;
    cursor[cell] = (cursor[cell] as number) + 1;
  }
}

/**
 * Collect candidate satellites for one ground point into the workspace buffer.
 * @param workspace the workspace, already filled for this instant
 * @param groundPoint the ground point
 * @param reachDeg angular reach in degrees
 * @returns the number of candidates written to `buffer`
 */
export function collectCandidates(workspace: CellWorkspace, groundPoint: Direction, reachDeg: number): number {
  const { cellDeg, rows, columns, starts, order, buffer, stamp } = workspace;
  const { latDeg, lonDeg } = directionToLatLon(groundPoint);
  const row = Math.min(rows - 1, Math.max(0, Math.floor((latDeg + 90) / cellDeg)));
  const column = Math.min(columns - 1, Math.max(0, Math.floor((lonDeg + 180) / cellDeg)));
  const rowSpan = Math.ceil(reachDeg / cellDeg) + 1;
  workspace.generation += 1;
  const generation = workspace.generation;
  let count = 0;

  for (let candidateRow = Math.max(0, row - rowSpan); candidateRow <= Math.min(rows - 1, row + rowSpan); candidateRow += 1) {
    const rowFarLat = Math.min(90, -90 + (candidateRow + 1) * cellDeg);
    const cosFar = Math.cos(Math.min(89.999, Math.max(Math.abs(latDeg), rowFarLat)) * DEG);
    const whole = cosFar < 1e-6;
    const spanDeg = whole ? 360 : reachDeg / cosFar;
    const spanColumns = whole ? columns : Math.min(columns, Math.ceil(spanDeg / cellDeg) + 2);
    const firstColumn = spanColumns >= columns ? 0 : column - spanColumns;
    const lastColumn = spanColumns >= columns ? columns - 1 : column + spanColumns;

    for (let candidateColumn = firstColumn; candidateColumn <= lastColumn; candidateColumn += 1) {
      const wrapped = ((candidateColumn % columns) + columns) % columns;
      const cell = candidateRow * columns + wrapped;
      const from = starts[cell] as number;
      const to = starts[cell + 1] as number;
      for (let at = from; at < to; at += 1) {
        const satelliteIndex = order[at] as number;
        if (stamp[satelliteIndex] === generation) {
          continue;
        }
        stamp[satelliteIndex] = generation;
        buffer[count] = satelliteIndex;
        count += 1;
      }
    }
  }
  return count;
}
