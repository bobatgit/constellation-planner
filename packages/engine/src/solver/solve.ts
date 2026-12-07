import type { ProjectInputs } from '@cp/schema';
import { centralHalfAngleDeg } from '../orbit/coverage';
import { buildGrid, type GridPoint } from '../orbit/grid';
import type { PointCoverage } from '../orbit/coverage-run';
import { FEEDER_VISIBILITY_REQUIREMENT, jointFeederVisibility } from '../ground/feeder';
import { searchContinuous } from '../orbit/continuous';
import { buildWalker, runCoverage } from '../orbit/coverage-run';
import { computeReadiness, type Readiness } from '../readiness';
import { adviceRuleIds, advise, type AdviceCard } from './advice';
import { selectTradeoffSet, type Candidate, type TradeoffSet } from './candidates';
import { resolveConflicts, type Override } from './conflicts';

/**
 * The solve, PRD sections 5.1 and 5.2.
 *
 * There is no Compute button: one call takes the current inputs through readiness,
 * conflict resolution, candidate sizing, a Tier 2 check of the recommended design,
 * and the advisor. Everything is deterministic and takes its epoch as an argument,
 * so a result can be reproduced from the inputs alone.
 */

/** What a solve produced. */
export interface SolverResult {
  readiness: Readiness;
  /** Inputs after the conflict rules, which is what the candidates were sized from. */
  inputs: ProjectInputs;
  overrides: Override[];
  warnings: string[];
  candidates: Candidate[];
  recommendedId: string;
  /** Tier 2 agreement for the recommendation. */
  verification: Tier2Check;
  advice: AdviceCard[];
  /** True when the inputs are too thin for a design; the reason says what is missing. */
  incomplete: boolean;
}

/** Tier 2 agreement for one design, PRD 13.2. */
export interface Tier2Check {
  status: 'verified' | 'differs' | 'not-run';
  /** Planes the Tier 1 sizing chose. */
  tier1Planes: number;
  /** Planes the Tier 2 check implies, when it ran. */
  tier2Planes: number;
  /** Worst in-view count found, when it ran. */
  worstInView?: number;
  /** One sentence for the UI. */
  detail: string;
  /** The points and per-point statistics the check produced, for the heatmap. */
  sample?: { points: GridPoint[]; coverage: PointCoverage[] };
}

/** Options a solve accepts. */
export interface SolverOptions {
  /** Epoch in Unix seconds; defaults to the PRD reference epoch. */
  epochUnixSeconds?: number;
  /** Span and step for the Tier 2 check. The step is the full pass; defaults are D32's 86,400 s and 30 s. */
  spanS?: number;
  stepS?: number;
  /** Step for the coarse pass; defaults to four times the full step, per D35. */
  coarseStepS?: number;
}

const DEFAULT_EPOCH = 1_797_000_000;

/**
 * A short coverage run for the map's heatmap.
 *
 * Separate from any verdict: it is the picture behind the result, sampled over
 * 5,400 s at 300 s, which is milliseconds rather than the tens of seconds a full
 * Tier 2 pass costs.
 * @param candidate the recommended design
 * @param inputs project inputs
 * @param options solve options
 * @returns the points and their coverage, or undefined when there are no points
 */
function sampleCoverage(
  candidate: Candidate,
  inputs: ProjectInputs,
  options: SolverOptions,
): { points: GridPoint[]; coverage: PointCoverage[] } | undefined {
  const mask = inputs.minElevationDeg ?? 10;
  const grid = buildGrid(inputs.targets, centralHalfAngleDeg(candidate.altitudeKm, mask), 240);
  if (grid.points.length === 0) {
    return undefined;
  }
  const points = grid.points.slice(0, 120);
  const summary = runCoverage({
    satellites: buildWalker({
      totalSatellites: candidate.planes * candidate.perPlane,
      planes: candidate.planes,
      phasing: 1,
      altitudeKm: candidate.altitudeKm,
      inclinationDeg: candidate.inclinationDeg,
    }),
    points,
    epochUnixSeconds: options.epochUnixSeconds ?? DEFAULT_EPOCH,
    spanS: 5_400,
    stepS: 300,
    minElevationDeg: mask,
  });
  return { points, coverage: summary.points };
}

/**
 * Run a full solve.
 * @param inputs current project inputs
 * @param options epoch and Tier 2 sampling
 * @returns the design, the overrides and the advice
 */
export function solve(inputs: ProjectInputs, options: SolverOptions = {}): SolverResult {
  const readiness = computeReadiness(inputs);
  const resolved = resolveConflicts(inputs);
  const set = selectTradeoffSet(resolved.inputs);
  const recommended = set.candidates.find((candidate) => candidate.id === set.recommendedId);
  // D35 and D71: Tier 2 is a separate step, not part of Tier 1. Running it inside the
  // solve meant thousands of coverage steps at D32 settings before any result could
  // render, and the page showed "No design" while the worker was still measuring.
  // A caller that passes an explicit sampling wants the check inline, which is what the
  // engine tests and the CLI do.
  const inlineSampling = options.spanS !== undefined || options.stepS !== undefined;
  const mapSample = recommended === undefined ? undefined : sampleCoverage(recommended, resolved.inputs, options);
  const verification = recommended === undefined
    ? { status: 'not-run' as const, tier1Planes: 0, tier2Planes: 0, detail: 'No candidate is available yet.' }
    : inlineSampling
      ? verifyWithTier2(recommended, resolved.inputs, options)
      : {
          status: 'not-run' as const,
          tier1Planes: recommended.planes,
          tier2Planes: 0,
          detail: 'Tier 2 runs as a separate step; the client verifies the recommendation after the result is shown.',
          // The map paints its heatmap from a coverage sample, and it must not wait for
          // a verdict: this is a short, cheap run for the picture, not a measurement
          // anyone is judged on.
          ...(mapSample === undefined ? {} : { sample: mapSample }),
        };
  const advice =
    recommended === undefined
      ? advise({ inputs: resolved.inputs })
      : advise({
          inputs: resolved.inputs,
          availableHalfAngleDeg: centralHalfAngleDeg(recommended.altitudeKm, resolved.inputs.minElevationDeg ?? 10),
        });

  const adviceWithDeltas: AdviceCard[] = withDeltas(advice, resolved.inputs, set);

  // C13 cannot live with the input rules: the satellite count exists only after
  // sizing, so a solver-derived design was never checked for it.
  const oversized =
    recommended !== undefined && recommended.planes * recommended.perPlane > 10_000
      ? [`The design exceeds 10,000 satellites (${recommended.planes * recommended.perPlane}); capacity drivers are shown instead.`]
      : [];

  const feeder = recommended === undefined ? [] : feederWarnings(recommended, resolved.inputs, options);

  return {
    readiness,
    inputs: resolved.inputs,
    overrides: resolved.overrides,
    warnings: [...resolved.warnings, ...oversized, ...feeder],
    candidates: set.candidates,
    recommendedId: set.recommendedId,
    verification,
    advice: adviceWithDeltas,
    incomplete: readiness.level === 'R0',
  };
}

/**
 * Check the recommended design with a short Tier 2 run.
 * @param candidate the design to check
 * @param inputs inputs after conflict resolution
 * @param options epoch and sampling
 * @returns the agreement
 */
export function verifyWithTier2(
  candidate: Candidate,
  inputs: ProjectInputs,
  options: SolverOptions = {},
): Tier2Check {
  const mask = inputs.minElevationDeg ?? 10;
  const nInView = inputs.coverage.mode === 'continuous' ? inputs.coverage.nInView : 1;
  const grid = buildGrid(inputs.targets, centralHalfAngleDeg(candidate.altitudeKm, mask), 240);
  if (grid.points.length === 0) {
    return {
      status: 'not-run',
      tier1Planes: candidate.planes,
      tier2Planes: 0,
      detail: 'The targets give no evaluation points, so Tier 2 has nothing to check.',
    };
  }
  const satellites = buildWalker({
    totalSatellites: candidate.planes * candidate.perPlane,
    planes: candidate.planes,
    phasing: 1,
    altitudeKm: candidate.altitudeKm,
    inclinationDeg: candidate.inclinationDeg,
  });
  // D35 and W3.5: a coarse pass first, then a full pass. A 300 s step at LEO can skip
  // a whole pass, which produced both spurious agreement and spurious disagreement.
  // The full step is the engine default from D32.
  const points = grid.points.slice(0, 120);
  const spanS = options.spanS ?? 86_400;
  const fullStepS = options.stepS ?? 30;
  const coarseStepS = Math.min(options.coarseStepS ?? fullStepS * 4, spanS);
  const run = (stepS: number) =>
    runCoverage({
      satellites,
      points,
      epochUnixSeconds: options.epochUnixSeconds ?? DEFAULT_EPOCH,
      spanS,
      stepS,
      minElevationDeg: mask,
    });

  const coarse = run(coarseStepS);
  const summary = needsFullPass(coarse.worstInView, coarseStepS, fullStepS) ? run(fullStepS) : coarse;
  const sample = { points, coverage: summary.points };

  // Windows mode is judged on the gap and the contact time, not on in-view counts:
  // PRD 5.2 asks for a maximum gap, so an in-view test would badge a design
  // Verified that never meets the revisit requirement.
  if (inputs.coverage.mode === 'windows') {
    const allowedGapS = inputs.coverage.maxGapMin * 60;
    const requiredContactS = inputs.coverage.minContactMin * 60;
    const gapOk = summary.worstGapS <= allowedGapS;
    const contactOk = summary.contactMinS === 0 || summary.contactMinS >= requiredContactS;
    if (gapOk && contactOk) {
      return {
        status: 'verified',
        tier1Planes: candidate.planes,
        tier2Planes: candidate.planes,
        worstInView: summary.worstInView,
        detail: `Tier 2 agrees: worst gap ${Math.round(summary.worstGapS)} s inside the ${allowedGapS} s limit.`,
        sample,
      };
    }
    // The implied plane count comes from how far the gap is from the limit, with
    // no floor: a floor is what turned a total miss into agreement before.
    const ratio = allowedGapS === 0 ? 2 : Math.max(1.01, summary.worstGapS / allowedGapS);
    const impliedPlanes = Math.ceil(candidate.planes * Math.min(ratio, 8));
    return {
      status: 'differs',
      tier1Planes: candidate.planes,
      tier2Planes: impliedPlanes,
      worstInView: summary.worstInView,
      detail: `Differs: worst gap ${Math.round(summary.worstGapS)} s against a ${allowedGapS} s limit; Tier 1 gives ${candidate.planes} planes, Tier 2 implies ${impliedPlanes}.`,
      sample,
    };
  }

  // P3-4: Tier 2 sizes independently. It measures the smallest plane count that keeps
  // N in view at the candidate's satellites per plane, rather than rescaling the
  // candidate's own numbers: a count derived from the same design put the same value
  // on both sides of the comparison, so the check could not disagree with itself.
  const tier2 = searchContinuous(
    nInView,
    (trial) =>
      runCoverage({
        satellites: buildWalker({
          totalSatellites: trial.planes * trial.perPlane,
          planes: trial.planes,
          phasing: 1,
          altitudeKm: candidate.altitudeKm,
          inclinationDeg: candidate.inclinationDeg,
        }),
        points,
        epochUnixSeconds: options.epochUnixSeconds ?? DEFAULT_EPOCH,
        spanS,
        stepS: fullStepS,
        minElevationDeg: mask,
      }),
    { maxPlanes: 24, maxPerPlane: candidate.perPlane },
  );
  const measuredPlanes = tier2.candidate?.planes;

  // A point with nothing in view is a disagreement, whatever the arithmetic says:
  // no plane count makes an uncovered point covered. The measured count is reported
  // here too, so the figure never depends on what Tier 1 claimed.
  if (summary.worstInView === 0) {
    return {
      status: 'differs',
      tier1Planes: candidate.planes,
      tier2Planes: measuredPlanes ?? candidate.planes * 2,
      worstInView: 0,
      detail:
        measuredPlanes === undefined
          ? `Differs: no satellite is in view at the worst point, and no design the search placed covers it; Tier 1 gives ${candidate.planes} planes.`
          : `Differs: no satellite is in view at the worst point; Tier 1 gives ${candidate.planes} planes and the smallest design that covers it measures ${measuredPlanes}.`,
      sample,
    };
  }

  const tier2Planes = measuredPlanes ?? candidate.planes * 2;
  // Compare satellites, not planes. The measured design may split the same count into a
  // different number of planes, so a 3 by 22 and a 6 by 11 design of 66 satellites are
  // the same size and must not read as a disagreement. One plane of the candidate
  // remains the tolerance, per PRD 13.2.
  const tier2PerPlane = tier2.candidate?.perPlane ?? candidate.perPlane;
  const tier1Total = candidate.planes * candidate.perPlane;
  const tier2Total = tier2Planes * tier2PerPlane;
  const withinOnePlane = Math.abs(tier2Total - tier1Total) <= candidate.perPlane;
  const withinFifteen = tier1Total > 0 && Math.abs(tier2Total - tier1Total) / tier1Total <= 0.15;
  const agrees = withinOnePlane || withinFifteen;
  return {
    status: agrees ? 'verified' : 'differs',
    tier1Planes: candidate.planes,
    tier2Planes,
    worstInView: summary.worstInView,
    detail: agrees
      ? `Tier 2 agrees within tolerance: ${summary.worstInView} in view at the worst point, and ${tier2Total} satellites measured against ${tier1Total}.`
      : `Differs: Tier 1 gives ${tier1Total} satellites, Tier 2 measures ${tier2Total}.`,
    sample,
  };
}

/**
 * Move a category up the ranking and re-solve, the "prefer my input" action from
 * PRD section 5.3.
 * @param inputs current inputs
 * @param category the category the user prefers
 * @param options solve options
 * @returns the inputs with the new ranking and the solve that follows
 */
export function preferInput(
  inputs: ProjectInputs,
  category: ProjectInputs['decision']['ranking'][number],
  options: SolverOptions = {},
): { inputs: ProjectInputs; result: SolverResult } {
  const ranking = inputs.decision.ranking.filter((item) => item !== category);
  const preferred: ProjectInputs = {
    ...inputs,
    decision: { ...inputs.decision, ranking: [category, ...ranking] },
  };
  return { inputs: preferred, result: solve(preferred, options) };
}

/**
 * The advisor rule ids, re-exported so a caller can check coverage of PRD 6.2.
 * @returns the ids
 */
export function advisorRuleIds(): string[] {
  return adviceRuleIds();
}

/**
 * Preview a card's action, D36: the delta is computed, never guessed.
 * @param inputs current inputs
 * @param card the advice card
 * @param options solve options
 * @returns the satellite counts before and after, or undefined when the card has no
 *   concrete change
 */
export function previewAdvice(
  inputs: ProjectInputs,
  card: AdviceCard,
  options: SolverOptions = {},
): { satellitesBefore: number; satellitesAfter: number; deltaSatellites: number } | undefined {
  const change = card.change;
  if (change === undefined) {
    return undefined;
  }
  const changed = applyAdviceChange(inputs, change);
  const before = solve(inputs, options);
  const after = solve(changed, options);
  // Satellites, not planes: the card shows a count a reader compares with the design.
  const total = (result: SolverResult): number => {
    const recommended = result.candidates.find((candidate) => candidate.id === result.recommendedId);
    return recommended === undefined ? 0 : recommended.planes * recommended.perPlane;
  };
  const satellitesBefore = total(before);
  const satellitesAfter = total(after);
  return { satellitesBefore, satellitesAfter, deltaSatellites: satellitesAfter - satellitesBefore };
}

/**
 * Apply a card's change to the inputs.
 * @param inputs project inputs
 * @param change the card's change
 * @returns the changed inputs
 */
function applyAdviceChange(inputs: ProjectInputs, change: NonNullable<AdviceCard['change']>): ProjectInputs {
  return {
    ...inputs,
    orbit:
      change.input === 'orbit.family'
        ? { ...inputs.orbit, family: change.to as ProjectInputs['orbit']['family'] }
        : inputs.orbit,
    comms:
      change.input === 'comms.availabilityPct' && inputs.comms !== undefined
        ? { ...inputs.comms, availabilityPct: Number(change.to) }
        : change.input === 'comms.throughputBasis' && inputs.comms?.throughput !== undefined
          ? {
              ...inputs.comms,
              throughput: { ...inputs.comms.throughput, basis: change.to as 'terminal' | 'point' | 'total' },
            }
          : inputs.comms,
  };
}

/**
 * Attach each card's satellite delta, computed where the solve already runs, D36.
 *
 * A card's change is applied and the trade-off set is rebuilt, which is the cheap
 * Tier 1 path: the advice itself is not recomputed, so this cannot recurse. Doing
 * this in the panel's render cost several solves per paint on the main thread.
 * @param advice the cards
 * @param inputs the inputs the solve used
 * @param set the trade-off set the solve produced
 * @returns the cards, with a delta where the action changes something concrete
 */
function withDeltas(advice: AdviceCard[], inputs: ProjectInputs, set: TradeoffSet): AdviceCard[] {
  const totalOf = (candidate: Candidate | undefined): number =>
    candidate === undefined ? 0 : candidate.planes * candidate.perPlane;
  const before = totalOf(set.candidates.find((candidate) => candidate.id === set.recommendedId));
  return advice.map((card) => {
    const change = card.change;
    if (change === undefined) {
      return card;
    }
    const preview = selectTradeoffSet(applyAdviceChange(inputs, change));
    const previewCandidate = preview.candidates.find((candidate) => candidate.id === preview.recommendedId);
    const after = totalOf(previewCandidate);
    // A change the sweep cannot see produces an identical set, and a +0 would claim the
    // action had been measured when nothing moved. Those cards carry no delta.
    if (preview.recommendedId === set.recommendedId && after === before) {
      return card;
    }
    return { ...card, deltaSatellites: after - before };
  });
}

/**
 * Whether a full pass must follow the coarse one, D35 and W3.5.
 *
 * A coarse pass that finds nothing in view settles the verdict: no plane count
 * rescues an uncovered point, so the full pass is skipped. Every other case is
 * judged on the full pass, because a coarse step can also miss a pass and report
 * agreement that the full pass does not confirm.
 * @param coarseWorstInView worst in-view count from the coarse pass
 * @param coarseStepS coarse step in seconds
 * @param fullStepS full step in seconds
 * @returns true when the full pass must run
 */
export function needsFullPass(coarseWorstInView: number, coarseStepS: number, fullStepS: number): boolean {
  if (coarseWorstInView === 0) {
    return false;
  }
  return coarseStepS !== fullStepS;
}

/**
 * Warn when a bent-pipe design cannot see both ends of the link often enough, P5-3.
 *
 * The check is geometric: one satellite must be above the mask at the user point and at a
 * gateway in the same step. It runs over a short span at the D32 coarse step, and stops at
 * the first pair that already fails rather than measuring every pair.
 * @param candidate the recommended design
 * @param inputs project inputs
 * @param options solve options
 * @returns one warning when the requirement is missed, otherwise an empty list
 */
function feederWarnings(candidate: Candidate, inputs: ProjectInputs, options: SolverOptions): string[] {
  if (inputs.comms?.linkType !== 'bentPipe') {
    return [];
  }
  const sites = [...(inputs.ground?.fixed ?? []), ...(inputs.ground?.candidates ?? [])].slice(0, 8);
  const users = inputs.targets.flatMap((target) => targetPointsOf(target)).slice(0, 8);
  if (sites.length === 0 || users.length === 0) {
    return [];
  }
  const satellites = buildWalker({
    totalSatellites: candidate.planes * candidate.perPlane,
    planes: candidate.planes,
    phasing: 1,
    altitudeKm: candidate.altitudeKm,
    inclinationDeg: candidate.inclinationDeg,
  });
  const mask = inputs.minElevationDeg ?? 10;
  let worst = 1;
  for (const userPoint of users) {
    // A target needs one gateway that serves it, not every gateway: judging each pair and
    // taking the worst made a design with a gateway beside each target warn about the far
    // pair. Each user point is judged by its best gateway.
    let bestForUser = 0;
    for (const gatewayPoint of sites) {
      const visibility = jointFeederVisibility({
        satellites,
        userPoint,
        gatewayPoint,
        epochUnixSeconds: options.epochUnixSeconds ?? DEFAULT_EPOCH,
        spanS: 3_600,
        stepS: 60,
        minElevationDeg: mask,
      });
      bestForUser = Math.max(bestForUser, visibility.fraction);
      if (bestForUser >= FEEDER_VISIBILITY_REQUIREMENT) {
        break;
      }
    }
    worst = Math.min(worst, bestForUser);
    if (worst < FEEDER_VISIBILITY_REQUIREMENT) {
      return [
        `Bent-pipe feeder visibility reaches ${(worst * 100).toFixed(2)} percent, below the ${(FEEDER_VISIBILITY_REQUIREMENT * 100).toFixed(1)} percent the design needs; move a gateway or switch to store-and-forward.`,
      ];
    }
  }
  return [];
}

/**
 * The points a target contributes to the feeder check.
 *
 * A corridor is its path vertices and a polygon its ring vertices, so the shipping corridor
 * from PRD 15.4 is checked rather than skipped for having no single anchor.
 * @param target the target
 * @returns its points, empty when the shape has no geometry yet
 */
function targetPointsOf(target: ProjectInputs['targets'][number]): Array<[number, number]> {
  if (target.kind === 'point' || target.kind === 'circle') {
    return [[target.position[0], target.position[1]]];
  }
  if (target.kind === 'corridor') {
    return target.path.map((point) => [point[0], point[1]]);
  }
  if (target.kind === 'polygon') {
    return target.polygon.flatMap((ring) => ring.map((point) => [point[0], point[1]] as [number, number]));
  }
  return [];
}
