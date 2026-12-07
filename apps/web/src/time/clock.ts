/**
 * The single clock, PRD sections 4.5 and 9.1, work package W6.2, decision D47.
 *
 * The map and the globe must not keep separate clocks: a scrubber position is one number in
 * one place, and both views ask the engine for the position at that instant. This module is
 * the arithmetic behind that store, kept pure so the bounds and the span rule are testable.
 */

/** Coverages whose scrubber span differs, PRD 4.5. */
export type ScrubberMode = 'continuous' | 'windows';

/** Seconds in one hour. */
const HOUR_S = 3_600;

/**
 * Default scrubber span for a coverage mode.
 *
 * A continuous design is judged over a day; a windows design needs the longer span because a
 * revisit requirement can be met late in the second day, PRD 4.5.
 * @param mode the coverage mode
 * @returns the span in seconds
 */
export function scrubberSpanS(mode: ScrubberMode): number {
  return mode === 'windows' ? 72 * HOUR_S : 24 * HOUR_S;
}

/**
 * Clamp a scrubber offset into its span.
 * @param offsetS the requested offset
 * @param spanS the span
 * @returns the offset inside `[0, spanS]`
 */
export function clampOffsetS(offsetS: number, spanS: number): number {
  if (spanS <= 0) {
    throw new Error('Span must be positive');
  }
  // NaN has no position on the scrubber, so it goes to the start; an infinite request goes
  // to the end it asks for.
  if (Number.isNaN(offsetS)) {
    return 0;
  }
  return Math.min(spanS, Math.max(0, offsetS));
}

/**
 * The instant a scrubber offset refers to.
 * @param epochUnixSeconds the project epoch
 * @param offsetS offset inside the span
 * @returns Unix seconds
 */
export function instantUnixSeconds(epochUnixSeconds: number, offsetS: number): number {
  return epochUnixSeconds + offsetS;
}

/** The clock's state, as the store holds it. */
export interface ClockState {
  /** Project epoch, Unix seconds. */
  epochUnixSeconds: number;
  /** Span the scrubber covers, seconds. */
  spanS: number;
  /** Offset from the epoch, seconds. */
  offsetS: number;
}

/** A clock with one offset that both views read. */
export interface Clock {
  /** Current state. */
  state: () => ClockState;
  /** Move the scrubber; the offset is clamped to the span. */
  setOffsetS: (offsetS: number) => void;
  /** Replace the span, keeping the offset inside it. */
  setSpanS: (spanS: number) => void;
  /** The instant the offset refers to. */
  instantUnixSeconds: () => number;
}

/**
 * Create a clock.
 * @param epochUnixSeconds the project epoch
 * @param spanS the scrubber span
 * @returns the clock
 */
export function createClock(epochUnixSeconds: number, spanS: number): Clock {
  let state: ClockState = { epochUnixSeconds, spanS, offsetS: 0 };
  return {
    state: () => ({ ...state }),
    setOffsetS: (offsetS) => {
      state = { ...state, offsetS: clampOffsetS(offsetS, state.spanS) };
    },
    setSpanS: (next) => {
      state = { ...state, spanS: next, offsetS: clampOffsetS(state.offsetS, next) };
    },
    instantUnixSeconds: () => instantUnixSeconds(state.epochUnixSeconds, state.offsetS),
  };
}
