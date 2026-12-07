import type { PointCoverage } from '@cp/engine';
import type { Candidate, GridPoint } from '@cp/engine';
import type { Target } from '@cp/schema';

/**
 * Map layers for results, PRD section 9.2.
 *
 * The builders are pure GeoJSON producers so their output can be checked exactly,
 * and the map only has to render what they return. Coverage colour comes from the
 * per-point statistics, so a heatmap cell and the panel figure cannot disagree.
 */

/** One GeoJSON feature with only what the layers read. */
export interface LayerFeature {
  type: 'Feature';
  geometry:
    | { type: 'Polygon'; coordinates: Array<Array<[number, number]>> }
    | { type: 'LineString'; coordinates: Array<[number, number]> }
    | { type: 'Point'; coordinates: [number, number] };
  properties: Record<string, string | number>;
}

/** A feature collection for a MapLibre source. */
export interface LayerCollection {
  type: 'FeatureCollection';
  features: LayerFeature[];
}

/**
 * Colour ramp endpoints for covered fraction: amber at zero to blue at one.
 *
 * The Okabe-Ito pair is used because a red to green ramp is unreadable for
 * red-green colour blindness, and coverage is the one thing this map exists to show.
 */
const LOW = [230, 159, 0] as const;
const HIGH = [0, 114, 178] as const;

/**
 * Colour for a covered fraction, interpolated between two endpoints.
 * @param fraction covered fraction between 0 and 1
 * @returns a CSS colour
 */
export function coverageColour(fraction: number): string {
  const clamped = Math.max(0, Math.min(1, fraction));
  const mix = [0, 1, 2].map((channel) =>
    Math.round((LOW[channel] as number) + ((HIGH[channel] as number) - (LOW[channel] as number)) * clamped),
  );
  return `rgb(${mix[0]}, ${mix[1]}, ${mix[2]})`;
}

/**
 * Ring approximating a circle on the ground.
 * @param centre longitude and latitude
 * @param radiusKm radius
 * @param segments vertex count
 * @returns a closed ring
 */
export function circleRing(centre: [number, number], radiusKm: number, segments = 48): Array<[number, number]> {
  const earthRadius = 6371.0088;
  const angular = radiusKm / earthRadius;
  const [lon, lat] = centre;
  const phi1 = (lat * Math.PI) / 180;
  const lambda1 = (lon * Math.PI) / 180;
  const ring: Array<[number, number]> = [];
  for (let index = 0; index < segments; index += 1) {
    const bearing = (index / segments) * 2 * Math.PI;
    const phi2 = Math.asin(Math.sin(phi1) * Math.cos(angular) + Math.cos(phi1) * Math.sin(angular) * Math.cos(bearing));
    const lambda2 =
      lambda1 +
      Math.atan2(
        Math.sin(bearing) * Math.sin(angular) * Math.cos(phi1),
        Math.cos(angular) - Math.sin(phi1) * Math.sin(phi2),
      );
    ring.push([Number(((lambda2 * 180) / Math.PI).toFixed(6)), Number(((phi2 * 180) / Math.PI).toFixed(6))]);
  }
  ring.push(ring[0] as [number, number]);
  return ring;
}

/**
 * Anchor point of a target, for the footprint centre.
 * @param target the target
 * @returns longitude and latitude
 */
export function anchorOf(target: Target): [number, number] {
  if (target.kind === 'point' || target.kind === 'circle') {
    return target.position;
  }
  if (target.kind === 'polygon') {
    const ring = target.polygon[0] ?? [];
    const count = Math.max(1, ring.length);
    const lon = ring.reduce((sum, point) => sum + point[0], 0) / count;
    const lat = ring.reduce((sum, point) => sum + point[1], 0) / count;
    return [Number(lon.toFixed(6)), Number(lat.toFixed(6))];
  }
  if (target.kind === 'corridor') {
    const middle = target.path[Math.floor(target.path.length / 2)] ?? [0, 0];
    return middle;
  }
  return [0, 0];
}

/**
 * Service areas: the ground area each target needs covered, drawn at the design's
 * footprint radius, PRD 9.2.
 *
 * These are not satellite footprints. Satellite positions and their moving
 * footprints arrive with the globe in Phase 6; naming this layer after them was
 * wrong, so it is renamed here.
 * @param targets the project targets
 * @param halfAngleDeg satellite half-angle at the mask
 * @param candidate the design being shown
 * @returns a feature collection
 */
export function serviceAreaCollection(
  targets: readonly Target[],
  halfAngleDeg: number,
  candidate: Candidate,
): LayerCollection {
  const features: LayerFeature[] = targets.map((target) => ({
    type: 'Feature',
    // A degree of arc is about 111.195 km, so the ground radius is the half-angle
    // in degrees times that.
    geometry: { type: 'Polygon', coordinates: [circleRing(anchorOf(target), halfAngleDeg * 111.195)] },
    properties: { name: target.name, kind: target.kind, design: candidate.id },
  }));
  return { type: 'FeatureCollection', features };
}

/**
 * Coverage heatmap cells, one small square per grid point.
 * @param points grid points
 * @param coverage per-point statistics
 * @param cellDeg cell half-size in degrees
 * @returns a feature collection
 */
export function coverageCollection(
  points: readonly GridPoint[],
  coverage: readonly PointCoverage[],
  cellDeg = 1,
): LayerCollection {
  const features: LayerFeature[] = [];
  points.forEach((point, index) => {
    const stats = coverage[index];
    if (stats === undefined) {
      return;
    }
    const [lon, lat] = point.lonLat;
    const ring: Array<[number, number]> = [
      [lon - cellDeg, lat - cellDeg],
      [lon + cellDeg, lat - cellDeg],
      [lon + cellDeg, lat + cellDeg],
      [lon - cellDeg, lat + cellDeg],
      [lon - cellDeg, lat - cellDeg],
    ];
    features.push({
      type: 'Feature',
      geometry: { type: 'Polygon', coordinates: [ring] },
      properties: {
        colour: coverageColour(stats.coveredFraction),
        coveredFraction: Number(stats.coveredFraction.toFixed(4)),
        maxGapS: Math.round(stats.maxGapS),
      },
    });
  });
  return { type: 'FeatureCollection', features };
}

/**
 * Ground track of one satellite, PRD section 9.2.
 *
 * The engine produces the sub-points; this only turns them into a line. A track
 * that crosses the antimeridian is split, because a single line would otherwise
 * draw across the whole map.
 * @param samples sub-points in time order
 * @param designId the design the track belongs to
 * @returns a feature collection, one line per continuous run
 */
export function trackCollection(
  samples: ReadonlyArray<{ t: number; latDeg: number; lonDeg: number }>,
  designId: string,
): LayerCollection {
  const features: LayerFeature[] = [];
  let run: Array<[number, number]> = [];
  for (const sample of samples) {
    const point: [number, number] = [Number(sample.lonDeg.toFixed(5)), Number(sample.latDeg.toFixed(5))];
    const previous = run.at(-1);
    if (previous !== undefined && Math.abs(point[0] - previous[0]) > 180) {
      // The track jumped the antimeridian: close this run and start another.
      if (run.length > 1) {
        features.push({
          type: 'Feature',
          geometry: { type: 'LineString', coordinates: run },
          properties: { design: designId },
        });
      }
      run = [];
    }
    run.push(point);
  }
  if (run.length > 1) {
    features.push({
      type: 'Feature',
      geometry: { type: 'LineString', coordinates: run },
      properties: { design: designId },
    });
  }
  return { type: 'FeatureCollection', features };
}


/**
 * Satellite positions as points, D47.
 *
 * The map draws the same instant the globe does, so a user comparing the two sees one
 * constellation rather than two computations. Plane index travels with each point so a viewer
 * can colour by plane without a second lookup.
 * @param positions satellite positions at the clock instant
 * @returns a feature collection of points
 */
export function satelliteCollection(
  positions: ReadonlyArray<{ id: string; plane: number; lonDeg: number; latDeg: number }>,
): LayerCollection {
  return {
    type: 'FeatureCollection',
    features: positions.map((position) => ({
      type: 'Feature' as const,
      geometry: {
        type: 'Point' as const,
        coordinates: [Number(position.lonDeg.toFixed(5)), Number(position.latDeg.toFixed(5))] as [number, number],
      },
      properties: { id: position.id, plane: position.plane },
    })),
  };
}
