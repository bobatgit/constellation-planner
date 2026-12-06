import { WGS84_A_KM, WGS84_E2 } from './constants';

/**
 * Reference frames, PRD section 4.5.
 *
 * Ground points use the WGS-84 ellipsoid; orbits are propagated in ECI and
 * rotated to ECEF through Greenwich mean sidereal time. The epoch is always an
 * argument, never read from a clock.
 */

/** A Cartesian position in kilometres. */
export type Vector3 = readonly [number, number, number];

const DEG = Math.PI / 180;

/**
 * Convert a geodetic position to Earth-centred, Earth-fixed Cartesian.
 * @param latDeg geodetic latitude in degrees
 * @param lonDeg longitude in degrees
 * @param heightKm height above the ellipsoid in kilometres
 * @returns ECEF position in kilometres
 */
export function geodeticToEcef(latDeg: number, lonDeg: number, heightKm = 0): Vector3 {
  const lat = latDeg * DEG;
  const lon = lonDeg * DEG;
  const sinLat = Math.sin(lat);
  const cosLat = Math.cos(lat);
  const n = WGS84_A_KM / Math.sqrt(1 - WGS84_E2 * sinLat * sinLat);
  return [
    (n + heightKm) * cosLat * Math.cos(lon),
    (n + heightKm) * cosLat * Math.sin(lon),
    (n * (1 - WGS84_E2) + heightKm) * sinLat,
  ];
}

/**
 * Convert Earth-fixed Cartesian back to a geodetic position, by iteration.
 * @param ecef ECEF position in kilometres
 * @returns latitude and longitude in degrees, and height in kilometres
 */
export function ecefToGeodetic(ecef: Vector3): { latDeg: number; lonDeg: number; heightKm: number } {
  const [x, y, z] = ecef;
  const lon = Math.atan2(y, x);
  const p = Math.hypot(x, y);
  let lat = Math.atan2(z, p * (1 - WGS84_E2));
  let height = 0;
  for (let iteration = 0; iteration < 12; iteration += 1) {
    const sinLat = Math.sin(lat);
    const n = WGS84_A_KM / Math.sqrt(1 - WGS84_E2 * sinLat * sinLat);
    height = p / Math.cos(lat) - n;
    lat = Math.atan2(z, p * (1 - (WGS84_E2 * n) / (n + height)));
  }
  return { latDeg: lat / DEG, lonDeg: lon / DEG, heightKm: height };
}

/**
 * Greenwich mean sidereal time from a Unix time, using the IAU 1982 linear
 * model. Good to a second of time over the century, which is far inside the
 * 20 km propagation gate.
 * @param unixSeconds seconds since 1970-01-01T00:00:00Z
 * @returns the angle in radians, in the range 0 to 2π
 */
export function gmstRadians(unixSeconds: number): number {
  const julianDate = unixSeconds / 86_400 + 2_440_587.5;
  const centuries = (julianDate - 2_451_545.0) / 36_525;
  const degrees =
    280.46061837 +
    360.98564736629 * (julianDate - 2_451_545.0) +
    0.000387933 * centuries * centuries -
    (centuries * centuries * centuries) / 38_710_000;
  const wrapped = ((degrees % 360) + 360) % 360;
  return wrapped * DEG;
}

/**
 * Rotate an ECI position into ECEF.
 * @param eci position in the inertial frame
 * @param gmst Greenwich mean sidereal time in radians
 * @returns the Earth-fixed position in kilometres
 */
export function eciToEcef(eci: Vector3, gmst: number): Vector3 {
  const cos = Math.cos(gmst);
  const sin = Math.sin(gmst);
  const [x, y, z] = eci;
  return [x * cos + y * sin, -x * sin + y * cos, z];
}

/**
 * Rotate an ECEF position back into ECI.
 * @param ecef position in the Earth-fixed frame
 * @param gmst Greenwich mean sidereal time in radians
 * @returns the inertial position in kilometres
 */
export function ecefToEci(ecef: Vector3, gmst: number): Vector3 {
  const cos = Math.cos(gmst);
  const sin = Math.sin(gmst);
  const [x, y, z] = ecef;
  return [x * cos - y * sin, x * sin + y * cos, z];
}
