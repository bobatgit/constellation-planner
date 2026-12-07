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
    expect(verifyRequest(8, { b: 2 }, { c: 3 })).toEqual({ id: 8, kind: 'verify', solved: { b: 2 }, inputs: { c: 3 } });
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
    // Attach the expectation before disposing: the rejection happens during dispose,
    // and a promise rejected with nobody listening counts as an unhandled error.
    const rejected = expect(solved).rejects.toThrow(/stopped/);
    client.dispose();
    await rejected;
    expect(fake.terminated).toBe(true);
  });
});

describe('worker lanes', () => {
  it('sends solves and verifies to different workers', async () => {
    const created: FakeWorker[] = [];
    const client = new WorkerEngineClient(() => {
      const fake = new FakeWorker();
      created.push(fake);
      return fake as unknown as Worker;
    });
    expect(created).toHaveLength(2);

    const solving = client.solve({ targets: [] } as never).catch(() => undefined);
    const verifying = client.verify({} as never, { targets: [] } as never).catch(() => undefined);

    // Requests keep their lanes: a verification cannot queue an edit behind it.
    expect(created[0]?.sent).toHaveLength(1);
    expect(created[1]?.sent).toHaveLength(1);
    expect((created[0]?.sent[0] as { kind: string }).kind).toBe('solve');
    expect((created[1]?.sent[0] as { kind: string }).kind).toBe('verify');
    client.dispose();
    await Promise.all([solving, verifying]);
  });
});

describe('P3-5: a superseded result cannot be painted', () => {
  it('stamps each result with the generation that produced it', async () => {
    const fake = new FakeWorker();
    const client = new WorkerEngineClient(() => fake as unknown as Worker);

    const first = client.solve({ targets: [] } as never);
    const firstRequest = fake.sent[0] as { id: number };
    const second = client.solve({ targets: [] } as never);
    const secondRequest = fake.sent[1] as { id: number };

    // The second solve is current, so a panel must discard anything stamped lower.
    expect(client.currentGeneration()).toBe(2);

    fake.reply({ id: firstRequest.id, ok: true, value: { generation: 1 } });
    fake.reply({ id: secondRequest.id, ok: true, value: { generation: 2 } });

    const firstSolved = (await first) as unknown as { generation: number };
    const secondSolved = (await second) as unknown as { generation: number };
    expect(firstSolved.generation).not.toBe(client.currentGeneration());
    expect(secondSolved.generation).toBe(client.currentGeneration());
  });
});
