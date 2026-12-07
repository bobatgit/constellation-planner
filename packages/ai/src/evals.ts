/**
 * Evaluation scoring, PRD section 8.4, work package W7.8, gate P7-3, decision D52.
 *
 * A prompt suite is scored on structured fields: does the answer parse as a patch, and does each
 * field it sets equal the expected value. Prose is never compared, because a golden sentence tests
 * the model's phrasing rather than whether the app got the right answer.
 */

import { checkPatch } from './roles';

/** One case in a suite. */
export interface EvalCase {
  /** Stable id, for a report a reader can act on. */
  id: string;
  /** The prompt the user would type. */
  prompt: string;
  /** The fields the correct answer sets. */
  expected: Record<string, unknown>;
}

/** What one answer scored. */
export interface CaseScore {
  /** Case id. */
  id: string;
  /** True when the answer parsed as a patch. */
  schemaValid: boolean;
  /** Fields that matched the expectation. */
  matched: string[];
  /** Fields that were wrong or missing. */
  mismatched: string[];
  /** True when the answer is schema-valid and every expected field matches exactly. */
  exact: boolean;
  /** Why it failed, when it did. */
  problem?: string;
}

/** What a suite scored. */
export interface SuiteScore {
  /** Cases scored. */
  total: number;
  /** Answers that parsed. */
  schemaValid: number;
  /** Answers that were exactly right. */
  exact: number;
  /** Schema validity rate, 0 to 1. */
  schemaValidRate: number;
  /** Field-level exact rate, 0 to 1. */
  exactRate: number;
  /** The cases that were not exact, with their reasons. */
  failures: CaseScore[];
}

/**
 * Compare one nested value with an expected one.
 *
 * Objects are compared field by field so a nested expectation is exact, and arrays are compared
 * element by element; anything else uses strict equality, which is what "field-level exact" means.
 * @param actual what the answer set
 * @param expected what it should have set
 * @returns true when they are equal
 */
export function valueMatches(actual: unknown, expected: unknown): boolean {
  if (expected === null || typeof expected !== 'object') {
    return actual === expected;
  }
  if (Array.isArray(expected)) {
    if (!Array.isArray(actual) || actual.length !== expected.length) {
      return false;
    }
    return expected.every((item, index) => valueMatches(actual[index], item));
  }
  if (actual === null || typeof actual !== 'object') {
    return false;
  }
  const actualRecord = actual as Record<string, unknown>;
  return Object.entries(expected as Record<string, unknown>).every(([key, value]) =>
    valueMatches(actualRecord[key], value),
  );
}

/**
 * Read a dotted path out of a patch.
 * @param patch the patch
 * @param path dotted path, for example `orbit.altitudeKm`
 * @returns the value, or undefined when the path is absent
 */
export function readPath(patch: unknown, path: string): unknown {
  let current: unknown = patch;
  for (const segment of path.split('.')) {
    if (current === null || typeof current !== 'object') {
      return undefined;
    }
    current = (current as Record<string, unknown>)[segment];
  }
  return current;
}

/**
 * Score one answer against its case.
 * @param testCase the case
 * @param answer what the model produced
 * @returns the score
 */
export function scoreCase(testCase: EvalCase, answer: unknown): CaseScore {
  const check = checkPatch(answer);
  if (!check.ok) {
    return {
      id: testCase.id,
      schemaValid: false,
      matched: [],
      mismatched: Object.keys(testCase.expected),
      exact: false,
      problem: check.problems.join('; '),
    };
  }
  const matched: string[] = [];
  const mismatched: string[] = [];
  for (const [path, expected] of Object.entries(testCase.expected)) {
    if (valueMatches(readPath(answer, path), expected)) {
      matched.push(path);
    } else {
      mismatched.push(path);
    }
  }
  return {
    id: testCase.id,
    schemaValid: true,
    matched,
    mismatched,
    exact: mismatched.length === 0,
  };
}

/**
 * Score a whole suite.
 * @param cases the cases and their answers, in order
 * @returns the rates and the failures
 */
export function scoreSuite(cases: ReadonlyArray<{ testCase: EvalCase; answer: unknown }>): SuiteScore {
  const scores = cases.map(({ testCase, answer }) => scoreCase(testCase, answer));
  const total = scores.length;
  const schemaValid = scores.filter((score) => score.schemaValid).length;
  const exact = scores.filter((score) => score.exact).length;
  return {
    total,
    schemaValid,
    exact,
    schemaValidRate: total === 0 ? 0 : schemaValid / total,
    exactRate: total === 0 ? 0 : exact / total,
    failures: scores.filter((score) => !score.exact),
  };
}
