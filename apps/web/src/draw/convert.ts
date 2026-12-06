import { distanceKm, type LonLat } from '@cp/engine';
import type { Target } from '@cp/schema';

/**
 * Translation between GeoJSON features, which terra-draw owns, and project
 * targets, which the store owns.
 *
 * The mapping is pure so it can be tested without a map, and so a later desktop
 * shell can reuse it unchanged.
 */

/** A GeoJSON feature as terra-draw produces it. */
export interface DrawnFeature {
  id: string | number;
  type: 'Feature';
  geometry:
    | { type: 'Point'; coordinates: LonLat }
    | { type: 'Polygon'; coordinates: LonLat[][] }
    | { type: 'LineString'; coordinates: LonLat[] };
  properties: Record<string, unknown>;
}

/** Default corridor width in kilometres, PRD section 2.1. */
export const DEFAULT_CORRIDOR_WIDTH_KM = 100;

const round = (value: number): number => Math.round(value * 1e6) / 1e6;

/**
 * Centre of a ring, as the mean direction of its vertices on the sphere.
 *
 * Averaging longitudes would drift towards the equator-facing side for large
 * rings, because a degree of longitude shrinks with latitude; averaging unit
 * vectors has no such bias.
 * @param ring closed ring of points
 * @returns the centre point
 */
export function ringCentre(ring: readonly LonLat[]): LonLat {
  const closed =
    ring.length > 1 && ring[0]?.[0] === ring.at(-1)?.[0] && ring[0]?.[1] === ring.at(-1)?.[1]
      ? ring.slice(0, -1)
      : ring;
  let x = 0;
  let y = 0;
  let z = 0;
  for (const [lon, lat] of closed) {
    const phi = (lat * Math.PI) / 180;
    const lambda = (lon * Math.PI) / 180;
    x += Math.cos(phi) * Math.cos(lambda);
    y += Math.cos(phi) * Math.sin(lambda);
    z += Math.sin(phi);
  }
  const length = Math.hypot(x, y, z);
  if (length === 0) {
    return [0, 0];
  }
  const lat = (Math.asin(z / length) * 180) / Math.PI;
  const lon = (Math.atan2(y, x) * 180) / Math.PI;
  return [round(lon), round(lat)];
}

/**
 * Radius of a drawn circle, as the mean distance from its centre to its
 * vertices.
 * @param ring ring of the drawn circle
 * @returns radius in kilometres
 */
export function ringRadiusKm(ring: readonly LonLat[]): number {
  const centre = ringCentre(ring);
  const points = ring.slice(0, -1);
  if (points.length === 0) {
    return 0;
  }
  const total = points.reduce((sum, point) => sum + distanceKm(centre, point), 0);
  return Math.round(total / points.length);
}

/**
 * Convert one drawn feature into a target.
 * @param feature feature from terra-draw
 * @param existing target currently stored under the same id, if any
 * @returns the target, or undefined when the geometry is not supported
 */
export function drawnToTarget(feature: DrawnFeature, existing?: Target): Target {
  const id = String(feature.id);
  const name = typeof feature.properties['name'] === 'string' ? feature.properties['name'] : undefined;
  const base = {
    id,
    name: name ?? existing?.name ?? `Target ${id.slice(0, 6)}`,
    priority: existing?.priority ?? ('must' as const),
    ...(existing?.demand === undefined ? {} : { demand: existing.demand }),
  };

  const geometry = feature.geometry;
  if (geometry.type === 'Point') {
    const [lon, lat] = geometry.coordinates;
    if (existing?.kind === 'circle') {
      return { ...base, kind: 'circle', position: [round(lon), round(lat)], radiusKm: existing.radiusKm };
    }
    return { ...base, kind: 'point', position: [round(lon), round(lat)] };
  }
  if (geometry.type === 'LineString') {
    const path = geometry.coordinates.map(([lon, lat]): LonLat => [round(lon), round(lat)]);
    const widthKm = existing?.kind === 'corridor' ? existing.widthKm : DEFAULT_CORRIDOR_WIDTH_KM;
    return { ...base, kind: 'corridor', path, widthKm };
  }
  const ring = geometry.coordinates[0] ?? [];
  const rounded = ring.map(([lon, lat]): LonLat => [round(lon), round(lat)]);
  const isCircle = feature.properties['mode'] === 'circle' || existing?.kind === 'circle';
  if (isCircle) {
    return { ...base, kind: 'circle', position: ringCentre(rounded), radiusKm: ringRadiusKm(rounded) };
  }
  return { ...base, kind: 'polygon', polygon: [rounded] };
}

/**
 * Convert a stored target into a feature terra-draw can draw.
 * @param target stored target
 * @param circleSegments how many vertices approximate a circle
 * @returns the feature, or undefined for a region, which has no drawn geometry
 */
export function targetToDrawn(target: Target, circleSegments = 64): DrawnFeature | undefined {
  const properties: Record<string, unknown> = { name: target.name, mode: 'static' };
  if (target.kind === 'point') {
    return { id: target.id, type: 'Feature', geometry: { type: 'Point', coordinates: target.position }, properties };
  }
  if (target.kind === 'circle') {
    return {
      id: target.id,
      type: 'Feature',
      geometry: { type: 'Polygon', coordinates: [circleRing(target.position, target.radiusKm, circleSegments)] },
      properties: { ...properties, mode: 'circle' },
    };
  }
  if (target.kind === 'polygon') {
    const ring = target.polygon[0];
    if (ring === undefined) {
      return undefined;
    }
    return { id: target.id, type: 'Feature', geometry: { type: 'Polygon', coordinates: [ring] }, properties };
  }
  if (target.kind === 'corridor') {
    return { id: target.id, type: 'Feature', geometry: { type: 'LineString', coordinates: target.path }, properties };
  }
  return undefined;
}

/**
 * Vertices of a circle on the sphere, close on itself.
 * @param centre centre point
 * @param radiusKm radius in kilometres
 * @param segments vertex count
 * @returns a closed ring
 */
export function circleRing(centre: LonLat, radiusKm: number, segments = 64): LonLat[] {
  const earthRadius = 6371.0088;
  const angular = radiusKm / earthRadius;
  const [lon, lat] = centre;
  const phi1 = (lat * Math.PI) / 180;
  const lambda1 = (lon * Math.PI) / 180;
  const ring: LonLat[] = [];
  for (let index = 0; index < segments; index += 1) {
    const bearing = (index / segments) * 2 * Math.PI;
    const phi2 = Math.asin(
      Math.sin(phi1) * Math.cos(angular) + Math.cos(phi1) * Math.sin(angular) * Math.cos(bearing),
    );
    const lambda2 =
      lambda1 +
      Math.atan2(
        Math.sin(bearing) * Math.sin(angular) * Math.cos(phi1),
        Math.cos(angular) - Math.sin(phi1) * Math.sin(phi2),
      );
    ring.push([round((lambda2 * 180) / Math.PI), round((phi2 * 180) / Math.PI)]);
  }
  ring.push(ring[0] as LonLat);
  return ring;
}

/**
 * Serialise a value with sorted keys, so two equal targets compare equal
 * regardless of the order their fields were written in.
 * @param value value to serialise
 * @returns a stable string
 */
export function stableKey(value: unknown): string {
  return JSON.stringify(value, (_key, item: unknown) => {
    if (item === null || typeof item !== 'object' || Array.isArray(item)) {
      return item;
    }
    return Object.fromEntries(Object.entries(item as Record<string, unknown>).sort(([a], [b]) => a.localeCompare(b)));
  });
}

/** The change between stored targets and what the map now shows. */
export interface TargetDiff {
  added: Target[];
  updated: Target[];
  removed: string[];
}

/**
 * Compare stored targets with drawn features.
 * @param stored targets in the store
 * @param drawn features on the map
 * @returns additions, updates and removals
 */
export function diffTargets(stored: readonly Target[], drawn: readonly DrawnFeature[]): TargetDiff {
  const byId = new Map(stored.map((target) => [target.id, target]));
  const seen = new Set<string>();
  const added: Target[] = [];
  const updated: Target[] = [];

  for (const feature of drawn) {
    const id = String(feature.id);
    seen.add(id);
    const existing = byId.get(id);
    const target = drawnToTarget(feature, existing);
    if (existing === undefined) {
      added.push(target);
    } else if (stableKey(existing) !== stableKey(target)) {
      updated.push(target);
    }
  }

  // Only targets the map can draw may be reported as removed. A region has no
  // drawn geometry, so it must never look like a deleted feature.
  const removed = stored
    .filter((target) => targetToDrawn(target) !== undefined && !seen.has(target.id))
    .map((target) => target.id);
  return { added, updated, removed };
}

/** A point on screen, in canvas pixels. */
export interface ScreenPoint {
  x: number;
  y: number;
}

/**
 * Nearest target to a click, by screen distance. Used to select a target for
 * deletion without depending on how terra-draw marks selection internally.
 * @param targets stored targets
 * @param point click position in canvas pixels
 * @param project maps a longitude/latitude pair to canvas pixels
 * @param maxPx how far a click may land from a target
 * @returns the nearest target within the limit, or undefined
 */
export function nearestTarget(
  targets: readonly Target[],
  point: ScreenPoint,
  project: (lonLat: LonLat) => ScreenPoint,
  maxPx = 24,
): Target | undefined {
  let best: Target | undefined;
  let bestDistance = maxPx;
  for (const target of targets) {
    const anchor = targetAnchor(target);
    if (anchor === undefined) {
      continue;
    }
    const screen = project(anchor);
    const distance = Math.hypot(screen.x - point.x, screen.y - point.y);
    if (distance <= bestDistance) {
      best = target;
      bestDistance = distance;
    }
  }
  return best;
}

/**
 * A representative point for hit testing each target kind.
 * @param target stored target
 * @returns a longitude/latitude pair, or undefined for a region
 */
function targetAnchor(target: Target): LonLat | undefined {
  if (target.kind === 'point' || target.kind === 'circle') {
    return target.position;
  }
  if (target.kind === 'polygon') {
    const ring = target.polygon[0];
    return ring === undefined ? undefined : ringCentre(ring);
  }
  if (target.kind === 'corridor') {
    const middle = target.path[Math.floor(target.path.length / 2)];
    return middle;
  }
  return undefined;
}
