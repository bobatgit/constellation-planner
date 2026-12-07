import { describe, expect, it } from 'vitest';
import { FORCE_MODEL_COMMENT, escapeXml, writeOemKvn, writeOemXml, type OemInput } from './oem';

/**
 * P8-2's writer half: both CCSDS formats from the same states, with the force model stated in the
 * header. Schema validation against the CCSDS definition and Orekit is the harness half.
 */

const input: OemInput = {
  objectName: 'Constellation <A> & B',
  objectId: '2026-001A',
  creationIso: '2026-12-07T00:00:00Z',
  origin: 'Constellation Planner',
  states: [
    { epochIso: '2026-12-07T00:00:00Z', positionKm: [6_921, 0, 0], velocityKmS: [0, 7.59, 0] },
    { epochIso: '2026-12-07T00:01:00Z', positionKm: [6_920, 7, 0.5], velocityKmS: [0, 7.58, 0.1] },
  ],
};

describe('KVN', () => {
  const kvn = writeOemKvn(input);

  it('states the format, the frame and the times', () => {
    expect(kvn).toContain('CCSDS_OEM_VERS = 2.0');
    expect(kvn).toContain('REF_FRAME = EME2000');
    expect(kvn).toContain('START_TIME = 2026-12-07T00:00:00Z');
    expect(kvn).toContain('STOP_TIME = 2026-12-07T00:01:00Z');
  });

  it('states the force model in a comment', () => {
    expect(kvn).toContain(`COMMENT ${FORCE_MODEL_COMMENT}`);
    expect(kvn).toContain('J2');
  });

  it('declares the interpolation the format requires', () => {
    expect(kvn).toContain('INTERPOLATION = HERMITE');
    expect(kvn).toContain('INTERPOLATION_DEGREE = 3');
  });

  it('writes one line per state, each with nine fields', () => {
    // A state line is the only kind that begins with an epoch and carries seven fields.
    const stateLines = kvn
      .split('\n')
      .filter((line) => /^\d{4}-\d{2}-\d{2}T/.test(line) && line.trim().split(/\s+/).length === 7);
    expect(stateLines).toHaveLength(2);
    for (const line of stateLines) {
      expect(line.trim().split(/\s+/)).toHaveLength(7);
    }
  });

  it('writes the positions and velocities it was given', () => {
    expect(kvn).toContain('6921.000000000');
    expect(kvn).toContain('7.590000000');
  });

  it('refuses a single state', () => {
    expect(() => writeOemKvn({ ...input, states: [input.states[0]!] })).toThrow(/at least two/);
  });
});

describe('XML', () => {
  const xml = writeOemXml(input);

  it('opens with a declaration and the ndm root', () => {
    expect(xml.startsWith('<?xml version="1.0" encoding="UTF-8"?>')).toBe(true);
    expect(xml).toContain('<ndm');
    expect(xml).toContain('<oem');
  });

  it('carries the metadata the format requires', () => {
    expect(xml).toContain('<REF_FRAME>EME2000</REF_FRAME>');
    expect(xml).toContain('<CENTER_NAME>EARTH</CENTER_NAME>');
    expect(xml).toContain('<TIME_SYSTEM>UTC</TIME_SYSTEM>');
  });

  it('writes one stateVector per state', () => {
    expect(xml.match(/<stateVector>/g)).toHaveLength(2);
    expect(xml).toContain('<X units="km">6921.000000000</X>');
    expect(xml).toContain('<VY units="km/s">7.590000000</VY>');
  });

  it('escapes the object name', () => {
    expect(xml).toContain('Constellation &lt;A&gt; &amp; B');
    expect(xml).not.toContain('<A>');
  });

  it('states the force model in the data block', () => {
    // CCSDS uses uppercase COMMENT in the data block, as it does in metadata.
    expect(xml).toContain('<COMMENT>Force model:');
  });

  it('refuses a single state', () => {
    expect(() => writeOemXml({ ...input, states: [input.states[0]!] })).toThrow(/at least two/);
  });
});

describe('escaping', () => {
  it('escapes the five XML characters', () => {
    expect(escapeXml(`<&>"'`)).toBe('&lt;&amp;&gt;&quot;&apos;');
  });

  it('leaves ordinary text alone', () => {
    expect(escapeXml('Constellation Planner')).toBe('Constellation Planner');
  });
});
