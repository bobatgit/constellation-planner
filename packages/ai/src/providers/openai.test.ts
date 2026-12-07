import { describe, expect, it } from 'vitest';
import { assistantToolMessage, createOpenAiProvider } from './openai';
import type { ChatEvent, ChatRequest } from '../types';

/**
 * P7-1's adapter contract, OpenAI dialect: text, tool calls assembled across frames, errors,
 * cancel and malformed input. A fake fetch keeps every case off the network.
 */

const request: ChatRequest = { model: 'gpt-test', messages: [{ role: 'user', content: 'hi' }] };

/** A response whose body is the given SSE text in pieces. */
function streamResponse(pieces: string[]): Response {
  const body = new ReadableStream<Uint8Array>({
    start(controller) {
      const encoder = new TextEncoder();
      for (const piece of pieces) {
        controller.enqueue(encoder.encode(piece));
      }
      controller.close();
    },
  });
  return { ok: true, status: 200, body } as unknown as Response;
}

/** A fetch stub that answers with one fixed response, without pretending to be async. */
const answering = (make: () => Response): typeof fetch => () => Promise.resolve(make());

async function collect(events: AsyncIterable<ChatEvent>): Promise<ChatEvent[]> {
  const collected: ChatEvent[] = [];
  for await (const event of events) {
    collected.push(event);
  }
  return collected;
}

describe('OpenAI adapter: text', () => {
  it('streams text deltas and ends with stop', async () => {
    const provider = createOpenAiProvider({
      id: 'openai',
      label: 'OpenAI',
      baseUrl: 'https://example.test/v1',
      apiKey: 'key',
      fetchImpl: answering(() =>
        streamResponse([
          'data: {"choices":[{"delta":{"content":"Hel"}}]}\n\n',
          'data: {"choices":[{"delta":{"content":"lo"}}]}\n\n',
          'data: {"choices":[{"delta":{},"finish_reason":"stop"}]}\n\n',
          'data: [DONE]\n\n',
        ])),
    });

    const events = await collect(provider.chat(request, new AbortController().signal));
    expect(events.filter((event) => event.type === 'text')).toEqual([
      { type: 'text', delta: 'Hel' },
      { type: 'text', delta: 'lo' },
    ]);
    expect(events.at(-1)).toEqual({ type: 'done', reason: 'stop' });
  });

  it('carries usage when the server sends it', async () => {
    const provider = createOpenAiProvider({
      id: 'openai',
      label: 'OpenAI',
      baseUrl: 'https://example.test/v1',
      apiKey: 'key',
      fetchImpl: answering(() =>
        streamResponse(['data: {"choices":[{"delta":{},"finish_reason":"stop"}],"usage":{"prompt_tokens":7,"completion_tokens":3}}\n\n'])),
    });
    const events = await collect(provider.chat(request, new AbortController().signal));
    expect(events).toContainEqual({ type: 'usage', inputTokens: 7, outputTokens: 3 });
  });
});

describe('OpenAI adapter: tools', () => {
  it('assembles a tool call across frames and ends with tool', async () => {
    const provider = createOpenAiProvider({
      id: 'openai',
      label: 'OpenAI',
      baseUrl: 'https://example.test/v1',
      apiKey: 'key',
      fetchImpl: answering(() =>
        streamResponse([
          'data: {"choices":[{"delta":{"tool_calls":[{"index":0,"id":"call_1","function":{"name":"set_field","arguments":"{\\"fie"}}]}}]}\n\n',
          'data: {"choices":[{"delta":{"tool_calls":[{"index":0,"function":{"arguments":"ld\\":\\"comms.downlinkMHz\\"}"}}]}}]}\n\n',
          'data: {"choices":[{"delta":{},"finish_reason":"tool_calls"}]}\n\n',
          'data: [DONE]\n\n',
        ])),
    });
    const events = await collect(provider.chat(request, new AbortController().signal));
    expect(events).toContainEqual({
      type: 'toolCall',
      call: { id: 'call_1', name: 'set_field', args: { field: 'comms.downlinkMHz' } },
    });
    expect(events.at(-1)).toEqual({ type: 'done', reason: 'tool' });
  });

  it('treats a call with unparseable arguments as empty rather than failing', async () => {
    const provider = createOpenAiProvider({
      id: 'openai',
      label: 'OpenAI',
      baseUrl: 'https://example.test/v1',
      apiKey: 'key',
      fetchImpl: answering(() =>
        streamResponse([
          'data: {"choices":[{"delta":{"tool_calls":[{"index":0,"id":"c","function":{"name":"n","arguments":"{oops"}}]}}]}\n\n',
          'data: {"choices":[{"delta":{},"finish_reason":"tool_calls"}]}\n\n',
        ])),
    });
    const events = await collect(provider.chat(request, new AbortController().signal));
    expect(events).toContainEqual({ type: 'toolCall', call: { id: 'c', name: 'n', args: {} } });
  });
});

describe('OpenAI adapter: errors', () => {
  it('reports a rate limit as retryable and ends with error', async () => {
    const provider = createOpenAiProvider({
      id: 'openai',
      label: 'OpenAI',
      baseUrl: 'https://example.test/v1',
      apiKey: 'key',
      fetchImpl: answering(() => ({ ok: false, status: 429, body: null }) as unknown as Response),
    });
    const events = await collect(provider.chat(request, new AbortController().signal));
    expect(events[0]).toEqual({ type: 'error', message: 'The provider answered HTTP 429', retryable: true });
    expect(events.at(-1)).toEqual({ type: 'done', reason: 'error' });
  });

  it('reports a client error as not retryable', async () => {
    const provider = createOpenAiProvider({
      id: 'openai',
      label: 'OpenAI',
      baseUrl: 'https://example.test/v1',
      apiKey: 'key',
      fetchImpl: answering(() => ({ ok: false, status: 400, body: null }) as unknown as Response),
    });
    const events = await collect(provider.chat(request, new AbortController().signal));
    expect(events[0]).toMatchObject({ type: 'error', retryable: false });
  });

  it('reports an unreadable frame without ending the stream', async () => {
    const provider = createOpenAiProvider({
      id: 'openai',
      label: 'OpenAI',
      baseUrl: 'https://example.test/v1',
      apiKey: 'key',
      fetchImpl: answering(() =>
        streamResponse(['data: not json\n\n', 'data: {"choices":[{"delta":{"content":"ok"},"finish_reason":"stop"}]}\n\n'])),
    });
    const events = await collect(provider.chat(request, new AbortController().signal));
    expect(events[0]).toMatchObject({ type: 'error', retryable: false });
    expect(events.at(-1)).toEqual({ type: 'done', reason: 'stop' });
  });
});

describe('OpenAI adapter: request shape', () => {
  it('passes the abort signal to fetch and sends the bearer key', async () => {
    let seen: RequestInit | undefined;
    const provider = createOpenAiProvider({
      id: 'openai',
      label: 'OpenAI',
      baseUrl: 'https://example.test/v1',
      apiKey: 'secret',
      fetchImpl: (_url, init) => {
        seen = init;
        return Promise.resolve(streamResponse(['data: {"choices":[{"delta":{},"finish_reason":"stop"}]}\n\n']));
      },
    });
    const controller = new AbortController();
    await collect(provider.chat(request, controller.signal));
    expect(seen?.signal).toBe(controller.signal);
    expect((seen?.headers as Record<string, string>)['authorization']).toBe('Bearer secret');
  });

  it('formats an assistant tool message for the transcript', () => {
    const message = assistantToolMessage([{ id: 'c1', name: 'n', args: { a: 1 } }]);
    expect(message.role).toBe('assistant');
    expect(message.toolCalls).toHaveLength(1);
  });

  it('lists models from the server', async () => {
    const provider = createOpenAiProvider({
      id: 'openai',
      label: 'OpenAI',
      baseUrl: 'https://example.test/v1',
      apiKey: 'key',
      fetchImpl: answering(
        () =>
          ({ ok: true, status: 200, json: () => Promise.resolve({ data: [{ id: 'a' }, { id: 'b' }] }) }) as unknown as Response,
      ),
    });
    expect(await provider.listModels()).toEqual([
      { id: 'a', label: 'a' },
      { id: 'b', label: 'b' },
    ]);
  });
});

describe('OpenAI adapter: cancel', () => {
  it('stops when the caller aborts mid-stream and reports it as an error', async () => {
    const controller = new AbortController();
    // A stream that never ends on its own: the only way out is the abort signal.
    const fetchImpl = ((_url: string, init: RequestInit) =>
      Promise.resolve({
        ok: true,
        status: 200,
        body: new ReadableStream<Uint8Array>({
          start(streamController) {
            streamController.enqueue(new TextEncoder().encode('data: {"choices":[{"delta":{"content":"a"}}]}\n\n'));
            init.signal?.addEventListener('abort', () => {
              streamController.error(new DOMException('aborted', 'AbortError'));
            });
          },
        }),
      } as unknown as Response)) as unknown as typeof fetch;

    const provider = createOpenAiProvider({
      id: 'openai',
      label: 'OpenAI',
      baseUrl: 'https://example.test/v1',
      apiKey: 'key',
      fetchImpl,
    });

    const events: ChatEvent[] = [];
    const stream = provider.chat(request, controller.signal);
    await expect(
      (async () => {
        for await (const event of stream) {
          events.push(event);
          if (events.length === 1) {
            controller.abort();
          }
        }
      })(),
    ).rejects.toThrow(/abort/i);
    // The text that arrived before the abort was delivered; nothing after it was invented.
    expect(events[0]).toEqual({ type: 'text', delta: 'a' });
  });
});
