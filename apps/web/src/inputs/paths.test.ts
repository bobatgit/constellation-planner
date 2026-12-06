import { describe, expect, it } from 'vitest';
import { deletePath, getPath, setPath } from './paths';

describe('dotted paths', () => {
  it('reads a nested value', () => {
    expect(getPath({ comms: { downlinkMHz: 2000 } }, 'comms.downlinkMHz')).toBe(2000);
  });

  it('returns undefined for a missing branch', () => {
    expect(getPath({ comms: undefined }, 'comms.downlinkMHz')).toBeUndefined();
    expect(getPath({}, 'a.b.c')).toBeUndefined();
  });

  it('creates intermediate objects when writing', () => {
    const document: Record<string, unknown> = {};
    setPath(document, 'comms.downlinkMHz', 2000);
    expect(document).toEqual({ comms: { downlinkMHz: 2000 } });
  });

  it('removes a key when the value is undefined', () => {
    const document = { comms: { downlinkMHz: 2000 } };
    setPath(document, 'comms.downlinkMHz', undefined);
    expect(document).toEqual({ comms: {} });
  });

  it('replaces a non-object branch rather than failing', () => {
    const document = { comms: 5 };
    setPath(document, 'comms.downlinkMHz', 1);
    expect(document).toEqual({ comms: { downlinkMHz: 1 } });
  });

  it('deletes empty parents', () => {
    const document = { comms: { channelMHz: 40 }, orbit: { class: 'auto' } };
    deletePath(document, 'comms.channelMHz');
    expect(document).toEqual({ orbit: { class: 'auto' } });
  });

  it('keeps parents that still hold a value', () => {
    const document = { comms: { channelMHz: 40, users: 5 } };
    deletePath(document, 'comms.channelMHz');
    expect(document).toEqual({ comms: { users: 5 } });
  });
});
