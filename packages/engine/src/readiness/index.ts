import type { ProjectInputs } from '@cp/schema';

/**
 * Readiness levels R0–R3 from PRD section 5.2.
 *
 * Every level only looks at inputs the earlier level already needed, so the
 * result is deterministic and a missing input never hides behind a default
 * that PRD section 2 does not define.
 */

export type ReadinessLevel = 'R0' | 'R1' | 'R2' | 'R3';

/** One suggested next input. */
export interface NextInput {
  /** Field id from the PRD section 2 tables. */
  field: string;
  /** One sentence a user can act on. */
  message: string;
}

/** The readiness result. */
export interface Readiness {
  level: ReadinessLevel;
  next: NextInput | undefined;
}

const LEVEL_ORDER: Record<ReadinessLevel, number> = { R0: 0, R1: 1, R2: 2, R3: 3 };

/**
 * Compare two readiness levels.
 * @param a level
 * @param b level
 * @returns negative when a is lower than b
 */
export function compareReadiness(a: ReadinessLevel, b: ReadinessLevel): number {
  return LEVEL_ORDER[a] - LEVEL_ORDER[b];
}

/** True when at least one target exists, the R0 need. */
function hasTargets(inputs: ProjectInputs): boolean {
  return inputs.targets.length > 0;
}

/** True when link sizing inputs exist, the R2 need. */
function hasLinkInputs(inputs: ProjectInputs): boolean {
  const comms = inputs.comms;
  if (comms === undefined || inputs.terminal === undefined) {
    return false;
  }
  const channel = comms.channelMHz !== undefined && comms.channelMHz > 0;
  const throughput = comms.throughput !== undefined && comms.throughput.bps > 0;
  return channel || throughput;
}

/** True when demand and link-type detail exist, the R3 need. */
function hasFullDesignInputs(inputs: ProjectInputs): boolean {
  const comms = inputs.comms;
  if (comms === undefined) {
    return false;
  }
  const users = comms.users !== undefined && comms.users > 0;
  const demand = inputs.targets.some((target) => target.demand !== undefined && target.demand.value > 0);
  const gateways =
    inputs.ground !== undefined &&
    ((inputs.ground.fixed?.length ?? 0) > 0 || (inputs.ground.candidates?.length ?? 0) > 0);
  const storeForward =
    comms.linkType !== 'storeForward' || (comms.storeForward !== undefined && comms.storeForward.mbPerTerminalDay >= 0);
  return (users || demand) && (gateways || (inputs.ground === undefined && comms.linkType === 'storeForward')) && storeForward;
}

/**
 * Compute the readiness level and the most useful missing input.
 *
 * The choice of "most useful" follows the PRD section 2 level column, not a
 * sensitivity, because sensitivities need the Tier 1 solve that only exists
 * from R1. Phase 3 replaces the choice with the largest sensitivity.
 * @param inputs project inputs
 * @returns the level and the next input, if any
 */
export function computeReadiness(inputs: ProjectInputs): Readiness {
  if (!hasTargets(inputs)) {
    return { level: 'R0', next: { field: 'targets', message: 'Add at least one target on the map or in the table.' } };
  }
  if (inputs.comms === undefined) {
    return {
      level: 'R1',
      next: { field: 'comms.downlinkMHz', message: 'Set a downlink frequency so a link budget can be sized.' },
    };
  }
  if (inputs.terminal === undefined) {
    return {
      level: 'R1',
      next: { field: 'terminal.class', message: 'Choose the end-user terminal class so link closure can be checked.' },
    };
  }
  if (!hasLinkInputs(inputs)) {
    return {
      level: 'R1',
      next: { field: 'comms.throughput', message: 'Set a channel width or a throughput requirement.' },
    };
  }
  if (!hasFullDesignInputs(inputs)) {
    const needsUsers = (inputs.comms.users ?? 0) === 0;
    return {
      level: 'R2',
      next: needsUsers
        ? { field: 'comms.users', message: 'Add the number of users to size capacity and masses.' }
        : { field: 'ground.fixed', message: 'Add a gateway site or confirm store-and-forward delivery.' },
    };
  }
  return { level: 'R3', next: undefined };
}
