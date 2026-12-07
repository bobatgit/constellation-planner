/**
 * Role scaffolding, PRD section 8.2, work package W7.5, gates P7-3 and P7-6.
 *
 * The parts that can be checked without a live model are here: the fixed challenge checklist and
 * whether a response covers it, and the schema check a proposed patch must pass before the user is
 * ever shown one. What the model says is judged by these, not by how confident it sounds.
 */

import { PartialInputsSchema } from '@cp/schema';

/** The roles PRD 8.2 defines. */
export type RoleId = 'plainLanguage' | 'improvement' | 'challenge' | 'explain';

/** One item of the challenge checklist, with the words that signal it. */
export interface ChallengeCategory {
  /** Stable id. */
  id: string;
  /** The category, as PRD 8.2 words it. */
  label: string;
  /** Patterns that indicate the response addresses it. */
  signals: readonly RegExp[];
}

/**
 * The ten-item checklist from PRD 8.2.
 *
 * The signals are deliberately broad: this measures whether a category was addressed, not how well,
 * and a narrow pattern would report a missing category that the response had in fact covered.
 */
export const CHALLENGE_CATEGORIES: readonly ChallengeCategory[] = [
  {
    id: 'coverage-edge',
    label: 'Coverage edge cases',
    signals: [/edge of coverage/i, /polar/i, /\blatitud/i, /gap/i, /coverage edge/i],
  },
  {
    id: 'single-points',
    label: 'Single points of failure',
    signals: [
      /single point/i,
      /gateway concentration/i,
      /loss of a plane/i,
      /one gateway/i,
      /gateway is single/i,
      /single gateway/i,
      /concentrat/i,
    ],
  },
  {
    id: 'link-margin',
    label: 'Link margin realism',
    signals: [/\brain\b/i, /margin/i, /interference/i, /atmospher/i],
  },
  {
    id: 'spectrum',
    label: 'Spectrum and regulatory exposure',
    signals: [/spectrum/i, /allocation/i, /EPFD/i, /fil(ing|e)\b/i, /regulat/i],
  },
  {
    id: 'debris',
    label: 'Debris and disposal compliance',
    signals: [/debris/i, /disposal/i, /deorbit/i, /25[- ]year/i, /collision/i],
  },
  {
    id: 'terminal',
    label: 'Terminal feasibility',
    signals: [/terminal/i, /antenna/i, /tracking/i, /EIRP/i, /handheld/i],
  },
  {
    id: 'capacity',
    label: 'Capacity headroom at peak',
    signals: [/capacity/i, /headroom/i, /peak/i, /congest/i],
  },
  {
    id: 'latency',
    label: 'Latency for the use case',
    signals: [/latency/i, /delay/i, /round[- ]trip/i],
  },
  {
    id: 'radiation',
    label: 'Radiation environment',
    signals: [/radiation/i, /SEU/i, /total ionis/i, /shielding/i],
  },
  {
    id: 'phasing',
    label: 'Deployment phasing',
    signals: [/phasing/i, /deploy/i, /launch cadence/i, /initial operating/i],
  },
];

/** What a coverage check found. */
export interface ChallengeCoverage {
  /** Categories addressed. */
  covered: string[];
  /** Categories not addressed. */
  missing: string[];
  /** Covered over total, 0 to 1. */
  fraction: number;
}

/**
 * Measure which checklist categories a challenge response addresses.
 * @param text the model's response
 * @returns the covered and missing categories
 */
export function challengeCoverage(text: string): ChallengeCoverage {
  const covered: string[] = [];
  const missing: string[] = [];
  for (const category of CHALLENGE_CATEGORIES) {
    if (category.signals.some((signal) => signal.test(text))) {
      covered.push(category.id);
    } else {
      missing.push(category.id);
    }
  }
  return { covered, missing, fraction: covered.length / CHALLENGE_CATEGORIES.length };
}

/** The result of checking a proposed patch. */
export interface PatchCheck {
  /** True when every field the patch sets is acceptable. */
  ok: boolean;
  /** One message per problem, empty when ok. */
  problems: string[];
}

/**
 * Collect the dotted paths a value sets.
 *
 * Zod strips an unknown key rather than refusing it by default, so a hallucinated field such as
 * `orbit.altitudeKM` would otherwise parse to `{ orbit: {} }` and pass the guard while changing
 * nothing. Comparing what was offered with what the schema kept catches that at any depth, which is
 * why the check does not rely on every nested object being strict.
 * @param value the value to walk
 * @param prefix the path so far
 * @returns every leaf path, in insertion order
 */
export function setPaths(value: unknown, prefix = ''): string[] {
  if (value === null || typeof value !== 'object') {
    return [prefix];
  }
  if (Array.isArray(value)) {
    return value.flatMap((item, index) => setPaths(item, `${prefix}[${index}]`));
  }
  const entries = Object.entries(value as Record<string, unknown>);
  if (entries.length === 0) {
    return [prefix];
  }
  return entries.flatMap(([key, item]) => setPaths(item, prefix === '' ? key : `${prefix}.${key}`));
}

/**
 * Check a proposed patch against the project schema.
 *
 * The check is on the fields the patch sets, so a partial patch is valid: the point is to refuse a
 * patch that would write a value the rest of the application cannot use, and to refuse one that
 * names a field the application does not have.
 * @param patch the proposed change
 * @returns whether it is acceptable, and why not when it is not
 */
export function checkPatch(patch: unknown): PatchCheck {
  const parsed = PartialInputsSchema.safeParse(patch);
  if (!parsed.success) {
    return {
      ok: false,
      problems: parsed.error.issues.map(
        (issue: { path: PropertyKey[]; message: string }) => `${issue.path.join('.') || '(root)'}: ${issue.message}`,
      ),
    };
  }
  const kept = new Set(setPaths(parsed.data));
  const dropped = setPaths(patch).filter((path) => !kept.has(path));
  if (dropped.length > 0) {
    return {
      ok: false,
      problems: dropped.map((path) => `${path}: not a field the application recognises`),
    };
  }
  return { ok: true, problems: [] };
}
