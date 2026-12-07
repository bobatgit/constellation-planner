/**
 * Messages between the page and the solver worker, D71.
 *
 * The protocol is deliberately tiny and plain data: the worker hosts the same
 * local engine client, so a result crosses the thread exactly as the engine
 * produced it. Keeping the shapes here, away from the worker global, lets the
 * guards be tested without a browser.
 */

/** A request from the page. */
export type WorkerRequest =
  | { id: number; kind: 'solve'; inputs: unknown }
  | { id: number; kind: 'verify'; solved: unknown; inputs: unknown }
  | { id: number; kind: 'prefer'; inputs: unknown; category: string }
  | { id: number; kind: 'positions'; inputs: unknown; offsetS: number };

/** A successful reply. */
export interface WorkerSuccess {
  id: number;
  ok: true;
  value: unknown;
}

/** A failed reply, with the message the worker caught. */
export interface WorkerFailure {
  id: number;
  ok: false;
  message: string;
}

/** Any reply. */
export type WorkerResponse = WorkerSuccess | WorkerFailure;

/**
 * Build a solve request.
 * @param id request id, unique within one client
 * @param inputs project inputs
 * @returns the request
 */
export function solveRequest(id: number, inputs: unknown): WorkerRequest {
  return { id, kind: 'solve', inputs };
}

/**
 * Build a verify request.
 * @param id request id
 * @param solved the result a solve returned
 * @param inputs the inputs that produced it, so a second worker can verify without
 *   having solved
 * @returns the request
 */
export function verifyRequest(id: number, solved: unknown, inputs: unknown): WorkerRequest {
  return { id, kind: 'verify', solved, inputs };
}

/**
 * Whether a value is a well-formed reply.
 * @param value anything a message handler received
 * @returns true when the value is a reply this client understands
 */
export function positionsRequest(id: number, inputs: unknown, offsetS: number): WorkerRequest {
  return { id, kind: 'positions', inputs, offsetS };
}

export function preferRequest(id: number, inputs: unknown, category: string): WorkerRequest {
  return { id, kind: 'prefer', inputs, category };
}

/**
 * Whether a value is a well-formed reply.
 * @param value anything a message handler received
 * @returns true when the value is a reply this client understands
 */
export function isWorkerResponse(value: unknown): value is WorkerResponse {
  if (typeof value !== 'object' || value === null) {
    return false;
  }
  const candidate = value as Partial<WorkerResponse>;
  if (typeof candidate.id !== 'number' || typeof candidate.ok !== 'boolean') {
    return false;
  }
  if (candidate.ok) {
    return 'value' in candidate;
  }
  return typeof (candidate as Partial<WorkerFailure>).message === 'string';
}
