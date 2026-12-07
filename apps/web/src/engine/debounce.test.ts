import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { debounce } from './debounce';

/**
 * The solve debounce from PRD 5.1: one call after the quiet period, and a cancel
 * that leaves nothing behind.
 */

describe('debounce', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('runs once after a burst of edits', () => {
    const calls: string[] = [];
    const debounced = debounce((value: string) => calls.push(value), 150);
    debounced.run('a');
    debounced.run('ab');
    debounced.run('abc');
    expect(calls).toEqual([]);
    vi.advanceTimersByTime(150);
    expect(calls).toEqual(['abc']);
  });

  it('does not run before the quiet period ends', () => {
    const calls: string[] = [];
    const debounced = debounce(() => calls.push('ran'), 150);
    debounced.run();
    vi.advanceTimersByTime(149);
    expect(calls).toEqual([]);
    vi.advanceTimersByTime(1);
    expect(calls).toEqual(['ran']);
  });

  it('drops a pending call when cancelled', () => {
    const calls: string[] = [];
    const debounced = debounce(() => calls.push('ran'), 150);
    debounced.run();
    debounced.cancel();
    vi.advanceTimersByTime(500);
    expect(calls).toEqual([]);
  });

  it('runs again after a cancel followed by a new edit', () => {
    const calls: string[] = [];
    const debounced = debounce((value: string) => calls.push(value), 150);
    debounced.run('first');
    debounced.cancel();
    debounced.run('second');
    vi.advanceTimersByTime(150);
    expect(calls).toEqual(['second']);
  });
});
