/**
 * Feeder visibility, PRD section 14 and work package W5.6.
 *
 * A bent-pipe satellite can only serve a user while it also sees a gateway, because the
 * feeder link is part of the same path. P5-3 asks whether one satellite covers both for at
 * least 99.9 percent of time steps, and this module answers exactly that question: at each
 * step, is there a single satellite above the mask at the user point and the gateway?
 */

import { elevationDeg, type WalkerSatellite } from '../orbit/coverage-run';
import { geodeticToEcef } from '../orbit/frames';
import { positionEcef } from '../orbit/propagate';

/** The fraction P5-3 requires, PRD section 14. */
export const FEEDER_VISIBILITY_REQUIREMENT = 0.999;

/** What the check needs. */
export interface FeederVisibilityInput {
  /** The constellation. */
  satellites: readonly WalkerSatellite[];
  /** User point as `[lon, lat]` in degrees. */
  userPoint: readonly [number, number];
  /** Gateway point as `[lon, lat]` in degrees. */
  gatewayPoint: readonly [number, number];
  /** Epoch, Unix seconds. */
  epochUnixSeconds: number;
  /** Span to check, seconds. */
  spanS: number;
  /** Step, seconds. */
  stepS: number;
  /** Elevation mask, degrees. */
  minElevationDeg: number;
}

/** What the check found. */
export interface FeederVisibility {
  /** Steps examined. */
  steps: number;
  /** Steps where one satellite saw both ends. */
  jointlyVisibleSteps: number;
  /** Joint steps over total steps, 0 to 1. */
  fraction: number;
  /** True when the fraction reaches `FEEDER_VISIBILITY_REQUIREMENT`. */
  meetsRequirement: boolean;
}

/**
 * Fraction of steps in which a single satellite sees both ends of the link.
 *
 * Each step is judged separately: a satellite that sees the user and a different satellite
 * that sees the gateway is not a bent-pipe path, and the check must not accept it.
 * @param input the constellation, the two points and the sampling
 * @returns the joint visibility
 */
export function jointFeederVisibility(input: FeederVisibilityInput): FeederVisibility {
  if (input.spanS <= 0 || input.stepS <= 0) {
    throw new Error('Span and step must both be positive');
  }
  if (input.satellites.length === 0) {
    throw new Error('A visibility check needs at least one satellite');
  }
  const [userLon, userLat] = input.userPoint;
  const [gatewayLon, gatewayLat] = input.gatewayPoint;
  const userEcef = geodeticToEcef(userLat, userLon, 0);
  const gatewayEcef = geodeticToEcef(gatewayLat, gatewayLon, 0);

  const steps = Math.max(1, Math.floor(input.spanS / input.stepS));
  let jointlyVisibleSteps = 0;

  for (let step = 0; step < steps; step += 1) {
    const secondsSinceEpoch = step * input.stepS;
    let bothVisible = false;
    for (const satellite of input.satellites) {
      const ecef = positionEcef(satellite, input.epochUnixSeconds, secondsSinceEpoch);
      if (
        elevationDeg(ecef, userEcef) >= input.minElevationDeg &&
        elevationDeg(ecef, gatewayEcef) >= input.minElevationDeg
      ) {
        bothVisible = true;
        break;
      }
    }
    if (bothVisible) {
      jointlyVisibleSteps += 1;
    }
  }

  const fraction = jointlyVisibleSteps / steps;
  return {
    steps,
    jointlyVisibleSteps,
    fraction,
    meetsRequirement: fraction >= FEEDER_VISIBILITY_REQUIREMENT,
  };
}
