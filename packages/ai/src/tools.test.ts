import { describe, expect, it } from 'vitest';
import { TOOL_DEFINITIONS, effectOf, runTool, type ToolContext } from './tools';

/**
 * P7-4: a tool call is engine-backed, and the only tool that can change the project returns a
 * proposal rather than making the change. The tests drive the context, so a call that reaches the
 * engine is visible.
 */

function context(seen: string[] = []): ToolContext {
  return {
    getProject: () => {
      seen.push('getProject');
      return { orbit: { class: 'auto' } };
    },
    runSolver: (inputs) => {
      seen.push('runSolver');
      return { inputs, recommendedId: 'LEO-550-48' };
    },
    evaluateLayout: (candidate) => {
      seen.push('evaluateLayout');
      return { candidate, meanCoveredFraction: 1 };
    },
    linkBudget: (request) => {
      seen.push('linkBudget');
      return { request, marginDb: 3.2 };
    },
    geocode: (query) => {
      seen.push('geocode');
      return Promise.resolve([{ name: query, position: [8.6, 47.4] }]);
    },
  };
}

describe('tool catalogue', () => {
  it('offers the six tools PRD 8.3 names', () => {
    expect(TOOL_DEFINITIONS.map((tool) => tool.name)).toEqual([
      'get_project',
      'run_solver',
      'evaluate_layout',
      'link_budget',
      'geocode',
      'propose_patch',
    ]);
  });

  it('marks only the patch tool as a proposal', () => {
    const proposals = TOOL_DEFINITIONS.filter((tool) => effectOf(tool.name as never) === 'proposal').map((tool) => tool.name);
    expect(proposals).toEqual(['propose_patch']);
  });
});

describe('tool calls reach the engine', () => {
  it('answers get_project from the application', async () => {
    const seen: string[] = [];
    const result = await runTool('get_project', {}, context(seen));
    expect(result.ok).toBe(true);
    expect(seen).toEqual(['getProject']);
  });

  it('evaluates hypothetical inputs without the project', async () => {
    const seen: string[] = [];
    const result = await runTool('run_solver', { inputs: { orbit: { altitudeKm: 700 } } }, context(seen));
    expect(result.ok).toBe(true);
    expect(seen).toEqual(['runSolver']);
    expect(result.value).toMatchObject({ recommendedId: 'LEO-550-48' });
  });

  it('runs a link budget and a layout through the engine', async () => {
    const seen: string[] = [];
    await runTool('link_budget', { request: { downlinkMHz: 12_000 } }, context(seen));
    await runTool('evaluate_layout', { candidate: { planes: 6 } }, context(seen));
    expect(seen).toEqual(['linkBudget', 'evaluateLayout']);
  });

  it('geocodes a name', async () => {
    const result = await runTool('geocode', { query: 'Zurich' }, context());
    expect(result.ok).toBe(true);
    expect(result.value).toEqual([{ name: 'Zurich', position: [8.6, 47.4] }]);
  });
});

describe('refusals', () => {
  it('refuses an unknown tool', async () => {
    const result = await runTool('delete_everything', {}, context());
    expect(result.ok).toBe(false);
    expect(result.error).toMatch(/unknown tool/);
  });

  it('refuses a geocode without a query', async () => {
    const result = await runTool('geocode', { query: '   ' }, context());
    expect(result.ok).toBe(false);
  });

  it('refuses a patch that is not an object', async () => {
    const result = await runTool('propose_patch', { patch: 'delete all targets' }, context());
    expect(result.ok).toBe(false);
  });
});

describe('the patch tool proposes, it does not apply', () => {
  it('returns the patch and the reason without touching the project', async () => {
    const seen: string[] = [];
    const result = await runTool(
      'propose_patch',
      { patch: { orbit: { class: 'LEO' } }, reason: 'lower latency' },
      context(seen),
    );
    expect(result.ok).toBe(true);
    expect(result.value).toEqual({ patch: { orbit: { class: 'LEO' } }, reason: 'lower latency' });
    // No context function was called: proposing is not applying.
    expect(seen).toEqual([]);
  });
});
