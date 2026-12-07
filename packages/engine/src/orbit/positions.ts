/**
 * Satellite positions at an instant, PRD sections 9.1 and 10.1, work package W6.3, D47.
 *
 * Both views sample this function at the scrubber instant. The globe draws what it returns and
 * the map draws the same values, so an agreement check between the two is a check of the
 * renderer rather than of two propagators.
 */

import { EARTH_RADIUS_KM } from './constants';
import { buildWalker } from './coverage-run';
import { positionEcef, subPoint } from './propagate';

/** One satellite's sub-point and altitude at an instant. */
export interface SatellitePosition {
  /** Walker id, so a viewer can label or colour by plane. */
  id: string;
  /** Plane index. */
  plane: number;
  /** Sub-satellite longitude, degrees. */
  lonDeg: number;
  /** Sub-satellite latitude, degrees. */
  latDeg: number;
  /** Altitude above the mean radius, kilometres. */
  altitudeKm: number;
}

/** What a position sample needs. */
export interface PositionQuery {
  /** Planes in the design. */
  planes: number;
  /** Satellites per plane. */
  perPlane: number;
  /** Circular altitude, kilometres. */
  altitudeKm: number;
  /** Inclination, degrees. */
  inclinationDeg: number;
  /** Project epoch, Unix seconds. */
  epochUnixSeconds: number;
  /** Seconds since the epoch, which is the scrubber offset. */
  offsetS: number;
}

/**
 * Positions of every satellite at one instant.
 *
 * The altitude is the geocentric radius minus the mean Earth radius, matching how the coverage
 * code measures elevation, so a satellite at 550 km reads 550 km rather than a latitude-dependent
 * approximation of it.
 * @param query the design and the instant
 * @returns one entry per satellite, in Walker order
 */
export function positionsAt(query: PositionQuery): SatellitePosition[] {
  if (query.planes <= 0 || query.perPlane <= 0) {
    throw new Error('A design needs at least one plane and one satellite per plane');
  }
  const satellites = buildWalker({
    totalSatellites: query.planes * query.perPlane,
    planes: query.planes,
    phasing: 1,
    altitudeKm: query.altitudeKm,
    inclinationDeg: query.inclinationDeg,
  });
  return satellites.map((satellite) => {
    const ecef = positionEcef(satellite, query.epochUnixSeconds, query.offsetS);
    const { latDeg, lonDeg } = subPoint(ecef);
    // Vector3 is a readonly triple, not an object with components.
    const radius = Math.hypot(ecef[0], ecef[1], ecef[2]);
    return { id: satellite.id, plane: satellite.plane, lonDeg, latDeg, altitudeKm: radius - EARTH_RADIUS_KM };
  });
}
