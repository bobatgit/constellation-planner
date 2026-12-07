import type { Candidate as SchemaCandidate, ProjectInputs } from '@cp/schema';
import { hashInputs } from './stub';
import type {
  CoverageSummary,
  EngineClient,
  LinkBudgetRequest,
  LinkBudgetResult,
  SolveOptions,
  SolveProgress,
  SolveResult,
  Unsubscribe,
  VerificationReport,
} from './client';
import type { PointCoverage } from './orbit/coverage-run';
import type { GridPoint } from './orbit/grid';
import type { AdviceCard } from './solver/advice';
import { selectTradeoffSet, type Candidate } from './solver/candidates';
import { positionsAt, type SatellitePosition } from './orbit/positions';
import { preferInput as preferInputEngine, solve as solveEngine, verifyWithTier2 } from './solver/solve';
import type { Readiness } from './readiness';

/**
 * The local engine client, D12 and PRD 11.
 *
 * This is the only path the app has to the engine. It maps the solver's output
 * onto PRD 11's results shape and carries the presentational extras — advice,
 * warnings, readiness and the Tier 2 sample — outside `results`, so nothing
 * presentational can be persisted by accident.
 *
 * A solve costs about a millisecond, so the client is asynchronous for interface
 * reasons rather than to yield the thread. Staleness is an ordering problem, and
 * it is handled with a monotonic generation stamped on every result: a caller
 * renders only when its generation is still current.
 */

/** A solve result with the transient data the UI needs. */
export interface LocalSolveResult extends SolveResult {
  /** Monotonic stamp; a smaller number than the client's current one is stale. */
  generation: number;
  readiness: Readiness;
  warnings: string[];
  advice: AdviceCard[];
  /** Points and per-point statistics behind the verification, for the heatmap. */
  sample?: { points: GridPoint[]; coverage: PointCoverage[] };
}

/** Cache key for a Tier 1 result awaiting verification. */
interface PendingVerification {
  inputs: ProjectInputs;
  candidate: SchemaCandidate;
  generation: number;
}

/**
 * Map an engine candidate onto the PRD 11 shape.
 * @param candidate engine candidate
 * @returns the schema candidate
 */
function toSchemaCandidate(candidate: Candidate): SchemaCandidate {
  return {
    id: candidate.id,
    orbitClass: candidate.orbitClass,
    altitudeKm: candidate.altitudeKm,
    inclinationDeg: candidate.inclinationDeg,
    planes: candidate.planes,
    perPlane: candidate.perPlane,
    totalSatellites: candidate.planes * candidate.perPlane,
    latencyMin: candidate.metrics.latencyMs / 60_000,
    binding: 'coverage',
  };
}

/** The local client. */
export class LocalEngineClient implements EngineClient {
  private generation = 0;

  private readonly clock: (() => string) | undefined;

  /**
   * @param clock returns an ISO timestamp; the engine may not read one itself
   */
  constructor(clock?: () => string) {
    this.clock = clock;
  }

  /**
   * Timestamp from the injected clock.
   * @returns an ISO timestamp
   */
  private timestamp(): string {
    if (this.clock === undefined) {
      throw new Error('LocalEngineClient needs a clock for timestamps; the engine must stay free of an ambient time source.');
    }
    return this.clock();
  }

  private readonly listeners = new Set<(progress: SolveProgress) => void>();

  private pending: PendingVerification | undefined;

  /**
   * The current generation, so a caller can tell a stale result from a fresh one.
   * @returns the newest generation number
   */
  currentGeneration(): number {
    return this.generation;
  }

  /**
   * Solve the inputs.
   * @param inputs project inputs
   * @param options candidate limit
   * @returns the PRD 11 result plus transient fields
   */
  async solve(inputs: ProjectInputs, options: SolveOptions = {}): Promise<LocalSolveResult> {
    await Promise.resolve();
    this.generation += 1;
    const generation = this.generation;
    this.emit({ stage: 'tier1', fraction: 1 });

    const engine = solveEngine(inputs);
    const limit = options.maxCandidates ?? 5;
    const candidates = engine.candidates.slice(0, limit).map(toSchemaCandidate);
    const recommended = candidates.find((candidate) => candidate.id === engine.recommendedId) ?? candidates[0];

    this.pending =
      recommended === undefined
        ? undefined
        : { inputs: engine.inputs, candidate: recommended, generation };

    return {
      generation,
      readiness: engine.readiness,
      warnings: [...engine.warnings, ...engine.overrides.map((item) => item.reason)],
      advice: engine.advice,
      inputsHash: hashInputs(engine.inputs),
      candidates,
      recommendedId: recommended?.id ?? '',
      overrides: engine.overrides,
      ...(engine.verification.sample === undefined ? {} : { sample: engine.verification.sample }),
    };
  }

  /**
   * Satellite positions at one instant, for the globe and the map, D47.
   * @param inputs current inputs
   * @param offsetS seconds since the reference epoch, which is the scrubber offset
   * @returns one position per satellite, or none when no design exists
   */
  async positionsFor(inputs: ProjectInputs, offsetS: number): Promise<SatellitePosition[]> {
    await Promise.resolve();
    const set = selectTradeoffSet(inputs);
    const recommended = set.candidates.find((candidate) => candidate.id === set.recommendedId);
    if (recommended === undefined) {
      return [];
    }
    return positionsAt({
      planes: recommended.planes,
      perPlane: recommended.perPlane,
      altitudeKm: recommended.altitudeKm,
      inclinationDeg: recommended.inclinationDeg,
      epochUnixSeconds: 1_797_000_000,
      offsetS,
    });
  }

  /**
   * Move a ranking category to the top and solve again, PRD 5.3 and 9.4.
   * @param inputs current inputs
   * @param category the category the user prefers
   * @returns the inputs with the new ranking and the solve that follows
   */
  async preferInput(
    inputs: ProjectInputs,
    category: ProjectInputs['decision']['ranking'][number],
  ): Promise<{ inputs: ProjectInputs; result: LocalSolveResult }> {
    await Promise.resolve();
    const preferred = preferInputEngine(inputs, category);
    const result = await this.solve(preferred.inputs);
    return { inputs: preferred.inputs, result };
  }

  /**
   * Verify the recommended design with Tier 2.
   *
   * The inputs are passed explicitly when the verification runs somewhere other than
   * the client that solved: a second worker hosts its own client, whose pending solve
   * is always empty. Relying on that state made every verification return `pending`,
   * so the badge could never leave Estimated.
   * @param result the Tier 1 result to verify
   * @param inputs the inputs that produced it, when the caller has them
   * @returns the verification report in the PRD 11 shape
   */
  async verify(result: SolveResult, inputs?: ProjectInputs): Promise<VerificationReport> {
    await Promise.resolve();
    const chosen =
      result.candidates.find((candidate) => candidate.id === result.recommendedId) ?? result.candidates[0];
    const resolvedInputs = inputs ?? this.pending?.inputs;
    if (chosen === undefined || resolvedInputs === undefined) {
      return { status: 'pending', checkedAt: this.timestamp(), differences: [] };
    }
    if (this.pending !== undefined && this.pending.candidate.id === chosen.id) {
      this.pending = { ...this.pending, inputs: resolvedInputs };
    }
    this.emit({ stage: 'tier2', fraction: 0.5 });
    const check = verifyWithTier2(
      {
        id: chosen.id,
        orbitClass: chosen.orbitClass,
        altitudeKm: chosen.altitudeKm,
        inclinationDeg: chosen.inclinationDeg,
        planes: chosen.planes,
        perPlane: chosen.perPlane,
        metrics: { satellites: chosen.totalSatellites, marginDeg: 0, latencyMs: 0 },
      },
      resolvedInputs,
    );
    this.emit({ stage: 'tier2', fraction: 1 });
    return {
      status: check.status === 'not-run' ? 'pending' : check.status,
      checkedAt: this.timestamp(),
      differences:
        check.status === 'differs'
          ? [{ metric: 'planes', tier1: check.tier1Planes, tier2: check.tier2Planes }]
          : [],
    };
  }

  /**
   * Evaluate one layout's coverage.
   * @param candidate the layout
   * @returns the coverage summary
   */
  async evaluateLayout(candidate: SchemaCandidate): Promise<CoverageSummary> {
    await Promise.resolve();
    const summary = verifyWithTier2(
      {
        id: candidate.id,
        orbitClass: candidate.orbitClass,
        altitudeKm: candidate.altitudeKm,
        inclinationDeg: candidate.inclinationDeg,
        planes: candidate.planes,
        perPlane: candidate.perPlane,
        metrics: { satellites: candidate.totalSatellites, marginDeg: 0, latencyMs: 0 },
      },
      {
        targets: [],
        coverage: { mode: 'continuous', nInView: 1 },
        orbit: { class: candidate.orbitClass },
        decision: {
          ranking: ['mustTargets', 'coverageType', 'throughput', 'terminalClass', 'orbitClass', 'frequency', 'shouldTargets'],
          weights: { satellites: 0.25, mass: 0.25, margin: 0.25, latency: 0.25 },
          audience: 'engineer',
        },
      },
    );
    return {
      timeCoveredPct: 0,
      satellitesInViewMin: summary.worstInView ?? 0,
      satellitesInViewMean: summary.worstInView ?? 0,
      satellitesInViewMax: summary.worstInView ?? 0,
      maxGapMin: 0,
      worstTargetId: '',
    };
  }

  /**
   * Link budgets arrive with Phase 4; this refuses rather than guessing.
   * @returns a rejected promise naming the phase
   */
  async linkBudget(_request: LinkBudgetRequest): Promise<LinkBudgetResult> {
    await Promise.resolve();
    throw new Error('Link budgets are built in Phase 4; the client refuses rather than inventing numbers.');
  }

  /**
   * Supersede any solve in flight: the generation moves on, so older results are
   * recognisable as stale.
   * @returns nothing
   */
  cancel(): void {
    this.generation += 1;
    this.pending = undefined;
  }

  /**
   * Listen for progress.
   * @param listener progress handler
   * @returns an unsubscribe function
   */
  onProgress(listener: (progress: SolveProgress) => void): Unsubscribe {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  /**
   * Emit progress to every listener.
   * @param progress the update
   */
  private emit(progress: SolveProgress): void {
    for (const listener of this.listeners) {
      listener(progress);
    }
  }
}
