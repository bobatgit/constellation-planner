import { describe, expect, it } from 'vitest';
import { clampOffsetS, createClock, instantUnixSeconds, scrubberSpanS } from './clock';

/**
 * P6-3's arithmetic: one clock, one offset, and a span that follows the coverage mode. The
 * views' agreement is a property of having a single source, which these tests pin down.
 */

describe('scrubber span', () => {
  it('is a day for continuous coverage and three days for windows', () => {
    expect(scrubberSpanS('continuous')).toBe(24 * 3_600);
    expect(scrubberSpanS('windows')).toBe(72 * 3_600);
  });
});

describe('offset clamping', () => {
  it('keeps an offset inside the span', () => {
    expect(clampOffsetS(-10, 100)).toBe(0);
    expect(clampOffsetS(150, 100)).toBe(100);
    expect(clampOffsetS(50, 100)).toBe(50);
  });

  it('treats a non-finite offset as zero', () => {
    expect(clampOffsetS(Number.NaN, 100)).toBe(0);
    expect(clampOffsetS(Number.POSITIVE_INFINITY, 100)).toBe(100);
  });

  it('refuses a span that cannot hold an offset', () => {
    expect(() => clampOffsetS(0, 0)).toThrow(/positive/);
  });
});

describe('the clock', () => {
  it('starts at the epoch and moves with its offset', () => {
    const clock = createClock(1_797_000_000, 86_400);
    expect(clock.state().offsetS).toBe(0);
    expect(clock.instantUnixSeconds()).toBe(1_797_000_000);
    clock.setOffsetS(3_600);
    expect(clock.instantUnixSeconds()).toBe(1_797_000_000 + 3_600);
  });

  it('clamps a move past the span', () => {
    const clock = createClock(0, 100);
    clock.setOffsetS(500);
    expect(clock.state().offsetS).toBe(100);
  });

  it('keeps the offset inside a shortened span', () => {
    const clock = createClock(0, 100);
    clock.setOffsetS(90);
    clock.setSpanS(50);
    expect(clock.state().offsetS).toBe(50);
    expect(clock.state().spanS).toBe(50);
  });

  it('returns copies, so a reader cannot move the clock by accident', () => {
    const clock = createClock(0, 100);
    const snapshot = clock.state();
    snapshot.offsetS = 42;
    expect(clock.state().offsetS).toBe(0);
  });

  it('computes the instant from the epoch and the offset', () => {
    expect(instantUnixSeconds(1_000, 60)).toBe(1_060);
  });
});
