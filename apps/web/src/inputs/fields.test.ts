import { describe, expect, it } from 'vitest';
import { FIELDS, checkField, defaultFor } from './fields';

/**
 * Gate P1-4, unit half: every catalogued field carries a unit, a level and a
 * message, and rejects values outside its range.
 */

describe('field catalogue', () => {
  it('gives every field a unit, a level and a message', () => {
    for (const field of FIELDS) {
      expect(field.unit.length, field.id).toBeGreaterThan(0);
      expect(field.level, field.id).toMatch(/^R[0-3]$/);
      expect(field.message.length, field.id).toBeGreaterThan(10);
      expect(field.label.length, field.id).toBeGreaterThan(0);
    }
  });

  it('has no duplicate ids', () => {
    expect(new Set(FIELDS.map((field) => field.id)).size).toBe(FIELDS.length);
  });

  it('rejects values below the minimum', () => {
    for (const field of FIELDS) {
      if (field.min === undefined) {
        continue;
      }
      const below = field.min - 1;
      const result = checkField(field.id, below);
      expect(result.ok, `${field.id} should reject ${below}`).toBe(false);
      expect(result.message).toBe(field.message);
    }
  });

  it('rejects values above the maximum', () => {
    for (const field of FIELDS) {
      if (field.max === undefined) {
        continue;
      }
      const above = field.max + 1;
      const result = checkField(field.id, above);
      expect(result.ok, `${field.id} should reject ${above}`).toBe(false);
      expect(result.message).toBe(field.message);
    }
  });

  it('accepts the boundaries themselves', () => {
    for (const field of FIELDS) {
      if (field.min !== undefined) {
        expect(checkField(field.id, field.min).ok, field.id).toBe(true);
      }
      if (field.max !== undefined) {
        expect(checkField(field.id, field.max).ok, field.id).toBe(true);
      }
    }
  });

  it('accepts an empty value, which means not yet entered', () => {
    for (const field of FIELDS) {
      expect(checkField(field.id, undefined).ok, field.id).toBe(true);
      expect(checkField(field.id, '').ok, field.id).toBe(true);
    }
  });

  it('rejects a non-number', () => {
    for (const field of FIELDS) {
      if (field.min === undefined && field.max === undefined) {
        continue;
      }
      expect(checkField(field.id, Number.NaN).ok, field.id).toBe(false);
    }
  });

  it('exposes the PRD defaults', () => {
    expect(defaultFor('coverage.nInView')).toBe(1);
    expect(defaultFor('targets.widthKm')).toBe(100);
    expect(defaultFor('comms.availabilityPct')).toBe(99.5);
    expect(defaultFor('comms.downlinkMHz')).toBeUndefined();
  });

  it('fails loudly for an unknown field', () => {
    expect(() => checkField('nope.nothing', 1)).toThrow('Unknown field nope.nothing');
  });
});
