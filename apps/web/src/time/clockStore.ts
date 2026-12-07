import { createStore, type StoreApi } from 'zustand/vanilla';
import { clampOffsetS, instantUnixSeconds, scrubberSpanS, type ScrubberMode } from './clock';

/**
 * The one clock, D47.
 *
 * Both views read this store and ask the engine for positions at the instant it names, so a
 * drift between the map and the globe cannot come from two clocks. The store is module-level
 * because the clock is page-wide: a scrubber is not a property of a panel.
 */

/** The engine's reference epoch, D32. */
export const REFERENCE_EPOCH = 1_797_000_000;

/** The clock's state and the actions that move it. */
export interface ClockStoreState {
  /** Project epoch, Unix seconds. */
  epochUnixSeconds: number;
  /** Span the scrubber covers, seconds. */
  spanS: number;
  /** Offset from the epoch, seconds. */
  offsetS: number;
  /** Coverage mode the span follows. */
  mode: ScrubberMode;
  /** Move the scrubber, clamped into the span. */
  setOffsetS: (offsetS: number) => void;
  /** Change the coverage mode, which changes the span. */
  setMode: (mode: ScrubberMode) => void;
  /** The instant the offset refers to, Unix seconds. */
  instantUnixSeconds: () => number;
}

/**
 * Create a clock store.
 * @param epochUnixSeconds the project epoch
 * @param mode the initial coverage mode
 * @returns the store
 */
export function createClockStore(
  epochUnixSeconds = REFERENCE_EPOCH,
  mode: ScrubberMode = 'continuous',
): StoreApi<ClockStoreState> {
  return createStore<ClockStoreState>((set, get) => ({
    epochUnixSeconds,
    spanS: scrubberSpanS(mode),
    offsetS: 0,
    mode,
    setOffsetS: (offsetS) => set({ offsetS: clampOffsetS(offsetS, get().spanS) }),
    setMode: (next) => {
      const spanS = scrubberSpanS(next);
      set({ mode: next, spanS, offsetS: clampOffsetS(get().offsetS, spanS) });
    },
    instantUnixSeconds: () => instantUnixSeconds(get().epochUnixSeconds, get().offsetS),
  }));
}

/** The page-wide clock. */
export const clockStore = createClockStore();
