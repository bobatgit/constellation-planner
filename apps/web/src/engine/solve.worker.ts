import { LocalEngineClient, type LocalSolveResult } from '@cp/engine';
import type { ProjectInputs } from '@cp/schema';
import type { WorkerRequest, WorkerResponse } from './protocol';

/**
 * The solver worker, D71.
 *
 * It hosts one local engine client, so the engine stays pure and absent from the
 * page: the Tier 2 full pass takes 35 to 45 seconds at D32 settings and cannot run
 * on the main thread without freezing the interface.
 */

/** The part of the worker global this file uses. */
interface WorkerScope {
  onmessage: ((event: MessageEvent<WorkerRequest>) => void) | null;
  postMessage: (response: WorkerResponse) => void;
}

const scope = self as unknown as WorkerScope;
const client = new LocalEngineClient(() => new Date().toISOString());

/**
 * Handle one request and reply once.
 * @param request the request
 */
async function handle(request: WorkerRequest): Promise<void> {
  try {
    if (request.kind === 'solve') {
      const solved: LocalSolveResult = await client.solve(request.inputs as ProjectInputs);
      scope.postMessage({ id: request.id, ok: true, value: solved });
      return;
    }
    if (request.kind === 'positions') {
      const positions = await client.positionsFor(request.inputs as ProjectInputs, request.offsetS);
      scope.postMessage({ id: request.id, ok: true, value: positions });
      return;
    }
    if (request.kind === 'verify') {
      const report = await client.verify(request.solved as LocalSolveResult, request.inputs as ProjectInputs);
      scope.postMessage({ id: request.id, ok: true, value: report });
      return;
    }
    const preferred = await client.preferInput(
      request.inputs as ProjectInputs,
      request.category as ProjectInputs['decision']['ranking'][number],
    );
    scope.postMessage({ id: request.id, ok: true, value: preferred });
  } catch (error) {
    scope.postMessage({
      id: request.id,
      ok: false,
      message: error instanceof Error ? error.message : String(error),
    });
  }
}

scope.onmessage = (event: MessageEvent<WorkerRequest>) => {
  void handle(event.data);
};
