import { describe, expect, it } from 'vitest';
import { summarise } from './ResultsPanel';

/**
 * The panel's text is derived by a pure function, so the badge rules and the
 * satellite count are checked directly rather than through the browser.
 */

const readiness = { level: 'R1' as const, next: { field: 'comms.downlinkMHz', message: 'Set a downlink frequency.' } };

const solved = (verification: 'pending' | 'verified' | 'differs') =>
  summarise(
    {
      readiness,
      recommendedId: 'LEO-550-53',
      candidates: [
        {
          id: 'LEO-550-53',
          orbitClass: 'LEO' as const,
          altitudeKm: 550,
          inclinationDeg: 53,
          planes: 6,
          perPlane: 11,
          totalSatellites: 66,
          binding: 'coverage' as const,
        },
      ],
    },
    verification,
  );

describe('result summary', () => {
  it('says Estimated until Tier 2 confirms', () => {
    expect(solved('pending').badge).toBe('Estimated');
  });

  it('says Verified when Tier 2 agrees and Differs when it does not', () => {
    expect(solved('verified').badge).toBe('Verified');
    expect(solved('differs').badge).toBe('Differs');
  });

  it('states the design in the form a reader expects', () => {
    const summary = solved('verified');
    expect(summary.headline).toBe('LEO at 550 km, 53°');
    expect(summary.satellites).toBe('6 × 11 = 66 satellites');
  });

  it('shows no design and the next input when nothing is sized', () => {
    const summary = summarise({ readiness, candidates: [], recommendedId: '' }, 'pending');
    expect(summary.badge).toBe('No design');
    expect(summary.headline).toContain('Set a downlink frequency');
    expect(summary.satellites).toBe('—');
  });
});
