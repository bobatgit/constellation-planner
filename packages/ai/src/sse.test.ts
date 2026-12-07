import { describe, expect, it } from 'vitest';
import { isDoneFrame, parseFrameJson, splitSse } from './sse';

/**
 * W7.1's frame splitter: a frame is only complete at a blank line, so a half-written JSON
 * object is never parsed. The tests stream in pieces, which is how the adapters see it.
 */

describe('splitting frames', () => {
  it('splits two complete frames and keeps the remainder', () => {
    const { frames, rest } = splitSse('data: {"a":1}\n\ndata: {"b":2}\n\ndata: {"c"');
    expect(frames).toHaveLength(2);
    expect(frames[0]?.data).toBe('{"a":1}');
    expect(frames[1]?.data).toBe('{"b":2}');
    expect(rest).toBe('data: {"c"');
  });

  it('joins multiple data lines and keeps an event name', () => {
    const { frames } = splitSse('event: delta\ndata: line one\ndata: line two\n\n');
    expect(frames[0]).toEqual({ event: 'delta', data: 'line one\nline two' });
  });

  it('ignores a block with nothing in it', () => {
    expect(splitSse('\n\n').frames).toEqual([]);
  });

  it('finds nothing in a partial frame', () => {
    expect(splitSse('data: {"a":').frames).toEqual([]);
  });
});

describe('frame contents', () => {
  it('recognises the done sentinel', () => {
    expect(isDoneFrame({ data: '[DONE]' })).toBe(true);
    expect(isDoneFrame({ data: '{"a":1}' })).toBe(false);
  });

  it('parses JSON and reports rather than throws on rubbish', () => {
    expect(parseFrameJson({ data: '{"a":1}' })).toEqual({ a: 1 });
    expect(parseFrameJson({ data: 'not json' })).toBeUndefined();
  });
});

describe('CRLF frames', () => {
  it('splits frames separated by CRLF', () => {
    const { frames } = splitSse('data: {"a":1}\r\n\r\ndata: {"b":2}\r\n\r\n');
    expect(frames.map((frame) => frame.data)).toEqual(['{"a":1}', '{"b":2}']);
  });
});
