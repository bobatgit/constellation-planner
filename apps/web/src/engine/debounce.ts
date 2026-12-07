/**
 * Debounce for solve requests, PRD section 5.1.
 *
 * An edit starts a solve 150 ms after the last keystroke. A solve costs about a
 * millisecond, so this is not about load: it stops a burst of typing from
 * producing a burst of superseded results and badges.
 */

/** A debounced function with its own cancel. */
export interface Debounced<Args extends unknown[]> {
  /** Schedule a call after the delay, replacing any pending one. */
  run: (...args: Args) => void;
  /** Drop any pending call. */
  cancel: () => void;
}

/**
 * Wrap a function so it runs once, after calls stop.
 * @param fn the function to debounce
 * @param delayMs quiet period in milliseconds
 * @returns the debounced function
 */
export function debounce<Args extends unknown[]>(fn: (...args: Args) => void, delayMs: number): Debounced<Args> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  return {
    run: (...args: Args) => {
      if (timer !== undefined) {
        clearTimeout(timer);
      }
      timer = setTimeout(() => {
        timer = undefined;
        fn(...args);
      }, delayMs);
    },
    cancel: () => {
      if (timer !== undefined) {
        clearTimeout(timer);
        timer = undefined;
      }
    },
  };
}
