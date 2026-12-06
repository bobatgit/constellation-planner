import { DEFAULT_RANKING, DEFAULT_WEIGHTS, SCHEMA_VERSION, type Project } from '@cp/schema';

/**
 * Project factory with the defaults from PRD section 2.
 *
 * Every default is listed in `assumed` so the "Assumed" badge is data, not UI
 * state (PRD section 2), and so clearing the badge survives a reload.
 */

/** Field paths that carry a defaulted value at project start. */
export const INITIAL_ASSUMED = [
  'coverage.mode',
  'coverage.nInView',
  'orbit.class',
  'decision.ranking',
  'decision.weights',
  'decision.audience',
] as const;

/**
 * Create an empty project.
 * @param name project name
 * @param now ISO timestamp, injected by tests
 * @returns a schema-valid project
 */
export function emptyProject(name = 'Untitled design', now = new Date().toISOString()): Project {
  return {
    schemaVersion: SCHEMA_VERSION,
    meta: {
      id: `p-${now.replace(/[^0-9]/g, '').slice(0, 14)}`,
      name,
      created: now,
      modified: now,
      appVersion: '0.1.0',
    },
    assumed: [...INITIAL_ASSUMED],
    inputs: {
      targets: [],
      coverage: { mode: 'continuous', nInView: 1 },
      orbit: { class: 'auto' },
      decision: {
        ranking: [...DEFAULT_RANKING],
        weights: { ...DEFAULT_WEIGHTS },
        audience: 'engineer',
      },
    },
  };
}

/**
 * Mark a field as confirmed by the user, removing it from `assumed`.
 * @param assumed current list
 * @param field field path, for example `orbit.class`
 * @returns a new list without the field
 */
export function confirmField(assumed: readonly string[], field: string): string[] {
  return assumed.filter((item) => item !== field);
}
