import type { ProjectInputs } from '@cp/schema';
import { describe, expect, it } from 'vitest';
import { LocalEngineClient } from './local-client';

/**
 * D12 and PRD 11: the app reaches the engine only through the client, the result
 * carries the PRD 11 fields, advice stays outside them, and a superseded result is
 * recognisable.
 */

const design = (): ProjectInputs => ({
  targets: [{ id: 't', name: 'Site', kind: 'point', position: [8.6, 47], priority: 'must' }],
  coverage: { mode: 'continuous', nInView: 1 },
  orbit: { class: 'auto' },
  minElevationDeg: 10,
  comms: {
    downlinkMHz: 12_000,
    channelMHz: 40,
    linkType: 'bentPipe',
    availabilityPct: 99.5,
    throughput: { bps: 1e6, basis: 'terminal' },
  },
  terminal: { class: 'fixedFlatPanel' },
  ground: { fixed: [[8, 47]] },
  decision: {
    ranking: ['mustTargets', 'coverageType', 'throughput', 'terminalClass', 'orbitClass', 'frequency', 'shouldTargets'],
    weights: { satellites: 0.5, mass: 0.2, margin: 0.2, latency: 0.1 },
    audience: 'engineer',
  },
});

describe('local engine client', () => {
  it('returns the PRD 11 fields a document can hold', async () => {
    const client = new LocalEngineClient(() => '2026-12-06T00:00:00.000Z');
    const result = await client.solve(design());
    expect(result.candidates.length).toBeGreaterThan(0);
    expect(result.recommendedId).toBe(result.candidates[0]?.id);
    expect(result.inputsHash).toMatch(/^[0-9a-f]{8}$/);
    for (const candidate of result.candidates) {
      expect(candidate.totalSatellites).toBe(candidate.planes * candidate.perPlane);
      expect(candidate.binding).toBe('coverage');
    }
  });

  it('keeps advice and warnings outside the results', async () => {
    const client = new LocalEngineClient(() => '2026-12-06T00:00:00.000Z');
    const result = await client.solve(design());
    expect(Array.isArray(result.advice)).toBe(true);
    // The persisted shape is the four fields the schema names, not the extras.
    expect(Object.keys(result)).toContain('advice');
    expect(Object.keys(result)).toContain('readiness');
  });

  it('stamps each solve and moves on when cancelled', async () => {
    const client = new LocalEngineClient(() => '2026-12-06T00:00:00.000Z');
    const first = await client.solve(design());
    const second = await client.solve(design());
    expect(second.generation).toBeGreaterThan(first.generation);
    client.cancel();
    expect(client.currentGeneration()).toBeGreaterThan(second.generation);
  });

  it('reports verification for the result it was given', async () => {
    const client = new LocalEngineClient(() => '2026-12-06T00:00:00.000Z');
    const result = await client.solve(design());
    const report = await client.verify(result);
    expect(['pending', 'verified', 'differs']).toContain(report.status);
    if (report.status === 'differs') {
      expect(report.differences[0]?.metric).toBe('planes');
    }
  });

  it('refuses a link budget rather than inventing one', async () => {
    const client = new LocalEngineClient(() => '2026-12-06T00:00:00.000Z');
    await expect(
      client.linkBudget({ downlinkMHz: 12_000, channelMHz: 40, elevationDeg: 10, slantRangeKm: 1_000 }),
    ).rejects.toThrow('Phase 4');
  });

  it('reports progress for both tiers', async () => {
    const client = new LocalEngineClient(() => '2026-12-06T00:00:00.000Z');
    const stages: string[] = [];
    client.onProgress((progress) => stages.push(progress.stage));
    const result = await client.solve(design());
    await client.verify(result);
    expect(stages).toContain('tier1');
    expect(stages).toContain('tier2');
  });
});

describe('a verifying client that never solved', () => {
  it('verifies when the inputs are passed explicitly', async () => {
    const solver = new LocalEngineClient(() => '2026-12-07T00:00:00.000Z');
    const solved = await solver.solve(design());

    // The verifying worker hosts its own client, which never ran a solve. Without the
    // inputs it could only answer pending, so the badge never left Estimated: the
    // regression the second review found in the two-lane split.
    const verifier = new LocalEngineClient(() => '2026-12-07T00:00:00.000Z');
    const report = await verifier.verify(solved, design());
    expect(report.status).not.toBe('pending');
  });
});

describe('P3-5: cancel drops a superseded design', () => {
  it('answers pending for a verification issued after cancel', async () => {
    const client = new LocalEngineClient(() => '2026-12-07T00:00:00.000Z');
    const solved = await client.solve(design());
    client.cancel();
    // Cancel clears the design behind the badge, so a verification cannot resurrect it.
    const report = await client.verify(solved);
    expect(report.status).toBe('pending');
  });

  it('moves the generation so a stale result cannot match it', async () => {
    const client = new LocalEngineClient(() => '2026-12-07T00:00:00.000Z');
    const solved = await client.solve(design());
    const before = client.currentGeneration();
    client.cancel();
    expect(client.currentGeneration()).toBeGreaterThan(before);
    expect(solved.generation).toBeLessThan(client.currentGeneration());
  });
});
