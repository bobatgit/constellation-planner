/**
 * Spherical geometry for the engine, PRD sections 4.3 and 10.1.
 *
 * Everything here is pure: no DOM, no library, deterministic. Turf is used only
 * as a test oracle (D22), never at runtime.
 */

/** Mean Earth radius, WGS-84 authalic value in kilometres. */
export const EARTH_RADIUS_KM = 6371.0088;

/** A longitude/latitude pair in degrees. */
export type LonLat = [number, number];

const DEG = Math.PI / 180;

/**
 * Area of a spherical cap of the given radius.
 * @param radiusKm cap radius in kilometres
 * @returns area in square kilometres
 */
export function sphericalCapAreaKm2(radiusKm: number): number {
  return 2 * Math.PI * EARTH_RADIUS_KM ** 2 * (1 - Math.cos(radiusKm / EARTH_RADIUS_KM));
}

/**
 * Radius of the cap with the given area, the inverse of the area formula.
 * @param areaKm2 area in square kilometres
 * @returns radius in kilometres
 */
export function capRadiusKm(areaKm2: number): number {
  const ratio = 1 - areaKm2 / (2 * Math.PI * EARTH_RADIUS_KM ** 2);
  return Math.acos(Math.min(1, Math.max(-1, ratio))) * EARTH_RADIUS_KM;
}

/**
 * Great-circle distance between two points.
 * @param a first point
 * @param b second point
 * @returns distance in kilometres
 */
export function distanceKm(a: LonLat, b: LonLat): number {
  const [lon1, lat1] = a;
  const [lon2, lat2] = b;
  const phi1 = lat1 * DEG;
  const phi2 = lat2 * DEG;
  const dPhi = phi2 - phi1;
  const dLambda = (lon2 - lon1) * DEG;
  const h = Math.sin(dPhi / 2) ** 2 + Math.cos(phi1) * Math.cos(phi2) * Math.sin(dLambda / 2) ** 2;
  return 2 * EARTH_RADIUS_KM * Math.asin(Math.min(1, Math.sqrt(h)));
}

/**
 * Length of a polyline of great-circle segments.
 * @param path at least two points
 * @returns length in kilometres
 */
export function polylineLengthKm(path: readonly LonLat[]): number {
  let total = 0;
  for (let index = 1; index < path.length; index += 1) {
    total += distanceKm(path[index - 1] as LonLat, path[index] as LonLat);
  }
  return total;
}

/**
 * Area of a corridor: a buffered great-circle polyline on the sphere.
 *
 * The band contributes 2·r·L and the two end caps π·r² each, so the result is
 * 2·r·L + π·r². Overlaps where the path turns sharply are not added twice,
 * which makes this an upper bound for a winding corridor; Phase 2 refines the
 * overlap case with cell clipping.
 * @param path polyline, at least two points
 * @param widthKm half-width in kilometres
 * @returns area in square kilometres
 */
export function corridorAreaKm2(path: readonly LonLat[], widthKm: number): number {
  return 2 * widthKm * polylineLengthKm(path) + Math.PI * widthKm ** 2;
}

/**
 * Signed area of a spherical polygon with the Girard formula on its vertices.
 * @param ring closed or open ring of points
 * @returns area in square kilometres, or 0 for fewer than three vertices
 */
export function polygonAreaKm2(ring: readonly LonLat[]): number {
  const count = ring.length;
  if (count < 3) {
    return 0;
  }
  let total = 0;
  for (let index = 0; index < count; index += 1) {
    const [lon1, lat1] = ring[index] as LonLat;
    const [lon2, lat2] = ring[(index + 1) % count] as LonLat;
    total += (lon2 - lon1) * DEG * (2 + Math.sin(lat1 * DEG) + Math.sin(lat2 * DEG));
  }
  return Math.abs((total * EARTH_RADIUS_KM ** 2) / 2);
}

/** A latitude/longitude rectangle. */
export interface LonLatBounds {
  minLon: number;
  minLat: number;
  maxLon: number;
  maxLat: number;
}

/**
 * Clip a ring to an axis-aligned latitude/longitude rectangle with the
 * Sutherland–Hodgman algorithm. Edges are planar in lon/lat, which is adequate
 * for the 1–5° cells Phase 2 uses and is exact for the rectangles themselves.
 * @param ring ring of points
 * @param bounds the cell
 * @returns the clipped ring, which may be empty
 */
export function clipRingToBounds(ring: readonly LonLat[], bounds: LonLatBounds): LonLat[] {
  type Edge = (point: LonLat) => boolean;
  const inside: Edge[] = [
    ([lon]) => lon >= bounds.minLon,
    ([lon]) => lon <= bounds.maxLon,
    ([, lat]) => lat >= bounds.minLat,
    ([, lat]) => lat <= bounds.maxLat,
  ];
  const intersect: Array<(a: LonLat, b: LonLat) => LonLat> = [
    (a, b) => [bounds.minLon, interpolateLat(a, b, bounds.minLon)],
    (a, b) => [bounds.maxLon, interpolateLat(a, b, bounds.maxLon)],
    (a, b) => [interpolateLon(a, b, bounds.minLat), bounds.minLat],
    (a, b) => [interpolateLon(a, b, bounds.maxLat), bounds.maxLat],
  ];

  let output: LonLat[] = [...ring];
  for (let edge = 0; edge < inside.length && output.length > 0; edge += 1) {
    const isInside = inside[edge] as Edge;
    const cut = intersect[edge] as (a: LonLat, b: LonLat) => LonLat;
    const input = output;
    output = [];
    for (let index = 0; index < input.length; index += 1) {
      const current = input[index] as LonLat;
      const previous = input[(index + input.length - 1) % input.length] as LonLat;
      const currentIn = isInside(current);
      const previousIn = isInside(previous);
      if (currentIn) {
        if (!previousIn) {
          output.push(cut(previous, current));
        }
        output.push(current);
      } else if (previousIn) {
        output.push(cut(previous, current));
      }
    }
  }
  return output;
}

function interpolateLat(a: LonLat, b: LonLat, lon: number): number {
  const span = b[0] - a[0];
  const t = span === 0 ? 0 : (lon - a[0]) / span;
  return a[1] + t * (b[1] - a[1]);
}

function interpolateLon(a: LonLat, b: LonLat, lat: number): number {
  const span = b[1] - a[1];
  const t = span === 0 ? 0 : (lat - a[1]) / span;
  return a[0] + t * (b[0] - a[0]);
}

/**
 * Area of one bound rectangle, used for grid cells.
 * @param bounds the cell
 * @returns area in square kilometres
 */
export function boundsAreaKm2(bounds: LonLatBounds): number {
  const latSpan = Math.sin(bounds.maxLat * DEG) - Math.sin(bounds.minLat * DEG);
  return Math.abs((bounds.maxLon - bounds.minLon) * DEG * latSpan * EARTH_RADIUS_KM ** 2);
}
