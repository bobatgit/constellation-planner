/**
 * Reading and writing dotted paths in the project document.
 *
 * The forms address fields by their PRD id, for example `comms.downlinkMHz`,
 * so the catalogue and the document stay in step.
 */

/**
 * Read a value at a dotted path.
 * @param source object to read
 * @param path dotted path
 * @returns the value, or undefined when any segment is missing
 */
export function getPath(source: unknown, path: string): unknown {
  let current: unknown = source;
  for (const segment of path.split('.')) {
    if (current === null || typeof current !== 'object') {
      return undefined;
    }
    current = (current as Record<string, unknown>)[segment];
  }
  return current;
}

/**
 * Write a value at a dotted path, creating intermediate objects.
 *
 * Writing `undefined` removes the key, which keeps optional schema branches
 * absent rather than present and empty.
 * @param target object to mutate, usually an Immer draft
 * @param path dotted path
 * @param value value to write
 * @returns nothing
 */
export function setPath(target: unknown, path: string, value: unknown): void {
  const segments = path.split('.');
  const last = segments.pop();
  if (last === undefined) {
    return;
  }
  let current = target as Record<string, unknown>;
  for (const segment of segments) {
    const next = current[segment];
    if (next === null || typeof next !== 'object') {
      current[segment] = {};
    }
    current = current[segment] as Record<string, unknown>;
  }
  if (value === undefined) {
    delete current[last];
  } else {
    current[last] = value;
  }
}

/**
 * Delete a dotted path and any parent object it leaves empty.
 * @param target object to mutate
 * @param path dotted path
 * @returns nothing
 */
export function deletePath(target: unknown, path: string): void {
  setPath(target, path, undefined);
  const segments = path.split('.');
  while (segments.length > 1) {
    segments.pop();
    const parent = getPath(target, segments.join('.'));
    if (parent !== null && typeof parent === 'object' && Object.keys(parent).length === 0) {
      setPath(target, segments.join('.'), undefined);
    } else {
      break;
    }
  }
}
