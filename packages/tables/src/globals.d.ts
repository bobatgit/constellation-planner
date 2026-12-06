/**
 * Minimum declarations for the two text codecs the table format needs.
 *
 * Both exist in browsers, workers and Node, but the package builds without a
 * DOM or Node type library so that its typing stays environment-neutral.
 */
declare class TextEncoder {
  encode(input?: string): Uint8Array;
}

declare class TextDecoder {
  constructor(encoding?: string);
  decode(input?: Uint8Array): string;
}
