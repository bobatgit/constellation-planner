import { describe, expect, it } from 'vitest';
import { addSecondsIso, buildCzml, type CzmlPacket } from './czml';

/**
 * W6.5: the document shape a consumer reads. The tests check structure and determinism, which
 * is what a format gate can check without a Cesium instance.
 */

const epochIso = '2026-12-07T00:00:00.000Z';

const truck = {
  id: 'S101',
  samples: [
    { offsetS: 0, lonDeg: 8.6, latDeg: 47.4, altitudeM: 550_000 },
    { offsetS: 60, lonDeg: 9.1, latDeg: 47.9, altitudeM: 550_000 },
    { offsetS: 120, lonDeg: 9.6, latDeg: 48.4, altitudeM: 550_000 },
  ],
};

describe('CZML document', () => {
  it('puts the document packet first, with its clock', () => {
    const packets = buildCzml({ epochIso, spanS: 3_600, stepS: 60, tracks: [truck] });
    const [document] = packets as [CzmlPacket];
    expect(document.id).toBe('document');
    expect(document.version).toBe('1.0');
    const clock = document.clock as { interval: string; currentTime: string };
    expect(clock.currentTime).toBe(epochIso);
    expect(clock.interval).toBe(`${epochIso}/2026-12-07T01:00:00.000Z`);
  });

  it('writes one packet per track', () => {
    const packets = buildCzml({
      epochIso,
      spanS: 600,
      stepS: 60,
      tracks: [truck, { ...truck, id: 'S102' }],
    });
    expect(packets).toHaveLength(3);
    expect(packets.slice(1).map((packet) => packet.id)).toEqual(['S101', 'S102']);
  });

  it('flattens samples into cartographic degrees, four numbers each', () => {
    const packets = buildCzml({ epochIso, spanS: 600, stepS: 60, tracks: [truck] });
    const position = (packets[1] as CzmlPacket).position as { epoch: string; cartographicDegrees: number[] };
    expect(position.epoch).toBe(epochIso);
    expect(position.cartographicDegrees).toHaveLength(truck.samples.length * 4);
    expect(position.cartographicDegrees.slice(0, 4)).toEqual([0, 8.6, 47.4, 550_000]);
  });

  it('is deterministic for the same input', () => {
    const first = JSON.stringify(buildCzml({ epochIso, spanS: 600, stepS: 60, tracks: [truck] }));
    const second = JSON.stringify(buildCzml({ epochIso, spanS: 600, stepS: 60, tracks: [truck] }));
    expect(first).toBe(second);
  });

  it('refuses parameters it cannot write', () => {
    expect(() => buildCzml({ epochIso, spanS: 0, stepS: 60, tracks: [truck] })).toThrow(/Span/);
    expect(() => buildCzml({ epochIso, spanS: 600, stepS: 0, tracks: [truck] })).toThrow(/Step/);
  });
});

describe('time arithmetic', () => {
  it('adds seconds to an instant', () => {
    expect(addSecondsIso(epochIso, 3_600)).toBe('2026-12-07T01:00:00.000Z');
  });

  it('refuses a string that is not a date', () => {
    expect(() => addSecondsIso('not a date', 1)).toThrow(/ISO 8601/);
  });
});
