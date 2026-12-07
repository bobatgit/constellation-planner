import { describe, expect, it } from 'vitest';
import { regulatoryWarnings, segmentForDownlink, segmentsFor, validateBandPlan, type BandPlan } from './index';

/**
 * Gate P4-7: the allocation and flag checks, tested against a labelled fixture table.
 *
 * The fixture frequencies are test data, not reference data: the shipped plan comes from
 * the generator and carries its own citations.
 */

const plan: BandPlan = {
  segments: [
    {
      id: 'fixture-ka-fss-r1',
      name: 'Ka FSS fixture',
      service: 'FSS',
      uplinkMHz: [27_500, 27_501],
      downlinkMHz: [17_300, 17_301],
      regions: ['R1'],
      channelsMHz: [0.5],
      pfdLimited: true,
      epfdLimited: false,
      source: 'fixture, not a regulation',
      cited: true,
      footnote: 'fixture footnote',
    },
    {
      id: 'fixture-l-fss-all',
      name: 'L FSS fixture',
      service: 'FSS',
      uplinkMHz: [1_610, 1_626.5],
      downlinkMHz: [1_525, 1_559],
      regions: ['R1', 'R2', 'R3'],
      channelsMHz: [1],
      pfdLimited: false,
      epfdLimited: true,
      source: 'fixture, not a regulation',
      cited: true,
      footnote: 'fixture footnote',
    },
  ],
};

describe('P4-7: allocation lookups', () => {
  it('returns only the segments allocated in a region', () => {
    expect(segmentsFor(plan, 'R2').map((segment) => segment.id)).toEqual(['fixture-l-fss-all']);
    expect(segmentsFor(plan, 'R1')).toHaveLength(2);
  });

  it('filters by service', () => {
    expect(segmentsFor(plan, 'R1', 'MSS')).toHaveLength(0);
  });

  it('finds the segment a downlink falls in', () => {
    expect(segmentForDownlink(plan, 'R1', 1_550)?.id).toBe('fixture-l-fss-all');
    expect(segmentForDownlink(plan, 'R2', 1_550)?.id).toBe('fixture-l-fss-all');
  });

  it('finds nothing outside every allocation', () => {
    expect(segmentForDownlink(plan, 'R1', 5_000)).toBeUndefined();
  });
});

describe('P4-7: regulatory warnings', () => {
  it('warns when the downlink is not allocated in the region', () => {
    const warnings = regulatoryWarnings(plan, { region: 'R2', uplinkMHz: 27_500, downlinkMHz: 17_300 });
    expect(warnings.join(' ')).toMatch(/not in a satellite allocation for ITU region R2/);
  });

  it('warns when the uplink is outside the pairing', () => {
    const warnings = regulatoryWarnings(plan, { region: 'R1', uplinkMHz: 6_000, downlinkMHz: 1_550 });
    expect(warnings.join(' ')).toMatch(/outside the .* pairing/);
  });

  it('warns when a channel reaches past the top of the segment', () => {
    const warnings = regulatoryWarnings(plan, { region: 'R1', uplinkMHz: 1_615, downlinkMHz: 1_558.8 });
    expect(warnings.join(' ')).toMatch(/reaches past the top/);
  });

  it('reports the Article 21 and Article 22 flags as flags, not as a pass', () => {
    expect(regulatoryWarnings(plan, { region: 'R1', uplinkMHz: 27_500, downlinkMHz: 17_300 }).join(' ')).toMatch(
      /Article 21 power flux density limits/,
    );
    expect(regulatoryWarnings(plan, { region: 'R1', uplinkMHz: 1_615, downlinkMHz: 1_550 }).join(' ')).toMatch(
      /Article 22 equivalent power flux density limits/,
    );
  });

  it('says nothing about a clean pair inside one segment', () => {
    const warnings = regulatoryWarnings(plan, { region: 'R3', uplinkMHz: 1_615, downlinkMHz: 1_550 });
    // The fixture's L segment is clean apart from its EPFD flag, which is reported by
    // the flag test above; nothing here is about allocation.
    expect(warnings.every((warning) => warning.includes('Article 22'))).toBe(true);
  });
});

describe('D78: an uncited row makes no regulatory claim', () => {
  const [first] = plan.segments;
  const { footnote: droppedFootnote, ...uncitedBase } = first!;
  void droppedFootnote;
  const uncited: BandPlan = { segments: [{ ...uncitedBase, cited: false }] };

  it('warns that the row is unverified instead of citing an article', () => {
    const warnings = regulatoryWarnings(uncited, { region: 'R1', uplinkMHz: 27_500, downlinkMHz: 17_300 }).join(' ');
    expect(warnings).toMatch(/unverified/);
    expect(warnings).not.toMatch(/Article 21/);
  });

  it('rejects a cited row that carries no footnote', () => {
    const { footnote: alsoDropped, ...brokenBase } = first!;
    void alsoDropped;
    const broken: BandPlan = { segments: [{ ...brokenBase, cited: true }] };
    expect(validateBandPlan(broken).join(' ')).toMatch(/no footnote/);
  });

  it('rejects a row with no source at all', () => {
    const broken: BandPlan = { segments: [{ ...first!, source: '   ' }] };
    expect(validateBandPlan(broken).join(' ')).toMatch(/no source/);
  });

  it('accepts the fixture plan', () => {
    expect(validateBandPlan(plan)).toEqual([]);
  });
});
