/**
 * Physical constants, PRD section 4.2.
 *
 * Two radii appear on purpose: the ellipsoid semi-major axis for ground
 * positions, and the mean radius for coverage geometry, which the PRD states
 * with a single spherical Earth. Mixing them changes footprint areas by about
 * one part in a thousand, so each use is named.
 */

/** WGS-84 semi-major axis in kilometres. */
export const WGS84_A_KM = 6378.137;

/** WGS-84 inverse flattening. */
export const WGS84_INV_F = 298.257223563;

/** WGS-84 flattening. */
export const WGS84_F = 1 / WGS84_INV_F;

/** WGS-84 first eccentricity squared. */
export const WGS84_E2 = 2 * WGS84_F - WGS84_F * WGS84_F;

/** Mean Earth radius used by the coverage formulas in PRD section 4.3. */
export const EARTH_RADIUS_KM = 6371.0088;

/** Earth gravitational parameter in km³/s². */
export const MU_KM3_S2 = 398_600.4418;

/** Second zonal harmonic. */
export const J2 = 1.08263e-3;

/** Earth rotation rate in radians per second. */
export const EARTH_ROTATION_RAD_S = 7.2921159e-5;

/** Speed of light in kilometres per second. */
export const C_KM_S = 299_792.458;

/** Seconds in a day. */
export const SECONDS_PER_DAY = 86_400;
