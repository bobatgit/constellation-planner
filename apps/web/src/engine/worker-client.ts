import type { LocalSolveResult, SatellitePosition, VerificationReport } from '@cp/engine';
import type { ProjectInputs } from '@cp/schema';
import { isWorkerResponse, positionsRequest, preferRequest, solveRequest, verifyRequest, type WorkerRequest } from './protocol';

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
   * @param inputs the inputs that produced it, so the verifying lane needs no prior solve
   * @returns the verification report
   */
  verify(solved: LocalSolveResult, inputs: ProjectInputs): Promise<VerificationReport>;
  /**
   * Satellite positions at one instant, for the globe and the map, D47.
   * @param inputs current inputs
   * @param offsetS seconds since the epoch
   * @returns one position per satellite
   */
  positionsFor(inputs: ProjectInputs, offsetS: number): Promise<SatellitePosition[]>;

  /**
   * Move a ranking category to the top and solve again, PRD 5.3.
   * @param inputs current inputs
   * @param category the category the user prefers
   * @returns the new inputs and the solve that follows
   */
  preferInput(
    inputs: ProjectInputs,
    category: ProjectInputs['decision']['ranking'][number],
  ): Promise<{ inputs: ProjectInputs; result: LocalSolveResult }>;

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

  private readonly solveWorker: Worker;

  private readonly verifyWorker: Worker;

  /**
   * Two workers, not one. A verification at D32 settings runs thousands of coverage
   * steps, and a single worker would queue every later edit behind it: measured at
   * 5.4 s for an edit made while a verification was running, against a one-second
   * gate. Solving and verifying are separate lanes.
   * @param factory creates a worker; injected so tests need no browser
   */
  constructor(factory: () => Worker = defaultWorker) {
    this.solveWorker = factory();
    this.verifyWorker = factory();
    this.solveWorker.onmessage = (event: MessageEvent<unknown>) => this.receive(event.data);
    this.verifyWorker.onmessage = (event: MessageEvent<unknown>) => this.receive(event.data);
  }

  solve(inputs: ProjectInputs): Promise<LocalSolveResult> {
    this.generation += 1;
    return this.send<LocalSolveResult>(solveRequest(this.nextId++, inputs));
  }

  verify(solved: LocalSolveResult, inputs: ProjectInputs): Promise<VerificationReport> {
    return this.send<VerificationReport>(verifyRequest(this.nextId++, solved, inputs));
  }

  preferInput(
    inputs: ProjectInputs,
    category: ProjectInputs['decision']['ranking'][number],
  ): Promise<{ inputs: ProjectInputs; result: LocalSolveResult }> {
    return this.send<{ inputs: ProjectInputs; result: LocalSolveResult }>(
      preferRequest(this.nextId++, inputs, category),
    );
  }

  positionsFor(inputs: ProjectInputs, offsetS: number): Promise<SatellitePosition[]> {
    return this.send<SatellitePosition[]>(positionsRequest(this.nextId++, inputs, offsetS));
  }

  currentGeneration(): number {
    return this.generation;
  }

  dispose(): void {
    this.solveWorker.terminate();
    this.verifyWorker.terminate();
    for (const pending of this.pending.values()) {
      pending.reject(new Error('The engine worker was stopped'));
    }
    this.pending.clear();
  }

  /** Resolve or reject the waiting request. */
  private receive(value: unknown): void {
    if (!isWorkerResponse(value)) {
      return;
    }
    const pending = this.pending.get(value.id);
    if (pending === undefined) {
      return;
    }
    this.pending.delete(value.id);
    if (value.ok) {
      pending.resolve(value.value);
    } else {
      pending.reject(new Error(value.message));
    }
  }

  /** Post one request to the lane it belongs to and wait for its reply. */
  private send<Value>(request: WorkerRequest): Promise<Value> {
    return new Promise<Value>((resolve, reject) => {
      this.pending.set(request.id, { resolve: resolve as (value: unknown) => void, reject });
      const lane = request.kind === 'verify' ? this.verifyWorker : this.solveWorker;
      lane.postMessage(request);
    });
  }
}

/** Create the browser worker. */
function defaultWorker(): Worker {
  return new Worker(new URL('./solve.worker.ts', import.meta.url), { type: 'module' });
}
