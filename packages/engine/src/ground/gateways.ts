/**
 * Gateway placement, PRD section 3.7, work package W5.5, decision D41.
 *
 * Choosing the fewest gateways that reach every demand point is a set-cover problem. The
 * PRD accepts a greedy answer within 1.3 times the integer-program optimum, and the tests
 * check that ratio against a brute-force optimum on small fixtures rather than trusting the
 * claim.
 *
 * Greedy alone is not enough at this size: recomputing every candidate's marginal cover
 * after each pick is what makes it slow, so the marginal gains are recomputed lazily, only
 * when a candidate reaches the front of the queue.
 */

/** A candidate gateway and the demand points it can reach. */
export interface GatewayCandidate {
  /** Stable id, for the plan and the record. */
  id: string;
  /** Demand-point indices this candidate covers. */
  covers: readonly number[];
}

/** The plan greedy produced. */
export interface GatewayPlan {
  /** Chosen candidate ids, in selection order. */
  chosen: string[];
  /** Demand points no candidate reaches. */
  uncovered: number[];
  /** Demand points covered by the chosen set. */
  covered: number[];
}

/**
 * Cover every reachable demand point with as few candidates as greedy finds.
 *
 * Lazy re-evaluation: each candidate is queued with a marginal gain, and a stale gain is
 * recomputed only when that candidate comes off the queue. The result is identical to
 * recomputing everything each round, at a fraction of the work.
 * @param candidates the gateway options
 * @param demandCount how many demand points exist
 * @returns the chosen gateways and what is left uncovered
 */
export function coverGateways(candidates: readonly GatewayCandidate[], demandCount: number): GatewayPlan {
  if (demandCount < 0) {
    throw new Error('Demand count must not be negative');
  }
  const covered = new Set<number>();
  const reachable = new Set(
    candidates.flatMap((candidate) => candidate.covers.filter((point) => point >= 0 && point < demandCount)),
  );

  /** Marginal gain of a candidate against the current cover. */
  const gainOf = (candidate: GatewayCandidate): number =>
    candidate.covers.filter((point) => point >= 0 && point < demandCount && !covered.has(point)).length;

  // Lazy re-evaluation, properly: the queue is a max-heap of last known gains, and an entry
  // is only trusted once its gain has been recomputed after the latest pick. An earlier
  // version refreshed the first entry and stopped, which chose a weak candidate and left a
  // point unreached; the twenty-fixture test is what found it.
  const heap: Array<{ candidate: GatewayCandidate; gain: number }> = candidates.map((candidate) => ({
    candidate,
    gain: gainOf(candidate),
  }));
  const siftDown = (start: number): void => {
    let index = start;
    for (;;) {
      const left = index * 2 + 1;
      const right = left + 1;
      let largest = index;
      if (left < heap.length && heap[left]!.gain > heap[largest]!.gain) {
        largest = left;
      }
      if (right < heap.length && heap[right]!.gain > heap[largest]!.gain) {
        largest = right;
      }
      if (largest === index) {
        return;
      }
      [heap[index], heap[largest]] = [heap[largest]!, heap[index]!];
      index = largest;
    }
  };
  const pop = (): (typeof heap)[number] | undefined => {
    if (heap.length === 0) {
      return undefined;
    }
    const top = heap[0]!;
    const last = heap.pop()!;
    if (heap.length > 0) {
      heap[0] = last;
      siftDown(0);
    }
    return top;
  };
  const push = (entry: (typeof heap)[number]): void => {
    heap.push(entry);
    let index = heap.length - 1;
    while (index > 0) {
      const parent = Math.floor((index - 1) / 2);
      if (heap[parent]!.gain >= heap[index]!.gain) {
        break;
      }
      [heap[parent], heap[index]] = [heap[index]!, heap[parent]!];
      index = parent;
    }
  };
  for (let index = Math.floor(heap.length / 2) - 1; index >= 0; index -= 1) {
    siftDown(index);
  }

  const chosen: string[] = [];
  while (covered.size < reachable.size) {
    const entry = pop();
    if (entry === undefined) {
      break;
    }
    const fresh = gainOf(entry.candidate);
    if (fresh === 0) {
      // Nothing left it can add, and everything else has a gain no larger than its stale one.
      continue;
    }
    if (fresh < entry.gain) {
      // Its gain fell since it was queued, so reinsert it with the fresh value.
      push({ candidate: entry.candidate, gain: fresh });
      continue;
    }
    chosen.push(entry.candidate.id);
    for (const point of entry.candidate.covers) {
      if (point >= 0 && point < demandCount) {
        covered.add(point);
      }
    }
  }

  const coveredPoints = [...covered].sort((a, b) => a - b);
  const uncovered = Array.from({ length: demandCount }, (_, index) => index).filter((point) => !covered.has(point));
  return { chosen, uncovered, covered: coveredPoints };
}

/**
 * Smallest number of candidates that covers a demand set, by brute force.
 *
 * Only for tests and small fixtures: it is exponential by nature and exists so the greedy
 * ratio can be checked against something independent.
 * @param candidates the options
 * @param demandCount how many demand points exist
 * @returns the optimum count, or undefined when some point cannot be reached
 */
export function optimalGatewayCount(
  candidates: readonly GatewayCandidate[],
  demandCount: number,
): number | undefined {
  const full = (1 << Math.min(demandCount, 30)) - 1;
  const masks = candidates.map((candidate) =>
    candidate.covers.reduce((mask, point) => (point >= 0 && point < demandCount ? mask | (1 << point) : mask), 0),
  );
  const reachable = masks.reduce((mask, value) => mask | value, 0);
  if (reachable !== full) {
    return undefined;
  }
  let best = candidates.length + 1;
  const search = (index: number, mask: number, used: number): void => {
    if (mask === full) {
      best = Math.min(best, used);
      return;
    }
    if (used >= best || index >= masks.length) {
      return;
    }
    search(index + 1, mask | masks[index]!, used + 1);
    search(index + 1, mask, used);
  };
  search(0, 0, 0);
  return best;
}
