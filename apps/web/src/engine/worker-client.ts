import type { LocalSolveResult, VerificationReport } from '@cp/engine';
import type { ProjectInputs } from '@cp/schema';
import { isWorkerResponse, solveRequest, verifyRequest, type WorkerRequest } from './protocol';

/**
 * The engine client the page uses, D71.
 *
 * One worker per client instance. Two consumers sharing one worker would share its
 * generation counter, and a solve from one would then make the other's result look
 * stale — the bug that a shared client caused on the main thread before it was
 * split. The same reasoning applies across a thread boundary.
 */

/** What the page needs from an engine client. */
export interface AppEngineClient {
  /**
   * Solve the inputs.
   * @param inputs project inputs
   * @returns the result, stamped with the generation that produced it
   */
  solve(inputs: ProjectInputs): Promise<LocalSolveResult>;
  /**
   * Verify a solved result at full settings.
   * @param solved a result from solve
   * @returns the verification report
   */
  verify(solved: LocalSolveResult): Promise<VerificationReport>;
  /**
   * The generation the last solve was stamped with.
   * @returns the current generation
   */
  currentGeneration(): number;
  /** Stop the worker; a client that runs inline has nothing to stop. */
  dispose?(): void;
}

/** A pending request's callbacks. */
interface Pending {
  resolve: (value: unknown) => void;
  reject: (error: Error) => void;
}

/**
 * Run the engine in a worker instead of the main thread.
 */
export class WorkerEngineClient implements AppEngineClient {
  private generation = 0;

  private nextId = 1;

  private readonly pending = new Map<number, Pending>();

  private readonly worker: Worker;

  /**
   * @param factory creates the worker; injected so tests need no browser
   */
  constructor(factory: () => Worker = defaultWorker) {
    this.worker = factory();
    this.worker.onmessage = (event: MessageEvent<unknown>) => {
      const reply = event.data;
      if (!isWorkerResponse(reply)) {
        return;
      }
      const pending = this.pending.get(reply.id);
      if (pending === undefined) {
        return;
      }
      this.pending.delete(reply.id);
      if (reply.ok) {
        pending.resolve(reply.value);
      } else {
        pending.reject(new Error(reply.message));
      }
    };
  }

  solve(inputs: ProjectInputs): Promise<LocalSolveResult> {
    this.generation += 1;
    return this.send<LocalSolveResult>(solveRequest(this.nextId++, inputs));
  }

  verify(solved: LocalSolveResult): Promise<VerificationReport> {
    return this.send<VerificationReport>(verifyRequest(this.nextId++, solved));
  }

  currentGeneration(): number {
    return this.generation;
  }

  dispose(): void {
    this.worker.terminate();
    for (const pending of this.pending.values()) {
      pending.reject(new Error('The engine worker was stopped'));
    }
    this.pending.clear();
  }

  /** Post one request and wait for its reply. */
  private send<Value>(request: WorkerRequest): Promise<Value> {
    return new Promise<Value>((resolve, reject) => {
      this.pending.set(request.id, { resolve: resolve as (value: unknown) => void, reject });
      this.worker.postMessage(request);
    });
  }
}

/** Create the browser worker. */
function defaultWorker(): Worker {
  return new Worker(new URL('./solve.worker.ts', import.meta.url), { type: 'module' });
}
