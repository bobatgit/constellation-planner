/**
 * Store-and-forward simulation, PRD sections 3.2 and 3.5, work package W5.7, decision D43.
 *
 * Data arrives continuously and leaves only while a feeder contact is open, so the design
 * needs on-board storage sized for the longest gap and a latency that matches what a user
 * experiences. The engine steps time; the oracle for this is an event-driven simulation,
 * which is why the tests state hand-worked cases rather than only self-consistency.
 */

/** One feeder contact. */
export interface ContactWindow {
  /** Start, seconds from the epoch. */
  startS: number;
  /** End, seconds from the epoch, exclusive. */
  endS: number;
  /** Feeder capacity while the contact is open, bits per second. */
  capacityBps: number;
}

/** What the simulation is asked to do. */
export interface StoreForwardInput {
  /** Time step, seconds. */
  stepS: number;
  /** Horizon, seconds. */
  horizonS: number;
  /** Data arriving from the users, bits per second. */
  arrivalBps: number;
  /** Contacts available in the horizon. */
  contacts: readonly ContactWindow[];
  /** Storage capacity, bits; arrivals beyond it are dropped. */
  storageBits?: number;
}

/** What the simulation measured. */
export interface StoreForwardResult {
  /** Bits delivered in the horizon. */
  deliveredBits: number;
  /** Bits dropped because storage was full. */
  droppedBits: number;
  /** Highest storage occupancy, in bits. */
  peakStorageBits: number;
  /** Mean latency of delivered data, seconds. */
  latencyMeanS: number;
  /** Bit-weighted median latency, seconds. */
  latencyMedianS: number;
  /** Bit-weighted 95th percentile latency, seconds. */
  latencyP95S: number;
  /** Worst latency of delivered data, seconds. */
  latencyMaxS: number;
  /** True when some arrivals were dropped. */
  overflowed: boolean;
}

/**
 * Simulate one store-and-forward satellite.
 *
 * Each step adds arrivals, drains whatever capacity the open contacts provide, and records
 * the age of the data that leaves. Latency is weighted by bits, so a trickle that waited a
 * long time cannot hide behind a large delivery that did not.
 * @param input the scenario
 * @returns the measured result
 */
export function simulateStoreForward(input: StoreForwardInput): StoreForwardResult {
  if (input.stepS <= 0 || input.horizonS <= 0) {
    throw new Error('Step and horizon must both be positive');
  }
  if (input.arrivalBps < 0) {
    throw new Error('Arrival rate must not be negative');
  }
  const steps = Math.ceil(input.horizonS / input.stepS);
  const storageLimit = input.storageBits ?? Number.POSITIVE_INFINITY;

  // Each entry is a chunk with its arrival time and remaining bits.
  const queue: Array<{ arrivedAtS: number; bits: number }> = [];
  let deliveredBits = 0;
  let droppedBits = 0;
  let peakStorageBits = 0;
  let latencyWeightedSum = 0;
  let latencyMaxS = 0;
  // Every delivery is kept so the median and p95 are bit-weighted rather than step-weighted:
  // a large delivery that waited a long time must not be hidden by many tiny ones.
  const deliveries: Array<{ latencyS: number; bits: number }> = [];

  for (let step = 0; step < steps; step += 1) {
    const nowS = step * input.stepS;
    const arrived = input.arrivalBps * input.stepS;
    if (arrived > 0) {
      queue.push({ arrivedAtS: nowS, bits: arrived });
    }
    const stored = queue.reduce((sum, chunk) => sum + chunk.bits, 0);
    if (stored > storageLimit) {
      // Drop the oldest first: the newest data is the most useful, and dropping the oldest
      // keeps the latency figures honest about what actually left.
      let excess = stored - storageLimit;
      while (excess > 0 && queue.length > 0) {
        const oldest = queue[0]!;
        const take = Math.min(oldest.bits, excess);
        oldest.bits -= take;
        excess -= take;
        droppedBits += take;
        if (oldest.bits <= 0) {
          queue.shift();
        }
      }
    }

    const contactBits = input.contacts
      .filter((contact) => nowS >= contact.startS && nowS < contact.endS)
      .reduce((sum, contact) => sum + contact.capacityBps * input.stepS, 0);

    let remaining = contactBits;
    while (remaining > 0 && queue.length > 0) {
      const oldest = queue[0]!;
      const take = Math.min(oldest.bits, remaining);
      oldest.bits -= take;
      remaining -= take;
      deliveredBits += take;
      // Charged at the start of the step, so the figure is the wait a user sees rather
      // than that wait plus one sampling interval.
      const latency = nowS - oldest.arrivedAtS;
      latencyWeightedSum += latency * take;
      latencyMaxS = Math.max(latencyMaxS, latency);
      deliveries.push({ latencyS: latency, bits: take });
      if (oldest.bits <= 0) {
        queue.shift();
      }
    }

    peakStorageBits = Math.max(peakStorageBits, queue.reduce((sum, chunk) => sum + chunk.bits, 0));
  }

  const sorted = [...deliveries].sort((a, b) => a.latencyS - b.latencyS);
  const quantile = (fraction: number): number => {
    if (sorted.length === 0 || deliveredBits === 0) {
      return 0;
    }
    const target = deliveredBits * fraction;
    let cumulative = 0;
    for (const delivery of sorted) {
      cumulative += delivery.bits;
      if (cumulative >= target) {
        return delivery.latencyS;
      }
    }
    return sorted[sorted.length - 1]!.latencyS;
  };

  return {
    deliveredBits,
    droppedBits,
    peakStorageBits,
    latencyMeanS: deliveredBits === 0 ? 0 : latencyWeightedSum / deliveredBits,
    latencyMedianS: quantile(0.5),
    latencyP95S: quantile(0.95),
    latencyMaxS,
    overflowed: droppedBits > 0,
  };
}
