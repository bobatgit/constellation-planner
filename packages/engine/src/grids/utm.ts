/**
 * Universal Transverse Mercator, PRD section 9.2.
 *
 * The series are the standard Krüger expansions on WGS-84, accurate to
 * millimetres inside a zone, which is well inside the one-metre requirement of
 * gate P1-10. Reference libraries are used only in tests.
 */

/** WGS-84 semi-major axis in metres. */
export const UTM_A = 6_378_137;

/** WGS-84 flattening. */
export const UTM_F = 1 / 298.257223563;

const K0 = 0.9996;
const E2 = 2 * UTM_F - UTM_F * UTM_F;
const EP2 = E2 / (1 - E2);

/** A coordinate in the UTM grid. */
export interface UtmCoordinate {
  zone: number;
  /** True for southern latitudes. */
  south: boolean;
  easting: number;
  northing: number;
}

const RAD = Math.PI / 180;

/** Meridian of the zone centre, in degrees. */
function centralMeridian(zone: number): number {
  return zone * 6 - 183;
}

/**
 * Zone for a coordinate, including the Norway and Svalbard exceptions.
 *
 * Above 72°N zones 32 and 34 do not exist: 31 widens to 9°E and 33 to 21°E.
 * South-west Norway likewise forces zone 32 between 3°E and 12°E.
 * @param lat latitude in degrees
 * @param lon longitude in degrees
 * @returns the zone number
 */
export function zoneFor(lat: number, lon: number): number {
  const base = Math.min(60, Math.max(1, Math.floor((lon + 180) / 6) + 1));
  if (lat >= 56 && lat < 64 && lon >= 3 && lon < 12) {
    return 32;
  }
  if (lat >= 72 && lat < 84) {
    if (lon >= 0 && lon < 9) {
      return 31;
    }
    if (lon >= 9 && lon < 21) {
      return 33;
    }
    if (lon >= 21 && lon < 33) {
      return 35;
    }
    if (lon >= 33 && lon < 42) {
      return 37;
    }
  }
  return base;
}

/**
 * Latitude band letter for the UTM/MGRS grid, C to X, skipping I and O.
 * @param lat latitude in degrees
 * @returns the band letter, or undefined outside 80 degrees south to 84 north
 */
export function bandForLatitude(lat: number): string | undefined {
  const bands = 'CDEFGHJKLMNPQRSTUVWX';
  if (lat < -80 || lat > 84) {
    return undefined;
  }
  return bands[Math.min(bands.length - 1, Math.floor((lat + 80) / 8))];
}

/**
 * Convert latitude and longitude to UTM.
 * @param lat latitude in degrees
 * @param lon longitude in degrees
 * @returns the UTM coordinate
 */
export function latLonToUtm(lat: number, lon: number): UtmCoordinate {
  const zone = zoneFor(lat, lon);
  const lon0 = centralMeridian(zone);
  const phi = lat * RAD;
  const dLambda = (lon - lon0) * RAD;
  const sinPhi = Math.sin(phi);
  const cosPhi = Math.cos(phi);
  const tanPhi = Math.tan(phi);

  const n = UTM_A / Math.sqrt(1 - E2 * sinPhi * sinPhi);
  const t = tanPhi * tanPhi;
  const c = EP2 * cosPhi * cosPhi;
  const a = cosPhi * dLambda;

  const m =
    UTM_A *
    ((1 - E2 / 4 - (3 * E2 * E2) / 64 - (5 * E2 ** 3) / 256) * phi -
      ((3 * E2) / 8 + (3 * E2 * E2) / 32 + (45 * E2 ** 3) / 1024) * Math.sin(2 * phi) +
      ((15 * E2 * E2) / 256 + (45 * E2 ** 3) / 1024) * Math.sin(4 * phi) -
      ((35 * E2 ** 3) / 3072) * Math.sin(6 * phi));

  const easting =
    K0 * n * (a + ((1 - t + c) * a ** 3) / 6 + ((5 - 18 * t + t * t + 72 * c - 58 * EP2) * a ** 5) / 120) + 500_000;
  let northing =
    K0 *
    (m +
      n *
        tanPhi *
        ((a * a) / 2 +
          ((5 - t + 9 * c + 4 * c * c) * a ** 4) / 24 +
          ((61 - 58 * t + t * t + 600 * c - 330 * EP2) * a ** 6) / 720));
  const south = lat < 0;
  if (south) {
    northing += 10_000_000;
  }
  return { zone, south, easting, northing };
}

/**
 * Convert a UTM coordinate back to latitude and longitude.
 * @param coordinate UTM coordinate
 * @returns latitude and longitude in degrees
 */
export function utmToLatLon(coordinate: UtmCoordinate): [number, number] {
  const { zone, easting, northing } = coordinate;
  const x = easting - 500_000;
  const y = coordinate.south ? northing - 10_000_000 : northing;
  const m = y / K0;
  const mu = m / (UTM_A * (1 - E2 / 4 - (3 * E2 * E2) / 64 - (5 * E2 ** 3) / 256));

  const e1 = (1 - Math.sqrt(1 - E2)) / (1 + Math.sqrt(1 - E2));
  const phi1 =
    mu +
    ((3 * e1) / 2 - (27 * e1 ** 3) / 32) * Math.sin(2 * mu) +
    ((21 * e1 * e1) / 16 - (55 * e1 ** 4) / 32) * Math.sin(4 * mu) +
    ((151 * e1 ** 3) / 96) * Math.sin(6 * mu) +
    ((1097 * e1 ** 4) / 512) * Math.sin(8 * mu);

  const sinPhi1 = Math.sin(phi1);
  const cosPhi1 = Math.cos(phi1);
  const tanPhi1 = Math.tan(phi1);
  const c1 = EP2 * cosPhi1 * cosPhi1;
  const t1 = tanPhi1 * tanPhi1;
  const n1 = UTM_A / Math.sqrt(1 - E2 * sinPhi1 * sinPhi1);
  const r1 = (UTM_A * (1 - E2)) / (1 - E2 * sinPhi1 * sinPhi1) ** 1.5;
  const d = x / (n1 * K0);

  const lat =
    phi1 -
    ((n1 * tanPhi1) / r1) *
      ((d * d) / 2 -
        ((5 + 3 * t1 + 10 * c1 - 4 * c1 * c1 - 9 * EP2) * d ** 4) / 24 +
        ((61 + 90 * t1 + 298 * c1 + 45 * t1 * t1 - 252 * EP2 - 3 * c1 * c1) * d ** 6) / 720);
  const lon =
    (d -
      ((1 + 2 * t1 + c1) * d ** 3) / 6 +
      ((5 - 2 * c1 + 28 * t1 - 3 * c1 * c1 + 8 * EP2 + 24 * t1 * t1) * d ** 5) / 120) /
    cosPhi1;

  return [lat / RAD, centralMeridian(zone) + lon / RAD];
}
