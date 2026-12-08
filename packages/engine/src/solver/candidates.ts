import type { ProjectInputs, Target } from '@cp/schema';
import { buildWalker, runCoverage } from '../orbit/coverage-run';
import { sizeForGap } from './gap-sizing';
import { searchContinuous } from '../orbit/continuous';
import { enumerateGeometries, spreadGeometries } from '../orbit/enumerate';
import { centralHalfAngleDeg, slantRangeKm } from '../orbit/coverage';
import { buildGrid, type GridPoint } from '../orbit/grid';
import { streetsSizing } from '../orbit/sizing';

/**
 * Candidates and the trade-off set, PRD section 5.5.
 *
 * A candidate is a constellation the Tier 1 methods can size for the given
 * targets. The trade-off set is the Pareto frontier over the metrics available in
 * this phase — satellites and coverage margin — and the recommendation is the
 * top weighted score among them. Mass and latency join the metrics when Phases 4
 * and 5 provide them; until then their weights are reported as unused rather
 * than silently treated as zero.
 */

/** The metrics a candidate is judged on. */
export interface CandidateMetrics {
  /** Satellites needed, lower is better. */
  satellites: number;
  /** Half-angle minus the half-angle the sizing needs, higher is better. */
  marginDeg: number;
  /** One-way propagation plus processing, lower is better. PRD 4.3 geometric path. */
  latencyMs: number;
}

/** One candidate design. */
export interface Candidate {
  id: string;
  orbitClass: 'LEO' | 'MEO' | 'GEO';
  altitudeKm: number;
  inclinationDeg: number;
  planes: number;
  perPlane: number;
  metrics: CandidateMetrics;
}

/** The trade-off set and the recommendation. */
export interface TradeoffSet {
  candidates: Candidate[];
  /** The frontier the scores were normalised against. */
  frontier: Candidate[];
  recommendedId: string;
  /** Weights that had no metric to act on in this phase. */
  unusedWeights: string[];
}

/** Weight settings from the project. */
export interface CandidateWeights {
  satellites: number;
  mass: number;
  margin: number;
  latency: number;
}

/**
 * Highest absolute latitude any target reaches.
 * @param targets the targets
 * @returns degrees
 */
export function targetLatitudeExtent(targets: readonly Target[]): number {
  let extent = 0;
  for (const target of targets) {
    if (target.kind === 'point' || target.kind === 'circle') {
      extent = Math.max(extent, Math.abs(target.position[1]));
    } else if (target.kind === 'polygon') {
      for (const ring of target.polygon) {
        for (const point of ring) {
          extent = Math.max(extent, Math.abs(point[1]));
        }
      }
    } else if (target.kind === 'corridor') {
      for (const point of target.path) {
        extent = Math.max(extent, Math.abs(point[1]));
      }
    }
  }
  return extent;
}

/**
 * Required half-angle for the coverage the inputs ask for.
 * @param inputs the project inputs
 * @returns degrees
 */
function requiredHalfAngleDeg(inputs: ProjectInputs): number {
  const extent = targetLatitudeExtent(inputs.targets);
  // A polar constellation covers every latitude; the sizing half-angle is what
  // the streets method needs for the extent it must reach.
  const mask = inputs.minElevationDeg ?? 10;
  const altitude = 550;
  const lambda = centralHalfAngleDeg(altitude, mask);
  return Math.max(lambda, extent > 0 ? extent / 4 : lambda);
}

/**
 * Build the candidates the sizing methods can reach.
 * @param inputs project inputs
 * @returns candidates, one per orbit and split
 */
export function buildCandidates(inputs: ProjectInputs): Candidate[] {
  const candidates: Candidate[] = [];
  // With no targets there is nothing to size, so offering a design would be a
  // guess dressed as an answer.
  if (inputs.targets.length === 0) {
    return candidates;
  }
  const required = requiredHalfAngleDeg(inputs);

  // PRD section 2.2. A continuous request for more than one satellite in view is
  // measured rather than scaled: no closed-form law maps N to a size, and the
  // Walker atlas that would answer it is deferred with P2-8.
  const coverage = inputs.coverage;
  const continuousN = coverage !== undefined && coverage.mode === 'continuous' ? coverage.nInView : 1;
  // Region, polygon and corridor targets carry no anchor point, so building the
  // measurement from target positions skipped them and n-in-view requests over those
  // shapes returned the one-in-view design. The evaluation grid covers every shape.
  const targetPoints: GridPoint[] = buildGrid(
    inputs.targets,
    centralHalfAngleDeg(550, inputs.minElevationDeg ?? 10),
  ).points.slice(0, 120);

  // The options come from the inputs first: a specified class filters the table, a
  // typed altitude or inclination replaces the table value, and a locked layout is
  // offered exactly as locked.
  const specified = inputs.orbit;
  const locks = inputs.locks ?? {};
  const options = new Map<string, { orbitClass: 'LEO' | 'MEO' | 'GEO'; altitudeKm: number; inclinationDeg: number }>();
  // W3.4: the ladders and inclination sets come from the plan, not a hand-written
  // table. A measured in-view request costs a coverage run per trial, so it is put
  // on a short list until the worker exists (P2-10, P3-6).
  const typedAltitudeKm = locks.altitudeKm ?? specified.altitudeKm;
  const typedInclinationDeg = locks.inclinationDeg ?? specified.inclinationDeg;
  const geometries = enumerateGeometries({
    class: specified.class,
    extentDeg: targetLatitudeExtent(inputs.targets),
    ...(typedAltitudeKm === undefined ? {} : { altitudeKm: typedAltitudeKm }),
    ...(typedInclinationDeg === undefined ? {} : { inclinationDeg: typedInclinationDeg }),
  });
  // Measured: sizing one geometry costs 13.66 us, but the frontier and its scoring
  // grow with the list, and the 1,000-scenario gate test cannot afford 400 of them
  // inside its budget. The spread keeps every class; the full ladder waits for the
  // worker (P2-10, P3-6).
  const windows = coverage !== undefined && coverage.mode === 'windows';
  // A gap-sized geometry costs a coverage run per trial and per confirming pass, so the geometries are cut harder
  // than the in-view ladder's, which is a closed-form multiplication.
  const keptGeometries = spreadGeometries(geometries, windows ? 6 : continuousN >= 2 ? 8 : 40);
  for (const geometry of keptGeometries) {
    options.set(`${geometry.orbitClass}-${geometry.altitudeKm}-${geometry.inclinationDeg}`, geometry);
  }
  if (options.size === 0) {
    const altitudeKm = locks.altitudeKm ?? specified.altitudeKm ?? 550;
    options.set(`${altitudeKm}`, {
      orbitClass: altitudeKm <= 2000 ? 'LEO' : altitudeKm < 35_000 ? 'MEO' : 'GEO',
      altitudeKm,
      inclinationDeg: locks.inclinationDeg ?? specified.inclinationDeg ?? 53,
    });
  }

  for (const orbit of options.values()) {
    const mask = inputs.minElevationDeg ?? 10;
    const available = centralHalfAngleDeg(orbit.altitudeKm, mask);
    if (available <= 0) {
      continue;
    }
    // A polar constellation can reach any latitude; a low-inclination one cannot
    // reach past its inclination plus half-angle.
    const reachable = orbit.inclinationDeg + available;
    if (reachable < targetLatitudeExtent(inputs.targets) - 1e-6) {
      continue;
    }
    let sizing: ReturnType<typeof streetsSizing> | undefined;
    try {
      sizing = streetsSizing(Math.max(1, Math.min(available, required * 4)));
    } catch {
      // No split satisfies the streets condition at this geometry, so this orbit
      // is not a candidate rather than an error.
      continue;
    }
    const lockedPlanes = locks.planes;
    const lockedPerPlane = locks.perPlane;
    const sizedTotal = orbit.orbitClass === 'GEO' ? Math.max(1, Math.ceil(inputs.targets.length / 3)) : sizing.total;

    // Measure the size when more than one satellite must stay in view, unless the
    // user has locked the layout. The span and step are the D32 coarse settings;
    // Tier 2 judges the survivor at full settings.
    let measuredPlanes: number | undefined;
    let measuredPerPlane: number | undefined;

    // Windows mode: the requirement is a maximum gap between passes, and a gap is a measured property, so the fleet is
    // searched by measurement rather than scaled from the target's half-angle. Nothing else in this function used to
    // read it, which let the field change without the design changing.
    if (windows && (lockedPlanes === undefined || lockedPerPlane === undefined)) {
      const sized = sizeForGap({
        targets: inputs.targets,
        minElevationDeg: mask,
        maxGapMin: coverage.maxGapMin,
        minContactMin: coverage.minContactMin,
        altitudeKm: orbit.altitudeKm,
        inclinationDeg: orbit.inclinationDeg,
      });
      if (sized === undefined) {
        continue;
      }
      measuredPlanes = sized.planes;
      measuredPerPlane = sized.perPlane;
    }
    if (continuousN >= 2 && (lockedPlanes === undefined || lockedPerPlane === undefined) && targetPoints.length > 0) {
      const ladder = searchContinuous(
        continuousN,
        (trial) =>
          runCoverage({
            satellites: buildWalker({
              totalSatellites: trial.planes * trial.perPlane,
              planes: trial.planes,
              phasing: 1,
              altitudeKm: orbit.altitudeKm,
              inclinationDeg: orbit.inclinationDeg,
            }),
            points: targetPoints,
            epochUnixSeconds: 1_797_000_000,
            spanS: 5_400,
            stepS: 60,
            minElevationDeg: mask,
          }),
        { maxPlanes: 8, maxPerPlane: 16 },
      );
      if (ladder.candidate === undefined) {
        // No split reached the in-view request at this geometry.
        continue;
      }
      measuredPlanes = ladder.candidate.planes;
      measuredPerPlane = ladder.candidate.perPlane;
    }

    const planes = lockedPlanes ?? measuredPlanes ?? (orbit.orbitClass === 'GEO' ? sizedTotal : sizing.planes);
    const perPlane = lockedPerPlane ?? measuredPerPlane ?? (orbit.orbitClass === 'GEO' ? 1 : sizing.perPlane);
    const total =
      measuredPlanes !== undefined && measuredPerPlane !== undefined
        ? measuredPlanes * measuredPerPlane
        : lockedPlanes !== undefined && lockedPerPlane !== undefined
          ? lockedPlanes * lockedPerPlane
          : sizedTotal;
    candidates.push({
      id: `${orbit.orbitClass}-${orbit.altitudeKm}-${orbit.inclinationDeg}`,
      orbitClass: orbit.orbitClass,
      altitudeKm: orbit.altitudeKm,
      inclinationDeg: orbit.inclinationDeg,
      planes,
      perPlane,
      metrics: {
        satellites: total,
        marginDeg: Number((available - required).toFixed(2)),
        // Two slant ranges, which is the path a bent-pipe link takes.
        latencyMs: Number(((2 * slantRangeKm(orbit.altitudeKm, mask)) / 299_792.458 * 1000).toFixed(2)),
      },
    });
  }

  return candidates;
}

/**
 * Whether one candidate dominates another: no worse on every metric and better on
 * at least one.
 * @param a candidate
 * @param b candidate
 * @returns true when a dominates b
 */
export function dominates(a: Candidate, b: Candidate): boolean {
  const betterOrEqual =
    a.metrics.satellites <= b.metrics.satellites &&
    a.metrics.marginDeg >= b.metrics.marginDeg &&
    a.metrics.latencyMs <= b.metrics.latencyMs;
  const strictlyBetter =
    a.metrics.satellites < b.metrics.satellites ||
    a.metrics.marginDeg > b.metrics.marginDeg ||
    a.metrics.latencyMs < b.metrics.latencyMs;
  return betterOrEqual && strictlyBetter;
}

/**
 * The Pareto frontier, with no dominated member.
 * @param candidates all candidates
 * @returns the frontier
 */
export function paretoFrontier(candidates: readonly Candidate[]): Candidate[] {
  return candidates.filter(
    (candidate) => !candidates.some((other) => other.id !== candidate.id && dominates(other, candidate)),
  );
}

/**
 * Normalised weighted score, higher is better. Metrics are inverted where lower
 * is better so a single scale works for every weight.
 * @param candidate the candidate
 * @param frontier the whole frontier, used for normalisation
 * @param weights user weights
 * @returns the score between 0 and 1
 */
export function scoreCandidate(
  candidate: Candidate,
  frontier: readonly Candidate[],
  weights: CandidateWeights,
): number {
  return makeScorer(frontier, weights)(candidate);
}

/**
 * Precompute a frontier's normalisation once.
 *
 * Scoring rebuilt the spans on every call. Inside a sort comparator that made the
 * work quadratic in the frontier size, which the wider W3.4 enumeration cannot
 * afford; measured at 0.5 ms per candidate before this change.
 * @param frontier the frontier the metrics are normalised against
 * @param weights objective weights
 * @returns a function that scores one candidate
 */
export function makeScorer(
  frontier: readonly Candidate[],
  weights: CandidateWeights,
): (candidate: Candidate) => number {
  const satellites = frontier.map((item) => item.metrics.satellites);
  const margins = frontier.map((item) => item.metrics.marginDeg);
  const latencies = frontier.map((item) => item.metrics.latencyMs);
  const minSatellites = Math.min(...satellites);
  const minMargin = Math.min(...margins);
  const minLatency = Math.min(...latencies);
  const span = (min: number, max: number): number => (max - min === 0 ? 1 : max - min);
  const satellitesSpan = span(minSatellites, Math.max(...satellites));
  const marginSpan = span(minMargin, Math.max(...margins));
  const latencySpan = span(minLatency, Math.max(...latencies));
  const marginIsFlat = Math.max(...margins) === minMargin;
  const totalWeight = weights.satellites + weights.margin + weights.latency;
  if (totalWeight === 0) {
    return () => 0;
  }
  return (candidate) => {
    const satelliteScore = 1 - (candidate.metrics.satellites - minSatellites) / satellitesSpan;
    const marginScore = marginIsFlat ? 1 : (candidate.metrics.marginDeg - minMargin) / marginSpan;
    const latencyScore = 1 - (candidate.metrics.latencyMs - minLatency) / latencySpan;
    return (
      (weights.satellites * satelliteScore + weights.margin * marginScore + weights.latency * latencyScore) /
      totalWeight
    );
  };
}

/**
 * Build the trade-off set for a project.
 * @param inputs project inputs
 * @param weights user weights
 * @param limit most candidates to keep, 5 by default
 * @returns the frontier, the recommendation and weights with no metric yet
 */
export function selectTradeoffSet(
  inputs: ProjectInputs,
  weights: CandidateWeights = inputs.decision.weights,
  limit = 5,
): TradeoffSet {
  const frontier = paretoFrontier(buildCandidates(inputs));
  const score = makeScorer(frontier, weights);
  // A revisit mission is asked for in satellites, so the fewest that meets the gap is the answer. Weights still order
  // the alternatives behind it, and still decide a tie between two designs of the same size.
  const fewestFirst = inputs.coverage?.mode === 'windows';
  const ranked = [...frontier].sort((a, b) => {
    if (fewestFirst) {
      const bySatellites = a.metrics.satellites - b.metrics.satellites;
      if (bySatellites !== 0) {
        return bySatellites;
      }
    }
    return score(b) - score(a) || a.id.localeCompare(b.id);
  });
  const kept = ranked.slice(0, Math.max(1, Math.min(limit, ranked.length)));
  const unusedWeights: string[] = [];
  if (weights.mass > 0) {
    unusedWeights.push('mass');
  }

  return {
    candidates: kept,
    frontier,
    recommendedId: kept[0]?.id ?? '',
    unusedWeights,
  };
}
