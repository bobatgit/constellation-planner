import type { Candidate, ProjectInputs, Override } from '@cp/schema';

/**
 * The single interface between the user interface and the engine, from PRD
 * sections 10.2 and 16.2. V2 replaces the implementation with a Rust engine
 * behind the same interface, so nothing here may leak a worker, DOM or Node
 * detail.
 */

/** Options for one solve. */
export interface SolveOptions {
  /** Upper bound on trade-off candidates. Defaults to five. */
  maxCandidates?: number;
}

/** Progress of one solve, emitted as the tiers complete. */
export interface SolveProgress {
  stage: 'tier1' | 'tier2';
  /** 0 to 1. */
  fraction: number;
}

/** Result of a Tier 1 solve. */
export interface SolveResult {
  candidates: Candidate[];
  recommendedId: string;
  overrides: Override[];
  /** Stable hash of the inputs that produced this result. */
  inputsHash: string;
  /** Set when the engine is a placeholder and computed nothing. */
  notice?: string;
}

/** Coverage statistics for a layout over the evaluation grid. */
export interface CoverageSummary {
  timeCoveredPct: number;
  satellitesInViewMin: number;
  satellitesInViewMean: number;
  satellitesInViewMax: number;
  maxGapMin: number;
  worstTargetId: string;
}

/** One link budget request. Phase 4 fills the fields in. */
export interface LinkBudgetRequest {
  downlinkMHz: number;
  uplinkMHz?: number;
  channelMHz: number;
  elevationDeg: number;
  slantRangeKm: number;
}

/** One link budget result. Phase 4 fills the fields in. */
export interface LinkBudgetResult {
  cOverN0DbHz: number;
  modulation: string;
  coding: string;
  marginDb: number;
}

/** Tier 2 verification of a Tier 1 design. */
export interface VerificationReport {
  status: 'pending' | 'verified' | 'differs';
  checkedAt: string;
  differences: { metric: string; tier1: number; tier2: number }[];
}

/** Removes a progress listener. */
export type Unsubscribe = () => void;

/** The one engine boundary the app is allowed to use. */
export interface EngineClient {
  solve(inputs: ProjectInputs, options?: SolveOptions): Promise<SolveResult>;
  evaluateLayout(candidate: Candidate): Promise<CoverageSummary>;
  linkBudget(request: LinkBudgetRequest): Promise<LinkBudgetResult>;
  verify(result: SolveResult): Promise<VerificationReport>;
  cancel(): void;
  onProgress(listener: (progress: SolveProgress) => void): Unsubscribe;
}
