import Fastify, { type FastifyInstance } from 'fastify';
import { afterEach, describe, expect, test } from 'vitest';
import { KEY_HEADER, registerLlmProxy, upstreamHeaders, type LlmProxyConfig } from './llm-proxy';

/**
 * P7-2 and D51: the proxy forwards a caller's key upstream and nowhere else. These tests assert
 * the security properties first and the happy path second.
 */

let app: FastifyInstance | undefined;

afterEach(async () => {
  await app?.close();
  app = undefined;
});

/** A fetch that records what it was asked for and answers with a fixed stream. */
function recordingFetch(body = 'data: {}\n\n'): { fetchImpl: typeof fetch; calls: Array<{ url: string; init: RequestInit }> } {
  const calls: Array<{ url: string; init: RequestInit }> = [];
  const fetchImpl = ((url: string, init: RequestInit) => {
    calls.push({ url, init });
    return Promise.resolve({
      ok: true,
      status: 200,
      headers: new Headers({ 'content-type': 'text/event-stream' }),
      body: new ReadableStream<Uint8Array>({
        start(controller) {
          controller.enqueue(new TextEncoder().encode(body));
          controller.close();
        },
      }),
    } as unknown as Response);
  }) as unknown as typeof fetch;
  return { fetchImpl, calls };
}

const config = (fetchImpl: typeof fetch): LlmProxyConfig => ({
  providers: {
    openai: { baseUrl: 'https://api.example.test/v1', auth: 'bearer' },
    anthropic: {
      baseUrl: 'https://anthropic.example.test/v1',
      auth: 'x-api-key',
      headers: { 'anthropic-version': '2023-06-01' },
    },
  },
  fetchImpl,
});

describe('proxy guards', () => {
  test('refuses a request with no key', async () => {
    const { fetchImpl } = recordingFetch();
    app = Fastify({ logger: false });
    registerLlmProxy(app, config(fetchImpl));
    const response = await app.inject({
      method: 'POST',
      url: '/api/llm/openai/gpt-test',
      payload: { model: 'gpt-test', messages: [] },
    });
    expect(response.statusCode).toBe(401);
    expect(response.body).toContain(KEY_HEADER);
  });

  test('refuses a provider it does not know', async () => {
    const { fetchImpl } = recordingFetch();
    app = Fastify({ logger: false });
    registerLlmProxy(app, config(fetchImpl));
    const response = await app.inject({
      method: 'POST',
      url: '/api/llm/somewhere-else/model',
      headers: { [KEY_HEADER]: 'k' },
      payload: {},
    });
    expect(response.statusCode).toBe(404);
    expect(response.body).not.toContain('somewhere-else');
  });
});

describe('proxy forwarding', () => {
  test('sends an OpenAI-shaped request to the chat path with a bearer key', async () => {
    const { fetchImpl, calls } = recordingFetch();
    app = Fastify({ logger: false });
    registerLlmProxy(app, config(fetchImpl));
    const response = await app.inject({
      method: 'POST',
      url: '/api/llm/openai/gpt-test',
      headers: { [KEY_HEADER]: 'caller-key' },
      payload: { model: 'gpt-test', messages: [{ role: 'user', content: 'hi' }] },
    });
    expect(response.statusCode).toBe(200);
    expect(calls[0]?.url).toBe('https://api.example.test/v1/chat/completions');
    const headers = calls[0]?.init.headers as Record<string, string>;
    expect(headers['authorization']).toBe('Bearer caller-key');
    expect(headers['x-api-key']).toBeUndefined();
  });

  test('sends an Anthropic-shaped request to the messages path with an x-api-key', async () => {
    const { fetchImpl, calls } = recordingFetch();
    app = Fastify({ logger: false });
    registerLlmProxy(app, config(fetchImpl));
    await app.inject({
      method: 'POST',
      url: '/api/llm/anthropic/claude-test',
      headers: { [KEY_HEADER]: 'caller-key' },
      payload: { model: 'claude-test', messages: [] },
    });
    expect(calls[0]?.url).toBe('https://anthropic.example.test/v1/messages');
    const headers = calls[0]?.init.headers as Record<string, string>;
    expect(headers['x-api-key']).toBe('caller-key');
    expect(headers['anthropic-version']).toBe('2023-06-01');
    expect(headers['authorization']).toBeUndefined();
  });

  test('does not forward the caller’s own credential headers', async () => {
    const { fetchImpl, calls } = recordingFetch();
    app = Fastify({ logger: false });
    registerLlmProxy(app, config(fetchImpl));
    await app.inject({
      method: 'POST',
      url: '/api/llm/openai/gpt-test',
      headers: {
        [KEY_HEADER]: 'caller-key',
        authorization: 'Bearer smuggled',
        'x-api-key': 'smuggled-too',
      },
      payload: { model: 'gpt-test' },
    });
    const headers = calls[0]?.init.headers as Record<string, string>;
    expect(headers['authorization']).toBe('Bearer caller-key');
    expect(JSON.stringify(headers)).not.toContain('smuggled');
  });

  test('passes the upstream body through and marks it uncached', async () => {
    const { fetchImpl } = recordingFetch('data: {"choices":[]}\n\n');
    app = Fastify({ logger: false });
    registerLlmProxy(app, config(fetchImpl));
    const response = await app.inject({
      method: 'POST',
      url: '/api/llm/openai/gpt-test',
      headers: { [KEY_HEADER]: 'caller-key' },
      payload: { model: 'gpt-test' },
    });
    expect(response.body).toBe('data: {"choices":[]}\n\n');
    expect(response.headers['cache-control']).toBe('no-store');
  });

  test('reports an upstream failure without leaking the key', async () => {
    const failing = (() => Promise.reject(new Error('connect ECONNREFUSED caller-key'))) as unknown as typeof fetch;
    app = Fastify({ logger: false });
    registerLlmProxy(app, config(failing));
    const response = await app.inject({
      method: 'POST',
      url: '/api/llm/openai/gpt-test',
      headers: { [KEY_HEADER]: 'caller-key' },
      payload: { model: 'gpt-test' },
    });
    expect(response.statusCode).toBe(502);
    expect(response.body).not.toContain('caller-key');
  });
});

describe('header construction', () => {
  test('never includes the key twice', () => {
    const headers = upstreamHeaders({ baseUrl: 'https://x.test', auth: 'bearer' }, 'k');
    const values = Object.values(headers).filter((value) => value.includes('k'));
    expect(values).toEqual(['Bearer k']);
  });
});

describe('provider lookup', () => {
  test('refuses a prototype member named in the path', async () => {
    const { fetchImpl } = recordingFetch();
    app = Fastify({ logger: false });
    registerLlmProxy(app, config(fetchImpl));
    const response = await app.inject({
      method: 'POST',
      url: '/api/llm/toString/model',
      headers: { [KEY_HEADER]: 'k' },
      payload: {},
    });
    expect(response.statusCode).toBe(404);
  });
});
