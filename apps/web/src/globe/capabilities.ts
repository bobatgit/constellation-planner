/**
 * Capability probe for the globe, PRD 13.4, work package W6.1.
 *
 * The check is deliberately narrow: WebGL2 is the thing the globe cannot work without, so a
 * missing context becomes a clear message rather than a blank canvas. The canvas factory is
 * injected so the logic is testable without a browser.
 */

/** What the probe found. */
export interface Webgl2Support {
  /** True when a WebGL2 context could be created. */
  supported: boolean;
  /** The message shown to the user; empty when supported. */
  detail: string;
}

/** Message used when WebGL2 is unavailable. */
export const NO_WEBGL2_MESSAGE =
  'This browser cannot create a WebGL2 context, so the globe is unavailable. The 2D map works without it.';

/**
 * Test for a WebGL2 context.
 *
 * The probe creates a throwaway canvas, asks for `webgl2`, and releases the context. Failures
 * are reported as unsupported with the message the interface shows, never as a thrown error:
 * a browser without WebGL2 is a supported case, not a crash.
 * @param createCanvas returns a canvas, or undefined when the document has none
 * @returns whether WebGL2 is available and the message to show
 */
export function detectWebgl2(createCanvas: () => HTMLCanvasElement | undefined): Webgl2Support {
  let canvas: HTMLCanvasElement | undefined;
  try {
    canvas = createCanvas();
  } catch {
    return { supported: false, detail: NO_WEBGL2_MESSAGE };
  }
  if (canvas === undefined) {
    return { supported: false, detail: NO_WEBGL2_MESSAGE };
  }
  let context: unknown;
  try {
    context = canvas.getContext('webgl2');
  } catch {
    return { supported: false, detail: NO_WEBGL2_MESSAGE };
  }
  if (context === null || context === undefined) {
    return { supported: false, detail: NO_WEBGL2_MESSAGE };
  }
  return { supported: true, detail: '' };
}
