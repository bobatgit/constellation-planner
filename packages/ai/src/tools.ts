/**
 * Tools the model may call, PRD section 8.3, work package W7.4, gate P7-4.
 *
 * Every tool that answers returns an engine result: a suggestion the model makes is checked by
 * running it, not by trusting it. Only `propose_patch` may change the project, and it changes
 * nothing by itself — it returns a diff the user accepts field by field.
 */

import type { ToolDefinition } from './types';

/** The tools, by name, exactly as PRD 8.3 lists them. */
export type ToolName =
  | 'get_project'
  | 'run_solver'
  | 'evaluate_layout'
  | 'link_budget'
  | 'geocode'
  | 'propose_patch';

/** What a tool may do to the project. */
export type ToolEffect = 'read-only' | 'proposal';

/** Everything the tools need from the application, injected so they stay testable. */
export interface ToolContext {
  /** The current project inputs, read-only. */
  getProject: () => unknown;
  /** Evaluate hypothetical inputs without touching the project. */
  runSolver: (inputs: unknown) => unknown;
  /** Evaluate one layout. */
  evaluateLayout: (candidate: unknown) => unknown;
  /** One link budget. */
  linkBudget: (request: unknown) => unknown;
  /** Place search. */
  geocode: (query: string) => Promise<unknown>;
}

/** The effect of each tool. */
const EFFECTS: Record<ToolName, ToolEffect> = {
  get_project: 'read-only',
  run_solver: 'read-only',
  evaluate_layout: 'read-only',
  link_budget: 'read-only',
  geocode: 'read-only',
  propose_patch: 'proposal',
};

/**
 * The effect of a tool.
 * @param name tool name
 * @returns its effect
 */
export function effectOf(name: ToolName): ToolEffect {
  return EFFECTS[name];
}

/** The tool definitions handed to a provider. */
export const TOOL_DEFINITIONS: readonly ToolDefinition[] = [
  {
    name: 'get_project',
    description: 'Read the current project inputs. Use this before proposing anything.',
    parameters: { type: 'object', properties: {}, additionalProperties: false },
  },
  {
    name: 'run_solver',
    description:
      'Run the solver on hypothetical inputs without changing the project. Use this to check a suggestion before showing it.',
    parameters: {
      type: 'object',
      properties: { inputs: { type: 'object', description: 'A complete set of project inputs' } },
      required: ['inputs'],
      additionalProperties: false,
    },
  },
  {
    name: 'evaluate_layout',
    description: 'Evaluate the coverage of one candidate layout at full settings.',
    parameters: {
      type: 'object',
      properties: { candidate: { type: 'object' } },
      required: ['candidate'],
      additionalProperties: false,
    },
  },
  {
    name: 'link_budget',
    description: 'Compute one link budget.',
    parameters: {
      type: 'object',
      properties: { request: { type: 'object' } },
      required: ['request'],
      additionalProperties: false,
    },
  },
  {
    name: 'geocode',
    description: 'Look up a place by name and return its coordinates.',
    parameters: {
      type: 'object',
      properties: { query: { type: 'string' } },
      required: ['query'],
      additionalProperties: false,
    },
  },
  {
    name: 'propose_patch',
    description:
      'Propose a change to the project. It is shown to the user as a diff and applied only if they accept it.',
    parameters: {
      type: 'object',
      properties: {
        patch: { type: 'object', description: 'Only the fields that would change' },
        reason: { type: 'string', description: 'Why the change helps, in one sentence' },
      },
      required: ['patch'],
      additionalProperties: false,
    },
  },
];

/** The result of one tool call. */
export interface ToolResult {
  /** Tool name. */
  name: ToolName;
  /** True when the tool answered; false when it refused. */
  ok: boolean;
  /** The answer, when ok. */
  value?: unknown;
  /** Why it refused, when not ok. */
  error?: string;
}

/**
 * Run one tool call.
 *
 * A patch is returned as a proposal and never applied here: the application applies it only after
 * the user accepts the fields, which is what makes "applied only on acceptance" true rather than
 * a comment.
 * @param name tool name
 * @param args arguments the model supplied
 * @param context the application's engines
 * @returns the tool's result
 */
export async function runTool(
  name: string,
  args: Record<string, unknown>,
  context: ToolContext,
): Promise<ToolResult> {
  switch (name) {
    case 'get_project':
      return { name, ok: true, value: context.getProject() };
    case 'run_solver':
      return { name, ok: true, value: context.runSolver(args['inputs']) };
    case 'evaluate_layout':
      return { name, ok: true, value: context.evaluateLayout(args['candidate']) };
    case 'link_budget':
      return { name, ok: true, value: context.linkBudget(args['request']) };
    case 'geocode': {
      const query = args['query'];
      if (typeof query !== 'string' || query.trim() === '') {
        return { name, ok: false, error: 'geocode needs a query' };
      }
      return { name, ok: true, value: await context.geocode(query) };
    }
    case 'propose_patch': {
      const patch = args['patch'];
      if (patch === undefined || patch === null || typeof patch !== 'object') {
        return { name, ok: false, error: 'propose_patch needs a patch object' };
      }
      return { name, ok: true, value: { patch, reason: typeof args['reason'] === 'string' ? args['reason'] : '' } };
    }
    default:
      return { name: name as ToolName, ok: false, error: `unknown tool: ${name}` };
  }
}
