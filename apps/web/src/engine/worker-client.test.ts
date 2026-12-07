import { describe, expect, it } from 'vitest';
import { isWorkerResponse, solveRequest, verifyRequest } from './protocol';
import { WorkerEngineClient } from './worker-client';

/**
 * The worker protocol and client, without a browser: the worker is a stub whose
 * messages the test drives.
 */

/** A stand-in worker that records what it was sent. */
class FakeWorker {
  onmessage: ((event: MessageEvent<unknown>) => void) | null = null;

  readonly sent: unknown[] = [];

  terminated = false;

  postMessage(message: unknown): void {
    this.sent.push(message);
  }

  terminate(): void {
    this.terminated = true;
  }

  reply(response: unknown): void {
    this.onmessage?.({ data: response } as MessageEvent<unknown>);
  }
}

describe('protocol guards', () => {
  it('accepts a well-formed success and failure', () => {
    expect(isWorkerResponse({ id: 1, ok: true, value: {} })).toBe(true);
    expect(isWorkerResponse({ id: 2, ok: false, message: 'boom' })).toBe(true);
  });

  it('rejects anything else', () => {
    expect(isWorkerResponse(undefined)).toBe(false);
    expect(isWorkerResponse({ id: 'one', ok: true, value: 1 })).toBe(false);
    expect(isWorkerResponse({ id: 1, ok: true })).toBe(false);
    expect(isWorkerResponse({ id: 1, ok: false })).toBe(false);
  });

  it('builds requests that carry their kind and payload', () => {
    expect(solveRequest(7, { a: 1 })).toEqual({ id: 7, kind: 'solve', inputs: { a: 1 } });
    expect(verifyRequest(8, { b: 2 })).toEqual({ id: 8, kind: 'verify', solved: { b: 2 } });
  });
});

describe('worker client', () => {
  it('resolves a solve from the worker reply', async () => {
    const fake = new FakeWorker();
    const client = new WorkerEngineClient(() => fake as unknown as Worker);
    const solved = client.solve({ targets: [] } as never);
    const request = fake.sent[0] as { id: number };
    fake.reply({ id: request.id, ok: true, value: { recommendedId: 'LEO-550-48' } });
    await expect(solved).resolves.toEqual({ recommendedId: 'LEO-550-48' });
  });

  it('rejects with the worker message', async () => {
    const fake = new FakeWorker();
    const client = new WorkerEngineClient(() => fake as unknown as Worker);
    const solved = client.solve({ targets: [] } as never);
    const request = fake.sent[0] as { id: number };
    fake.reply({ id: request.id, ok: false, message: 'Tier 2 failed' });
    await expect(solved).rejects.toThrow(/Tier 2 failed/);
  });

  it('counts generations per client', () => {
    const fake = new FakeWorker();
    const client = new WorkerEngineClient(() => fake as unknown as Worker);
    expect(client.currentGeneration()).toBe(0);
    void client.solve({ targets: [] } as never);
    void client.solve({ targets: [] } as never);
    expect(client.currentGeneration()).toBe(2);
  });

  it('ignores a reply nobody is waiting for', () => {
    const fake = new FakeWorker();
    const client = new WorkerEngineClient(() => fake as unknown as Worker);
    expect(() => fake.reply({ id: 999, ok: true, value: null })).not.toThrow();
    client.dispose();
  });

  it('rejects pending work when disposed', async () => {
    const fake = new FakeWorker();
    const client = new WorkerEngineClient(() => fake as unknown as Worker);
    const solved = client.solve({ targets: [] } as never);
    client.dispose();
    await expect(solved).rejects.toThrow(/stopped/);
    expect(fake.terminated).toBe(true);
  });
});
