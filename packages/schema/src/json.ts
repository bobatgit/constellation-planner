/**
 * Small JSON helpers.
 *
 * The schema package runs in the browser, in a worker and in Node, so it avoids
 * ambient globals such as TextEncoder and structuredClone that need a DOM or
 * Node type library to typecheck.
 */

/**
 * Count the bytes a string occupies as UTF-8.
 * @param text the string
 * @returns the byte count
 */
export function utf8ByteLength(text: string): number {
  let bytes = 0;
  for (const character of text) {
    const code = character.codePointAt(0) ?? 0;
    if (code < 0x80) {
      bytes += 1;
    } else if (code < 0x800) {
      bytes += 2;
    } else if (code < 0x10000) {
      bytes += 3;
    } else {
      bytes += 4;
    }
  }
  return bytes;
}

/**
 * Deep copy a JSON value.
 * @param value any JSON value
 * @returns an independent copy
 */
export function cloneJson<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}
