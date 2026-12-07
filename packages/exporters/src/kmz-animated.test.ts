import { describe, expect, it } from 'vitest';
import { fitAnimatedKml, utf8Bytes, writeAnimatedKml, type AnimatedInput } from './kmz-animated';

/**
 * P8-4 and D56: the size is computed from the text before the file is offered, and what was given up to
 * fit is reported. A file discovered to be too large after writing is a file that fails in the user's
 * hands.
 */

const small: AnimatedInput = {
  name: 'Small',
  tracks: [
    {
      name: 'S101',
      samples: [
        { timeIso: '2026-12-07T00:00:00Z', lonDeg: 8, latDeg: 47 },
        { timeIso: '2026-12-07T00:01:00Z', lonDeg: 9, latDeg: 48 },
        { timeIso: '2026-12-07T00:02:00Z', lonDeg: 10, latDeg: 49 },
      ],
    },
  ],
};

/** A document far larger than any sane budget. */
const large: AnimatedInput = {
  name: 'Large',
  tracks: Array.from({ length: 4 }, (_, track) => ({
    name: `S${track}`,
    samples: Array.from({ length: 2_000 }, (_, index) => ({
      timeIso: `2026-12-07T${String(Math.floor(index / 60) % 24).padStart(2, '0')}:${String(index % 60).padStart(2, '0')}:00Z`,
      lonDeg: (index % 360) - 180,
      latDeg: (index % 170) - 85,
    })),
  })),
};

describe('byte size', () => {
  it('counts a multi-byte character as more than one byte', () => {
    expect(utf8Bytes('é')).toBe(2);
    expect(utf8Bytes('abc')).toBe(3);
  });
});

describe('the animated document', () => {
  const kml = writeAnimatedKml(small, 1);

  it('uses a gx track with times and coordinates', () => {
    expect(kml).toContain('<gx:Track>');
    expect(kml).toContain('<when>2026-12-07T00:00:00Z</when>');
    expect(kml).toContain('<gx:coord>8.000000 47.000000 0</gx:coord>');
  });

  it('declares the gx namespace, which a track needs', () => {
    expect(kml).toContain('xmlns:gx="http://www.google.com/kml/ext/2.2"');
  });

  it('keeps every sample at stride one and fewer at a larger stride', () => {
    const all = (writeAnimatedKml(small, 1).match(/<when>/g) ?? []).length;
    const thinned = (writeAnimatedKml(small, 2).match(/<when>/g) ?? []).length;
    expect(all).toBe(3);
    expect(thinned).toBe(2);
  });
});

describe('fitting a budget', () => {
  it('leaves a small document untouched', () => {
    const result = fitAnimatedKml(small, 1_000_000);
    expect(result.coarsened).toBe(false);
    expect(result.stride).toBe(1);
    expect(result.bytes).toBeLessThanOrEqual(1_000_000);
  });

  it('thins a large document until it fits and says so', () => {
    const budget = 60_000;
    const result = fitAnimatedKml(large, budget);
    expect(result.bytes).toBeLessThanOrEqual(budget);
    expect(result.coarsened).toBe(true);
    expect(result.stride).toBeGreaterThan(1);
  });

  it('computes the size before it returns, so the caller never gets an oversized file', () => {
    const result = fitAnimatedKml(large, 60_000);
    expect(utf8Bytes(result.kml)).toBe(result.bytes);
  });

  it('refuses a budget it cannot honour', () => {
    expect(() => fitAnimatedKml(small, 0)).toThrow(/positive/);
  });
});
