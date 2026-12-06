/** A JSON object with unknown keys. */
export type UnknownRecord = Record<string, unknown>;

/**
 * Test for a plain JSON object.
 * @param value any value
 * @returns true when the value is a non-array object
 */
export function isRecord(value: unknown): value is UnknownRecord {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/**
 * Rename a key without touching any other key.
 * @param record source object
 * @param from old key
 * @param to new key
 * @returns a new object, or the input when the rename does not apply
 */
export function renameKey(record: UnknownRecord, from: string, to: string): UnknownRecord {
  if (!(from in record) || to in record) {
    return record;
  }
  const { [from]: value, ...rest } = record;
  return { ...rest, [to]: value };
}

/**
 * Copy keys that the schema dropped back onto the parsed value.
 *
 * PRD section 11 requires unknown fields to survive a round trip, which Zod
 * does not do on its own. Nested objects are merged recursively; arrays and
 * primitives are taken as given.
 *
 * @param parsed value produced by the schema
 * @param source original document
 * @returns the parsed value with unknown keys restored
 */
export function preserveUnknown<T>(parsed: T, source: unknown): T {
  if (!isRecord(parsed) || !isRecord(source)) {
    return parsed;
  }
  const result: UnknownRecord = { ...parsed };
  for (const [key, value] of Object.entries(source)) {
    const existing = result[key];
    if (!(key in result)) {
      result[key] = value;
      continue;
    }
    if (isRecord(existing) && isRecord(value)) {
      result[key] = preserveUnknown(existing, value);
    }
  }
  return result as T;
}
