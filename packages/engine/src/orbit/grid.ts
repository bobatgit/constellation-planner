import type { Target } from '@cp/schema';
import { distanceKm, type LonLat } from '../geodesy';
import { footprintRadiusKm } from './coverage';
import { EARTH_RADIUS_KM } from './constants';

const DEG = Math.PI / 180;

/**
 * Evaluation grid, PRD section 4.6.
 *
 * Candidates are laid out at a fixed spacing over the targets' bounding box,
 * with longitude steps widened towards the poles so local spacing stays even,
 * then clipped to the targets. The grid is capped at 5,000 points and is
 * coarsened rather than truncated when it would exceed that.
 */

/** Most points the grid may hold, PRD section 4.6. */
export const MAX_GRID_POINTS = 5000;

/** One grid point, with the target it belongs to. */
export interface GridPoint {
  lonLat: LonLat;
  /** True when the point is a zero-radius target, which is never coarsened. */
  exact: boolean;
}

/** The grid and anything the user should know about it. */
export interface EvaluationGrid {
  points: GridPoint[];
  spacingKm: number;
  coarsened: boolean;
  warning: string | undefined;
}

/** A latitude and longitude box. */
export interface Bounds {
  minLon: number;
  minLat: number;
  maxLon: number;
  maxLat: number;
}

/**
 * Point spacing for a satellite half-angle.
 * @param centralHalfAngleDeg satellite central half-angle in degrees
 * @returns the spacing in kilometres, at most 100
 */
export function gridSpacingKm(centralHalfAngleDeg: number): number {
  return Math.min(footprintRadiusKm(centralHalfAngleDeg) / 3, 100);
}

/**
 * A Fibonacci lattice of n points over the whole sphere, near equal-area.
 * @param count number of points
 * @returns longitudes and latitudes in degrees
 */
export function fibonacciLattice(count: number): LonLat[] {
  const points: LonLat[] = [];
  const goldenAngle = Math.PI * (3 - Math.sqrt(5));
  for (let index = 0; index < count; index += 1) {
    const z = 1 - (2 * index + 1) / count;
    const latitude = Math.asin(z);
    const longitude = goldenAngle * index;
    points.push([((longitude * 180) / Math.PI) % 360 - 180, (latitude * 180) / Math.PI]);
  }
  return points;
}

/**
 * Points inside a box at roughly the given spacing.
 * @param bounds the box in degrees
 * @param spacingKm wanted spacing in kilometres
 * @returns candidate points, in latitude rows
 */
export function boxLattice(bounds: Bounds, spacingKm: number): LonLat[] {
  const points: LonLat[] = [];
  const latStep = spacingKm / 111.195;
  for (let lat = bounds.minLat + latStep / 2; lat <= bounds.maxLat; lat += latStep) {
    const cosLat = Math.max(0.05, Math.cos((lat * Math.PI) / 180));
    const lonStep = spacingKm / (111.195 * cosLat);
    for (let lon = bounds.minLon + lonStep / 2; lon <= bounds.maxLon; lon += lonStep) {
      points.push([Number(lon.toFixed(6)), Number(lat.toFixed(6))]);
    }
  }
  return points;
}

/**
 * Whether a point lies inside a target.
 * @param point the candidate point
 * @param target the target
 * @returns true when the target covers the point
 */
export function targetContains(point: LonLat, target: Target): boolean {
  switch (target.kind) {
    case 'point':
      return distanceKm(point, target.position) < 1e-6;
    case 'circle':
      // Rim points sit exactly on the boundary, and rounding must not push them
      // outside their own target: a boundary point is inside it.
      return distanceKm(point, target.position) <= target.radiusKm + 0.01;
    case 'corridor': {
      const halfWidth = target.widthKm / 2;
      for (let index = 1; index < target.path.length; index += 1) {
        const a = target.path[index - 1] as LonLat;
        const b = target.path[index] as LonLat;
        if (distanceToSegmentKm(point, a, b) <= halfWidth + 0.01) {
          return true;
        }
      }
      return false;
    }
    case 'polygon':
      return target.polygon.some((ring) => ringContains(ring, point));
    case 'region':
      // Region polygons arrive with the Phase 2 boundary table; until then a
      // region is treated as unbounded and the caller clips it.
      return true;
    default:
      return false;
  }
}

/**
 * Distance from a point to a great-circle segment, in an equal-angle frame.
 * @param point the point
 * @param a segment start
 * @param b segment end
 * @returns the distance in kilometres
 */
export function distanceToSegmentKm(point: LonLat, a: LonLat, b: LonLat): number {
  const scale = Math.cos((point[1] * Math.PI) / 180);
  const ax = (a[0] - point[0]) * scale;
  const ay = a[1] - point[1];
  const bx = (b[0] - point[0]) * scale;
  const by = b[1] - point[1];
  const dx = bx - ax;
  const dy = by - ay;
  const lengthSquared = dx * dx + dy * dy;
  const t = lengthSquared === 0 ? 0 : Math.max(0, Math.min(1, -(ax * dx + ay * dy) / lengthSquared));
  return Math.hypot(ax + t * dx, ay + t * dy) * 111.195;
}

/**
 * Ray-cast test in longitude and latitude.
 * @param ring polygon ring
 * @param point the candidate point
 * @returns true when the point is inside the ring
 */
export function ringContains(ring: readonly LonLat[], point: LonLat): boolean {
  let inside = false;
  for (let index = 0, previous = ring.length - 1; index < ring.length; previous = index, index += 1) {
    const [xi, yi] = ring[index] as LonLat;
    const [xj, yj] = ring[previous] as LonLat;
    if (yi > point[1] !== yj > point[1]) {
      const crossing = ((xj - xi) * (point[1] - yi)) / (yj - yi) + xi;
      if (point[0] < crossing) {
        inside = !inside;
      }
    }
  }
  return inside;
}

/**
 * Bounding box of every target, padded by its size.
 * @param targets the targets
 * @returns the box in degrees
 */
export function boundsOf(targets: readonly Target[]): Bounds {
  let minLon = 180;
  let minLat = 90;
  let maxLon = -180;
  let maxLat = -90;
  const absorb = (lon: number, lat: number, padKm: number): void => {
    const padLat = padKm / 111.195;
    const padLon = padLat / Math.max(0.1, Math.cos((lat * Math.PI) / 180));
    minLon = Math.min(minLon, lon - padLon);
    maxLon = Math.max(maxLon, lon + padLon);
    minLat = Math.max(-90, Math.min(minLat, lat - padLat));
    maxLat = Math.min(90, Math.max(maxLat, lat + padLat));
  };
  for (const target of targets) {
    if (target.kind === 'point') {
      absorb(target.position[0], target.position[1], 0);
    } else if (target.kind === 'circle') {
      absorb(target.position[0], target.position[1], target.radiusKm);
    } else if (target.kind === 'corridor') {
      for (const point of target.path) {
        absorb(point[0], point[1], target.widthKm / 2);
      }
    } else if (target.kind === 'polygon') {
      for (const ring of target.polygon) {
        for (const point of ring) {
          absorb(point[0], point[1], 0);
        }
      }
    }
  }
  if (minLon > maxLon || minLat > maxLat) {
    return { minLon: -180, minLat: -90, maxLon: 180, maxLat: 90 };
  }
  return { minLon, minLat, maxLon, maxLat };
}

/**
 * Point a given distance and bearing from a start point.
 * @param start the start point
 * @param distanceKm distance along the sphere
 * @param bearingDeg bearing clockwise from north
 * @returns the destination point
 */
export function destinationPoint(start: LonLat, distanceKm: number, bearingDeg: number): LonLat {
  const angular = distanceKm / EARTH_RADIUS_KM;
  const bearing = bearingDeg * DEG;
  const lat1 = start[1] * DEG;
  const lon1 = start[0] * DEG;
  const lat2 = Math.asin(
    Math.sin(lat1) * Math.cos(angular) + Math.cos(lat1) * Math.sin(angular) * Math.cos(bearing),
  );
  const lon2 =
    lon1 +
    Math.atan2(
      Math.sin(bearing) * Math.sin(angular) * Math.cos(lat1),
      Math.cos(angular) - Math.sin(lat1) * Math.sin(lat2),
    );
  const lonDeg = (((lon2 / DEG + 540) % 360) + 360) % 360 - 180;
  return [Number(lonDeg.toFixed(6)), Number((lat2 / DEG).toFixed(6))];
}

/**
 * Initial bearing from one point to another, in degrees clockwise from north.
 * @param from start point
 * @param to end point
 * @returns the bearing in degrees
 */
export function bearingBetween(from: LonLat, to: LonLat): number {
  const lat1 = from[1] * DEG;
  const lat2 = to[1] * DEG;
  const dLon = (to[0] - from[0]) * DEG;
  const y = Math.sin(dLon) * Math.cos(lat2);
  const x = Math.cos(lat1) * Math.sin(lat2) - Math.sin(lat1) * Math.cos(lat2) * Math.cos(dLon);
  return ((Math.atan2(y, x) / DEG) + 360) % 360;
}

/**
 * Build the evaluation grid for a set of targets.
 * @param targets the targets, at least one
 * @param centralHalfAngleDeg satellite central half-angle in degrees
 * @param cap most points allowed, 5,000 by default
 * @returns the grid, its spacing and whether it had to be coarsened
 */
export function buildGrid(
  targets: readonly Target[],
  centralHalfAngleDeg: number,
  cap = MAX_GRID_POINTS,
): EvaluationGrid {
  let spacingKm = gridSpacingKm(centralHalfAngleDeg);
  const bounds = boundsOf(targets);
  let coarsened = false;
  let points: GridPoint[] = [];

  // Jump the spacing straight to one that fits the cap. The loop below has to
  // materialise a lattice before it can count it, and a region target has no boundary
  // yet, so its bounds are the whole globe: the first attempt alone built 4,484 points
  // in 393 ms, of which 120 were used.
  const estimate = (spacing: number): number => {
    const latSpanDeg = Math.max(1e-6, bounds.maxLat - bounds.minLat);
    const lonSpanDeg = Math.max(1e-6, bounds.maxLon - bounds.minLon);
    const latStepDeg = Math.max(1e-6, spacing / 111.32);
    const midLat = ((bounds.minLat + bounds.maxLat) / 2) * DEG;
    const lonStepDeg = Math.max(1e-6, latStepDeg / Math.max(0.2, Math.cos(midLat)));
    return (latSpanDeg / latStepDeg + 1) * (lonSpanDeg / lonStepDeg + 1);
  };
  for (let guard = 0; guard < 6 && estimate(spacingKm) > cap; guard += 1) {
    spacingKm *= Math.sqrt(estimate(spacingKm) / cap) * 1.05;
    coarsened = true;
  }

  for (let attempt = 0; attempt < 12; attempt += 1) {
    points = [];
    const seen = new Set<string>();
    for (const candidate of boxLattice(bounds, spacingKm)) {
      if (!targets.some((target) => targetContains(candidate, target))) {
        continue;
      }
      const key = `${candidate[0].toFixed(5)},${candidate[1].toFixed(5)}`;
      if (seen.has(key)) {
        continue;
      }
      seen.add(key);
      points.push({ lonLat: candidate, exact: false });
    }
    if (points.length <= cap) {
      break;
    }
    spacingKm *= 1.5;
    coarsened = true;
  }

  // A target with no lattice point inside it would otherwise vanish, so every
  // target contributes exact points: the site, eight rim points for a circle,
  // and offset samples along a corridor.
  const addExact = (lonLat: LonLat): void => {
    if (points.length >= cap) {
      return;
    }
    const key = `${lonLat[0].toFixed(5)},${lonLat[1].toFixed(5)}`;
    const exists = points.some(
      (point) => `${point.lonLat[0].toFixed(5)},${point.lonLat[1].toFixed(5)}` === key,
    );
    if (!exists) {
      points.push({ lonLat, exact: true });
    }
  };

  for (const target of targets) {
    if (target.kind === 'point') {
      addExact(target.position);
    } else if (target.kind === 'circle') {
      addExact(target.position);
      for (let step = 0; step < 8; step += 1) {
        addExact(destinationPoint(target.position, target.radiusKm, step * 45));
      }
    } else if (target.kind === 'corridor') {
      for (let index = 1; index < target.path.length; index += 1) {
        const from = target.path[index - 1] as LonLat;
        const to = target.path[index] as LonLat;
        const bearing = bearingBetween(from, to);
        const steps = Math.max(1, Math.ceil(distanceKm(from, to) / Math.max(1, spacingKm)));
        for (let step = 0; step <= steps; step += 1) {
          const fraction = step / steps;
          const along: LonLat = [
            from[0] + (to[0] - from[0]) * fraction,
            from[1] + (to[1] - from[1]) * fraction,
          ];
          addExact(destinationPoint(along, target.widthKm / 2, bearing + 90));
          addExact(destinationPoint(along, target.widthKm / 2, bearing - 90));
        }
      }
    }
  }

  return {
    points: points.slice(0, cap),
    spacingKm,
    coarsened,
    warning: coarsened
      ? `The grid was coarsened to a ${Math.round(spacingKm)} km spacing to stay under ${cap} points.`
      : undefined,
  };
}
