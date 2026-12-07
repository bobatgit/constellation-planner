import { describe, expect, it } from 'vitest';
import { createClockStore, REFERENCE_EPOCH } from './clockStore';

/**
 * P6-3's store half: one offset, one span, and a mode that changes both. Both views read the
 * same value, which is what the gate's "one clock" requirement means in practice.
 */

describe('the clock store', () => {
  it('starts at the reference epoch with a day span', () => {
    const store = createClockStore();
    expect(store.getState().epochUnixSeconds).toBe(REFERENCE_EPOCH);
    expect(store.getState().offsetS).toBe(0);
    expect(store.getState().spanS).toBe(24 * 3_600);
    expect(store.getState().instantUnixSeconds()).toBe(REFERENCE_EPOCH);
  });

  it('moves the instant when the scrubber moves', () => {
    const store = createClockStore();
    store.getState().setOffsetS(3_600);
    expect(store.getState().instantUnixSeconds()).toBe(REFERENCE_EPOCH + 3_600);
  });

  it('clamps an offset past the end of the span', () => {
    const store = createClockStore();
    store.getState().setOffsetS(10 * 24 * 3_600);
    expect(store.getState().offsetS).toBe(24 * 3_600);
  });

  it('widens to three days in windows mode and keeps the offset inside', () => {
    const store = createClockStore();
    // The mode first: an offset of forty hours cannot be set while the span is a day.
    store.getState().setMode('windows');
    store.getState().setOffsetS(40 * 3_600);
    expect(store.getState().spanS).toBe(72 * 3_600);
    expect(store.getState().offsetS).toBe(40 * 3_600);
  });

  it('narrows back to a day and clamps the offset', () => {
    const store = createClockStore();
    store.getState().setMode('windows');
    store.getState().setOffsetS(60 * 3_600);
    store.getState().setMode('continuous');
    expect(store.getState().spanS).toBe(24 * 3_600);
    expect(store.getState().offsetS).toBe(24 * 3_600);
  });
});
