import { describe, expect, it } from 'vitest';
import { createAnthropicProvider } from './anthropic';
import { createGeminiProvider } from './gemini';
import { createOpenAiProvider } from './openai';
import type { ChatEvent, ChatRequest, LlmProvider } from '../types';

/**
 * P7-1: every adapter passes the same suite. Each case is described once and run against all three
 * dialects, so a guarantee that holds for one provider and not another cannot pass unnoticed. The
 * per-adapter files keep their own dialect-specific cases; this file is the shared contract.
 */

const request: ChatRequest = {
  model: 'test-model',
  messages: [
    { role: 'system', content: 'be terse' },
    { role: 'user', content: 'hi' },
  ],
  tools: [{ name: 'set_field', description: 'set a field', parameters: { type: 'object' } }],
};

/** What one adapter needs to be driven by the shared suite. */
interface Suite {
  /** Name, for the test title. */
  name: string;
  /** Build the provider around a fetch. */
  provider: (fetchImpl: typeof fetch) => LlmProvider;
  /** A stream carrying two text deltas and a normal stop. */
  textStream: () => string[];
  /** A stream carrying one tool call and a tool stop. */
  toolStream: () => string[];
  /** A stream carrying an unreadable frame followed by a normal stop. */
  malformedStream: () => string[];
  /** A stream that ends only when the caller aborts. */
  unendingStream: (signal: AbortSignal) => ReadableStream<Uint8Array>;
}

/** A response whose body is the given pieces. */
function respond(pieces: string[]): Response {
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

const suites: Suite[] = [
  {
    name: 'OpenAI-compatible',
    provider: (fetchImpl) =>
      createOpenAiProvider({ id: 'openai', label: 'OpenAI', baseUrl: 'https://x.test/v1', apiKey: 'k', fetchImpl }),
    textStream: () => [
      'data: {"choices":[{"delta":{"content":"Hel"}}]}\n\n',
      'data: {"choices":[{"delta":{"content":"lo"}}]}\n\n',
      'data: {"choices":[{"delta":{},"finish_reason":"stop"}]}\n\n',
    ],
    toolStream: () => [
      'data: {"choices":[{"delta":{"tool_calls":[{"index":0,"id":"c1","function":{"name":"set_field","arguments":"{\\"field\\":\\"orbit.class\\"}"}}]}}]}\n\n',
      'data: {"choices":[{"delta":{},"finish_reason":"tool_calls"}]}\n\n',
    ],
    malformedStream: () => [
      'data: not json\n\n',
      'data: {"choices":[{"delta":{"content":"ok"},"finish_reason":"stop"}]}\n\n',
    ],
    unendingStream: (signal) =>
      new ReadableStream<Uint8Array>({
        start(controller) {
          controller.enqueue(new TextEncoder().encode('data: {"choices":[{"delta":{"content":"a"}}]}\n\n'));
          signal.addEventListener('abort', () => controller.error(new DOMException('aborted', 'AbortError')));
        },
      }),
  },
  {
    name: 'Anthropic',
    provider: (fetchImpl) =>
      createAnthropicProvider({ id: 'anthropic', label: 'Anthropic', baseUrl: 'https://x.test/v1', apiKey: 'k', fetchImpl }),
    textStream: () => [
      'data: {"type":"content_block_delta","index":0,"delta":{"type":"text_delta","text":"Hel"}}\n\n',
      'data: {"type":"content_block_delta","index":0,"delta":{"type":"text_delta","text":"lo"}}\n\n',
      'data: {"type":"message_delta","delta":{"stop_reason":"end_turn"}}\n\n',
    ],
    toolStream: () => [
      'data: {"type":"content_block_start","index":0,"content_block":{"type":"tool_use","id":"toolu_1","name":"set_field"}}\n\n',
      'data: {"type":"content_block_delta","index":0,"delta":{"type":"input_json_delta","partial_json":"{\\"field\\":\\"orbit.class\\"}"}}\n\n',
      'data: {"type":"content_block_stop","index":0}\n\n',
      'data: {"type":"message_delta","delta":{"stop_reason":"tool_use"}}\n\n',
    ],
    malformedStream: () => [
      'data: not json\n\n',
      'data: {"type":"content_block_delta","index":0,"delta":{"type":"text_delta","text":"ok"}}\n\n',
      'data: {"type":"message_delta","delta":{"stop_reason":"end_turn"}}\n\n',
    ],
    unendingStream: (signal) =>
      new ReadableStream<Uint8Array>({
        start(controller) {
          controller.enqueue(
            new TextEncoder().encode('data: {"type":"content_block_delta","index":0,"delta":{"type":"text_delta","text":"a"}}\n\n'),
          );
          signal.addEventListener('abort', () => controller.error(new DOMException('aborted', 'AbortError')));
        },
      }),
  },
  {
    name: 'Gemini',
    provider: (fetchImpl) =>
      createGeminiProvider({ id: 'gemini', label: 'Gemini', baseUrl: 'https://x.test/v1beta', apiKey: 'k', fetchImpl }),
    textStream: () => [
      'data: {"candidates":[{"content":{"parts":[{"text":"Hel"}]}}]}\n\n',
      'data: {"candidates":[{"content":{"parts":[{"text":"lo"}]},"finishReason":"STOP"}]}\n\n',
    ],
    toolStream: () => [
      'data: {"candidates":[{"content":{"parts":[{"functionCall":{"name":"set_field","args":{"field":"orbit.class"}}}]},"finishReason":"STOP"}]}\n\n',
    ],
    malformedStream: () => [
      'data: not json\n\n',
      'data: {"candidates":[{"content":{"parts":[{"text":"ok"}]},"finishReason":"STOP"}]}\n\n',
    ],
    unendingStream: (signal) =>
      new ReadableStream<Uint8Array>({
        start(controller) {
          controller.enqueue(new TextEncoder().encode('data: {"candidates":[{"content":{"parts":[{"text":"a"}]}}]}\n\n'));
          signal.addEventListener('abort', () => controller.error(new DOMException('aborted', 'AbortError')));
        },
      }),
  },
];

/** Collect a whole stream. */
async function collect(events: AsyncIterable<ChatEvent>): Promise<ChatEvent[]> {
  const collected: ChatEvent[] = [];
  for await (const event of events) {
    collected.push(event);
  }
  return collected;
}

describe.each(suites)('$name passes the shared contract', (suite) => {
  it('streams text and ends with stop', async () => {
    const provider = suite.provider(() => Promise.resolve(respond(suite.textStream())));
    const events = await collect(provider.chat(request, new AbortController().signal));
    expect(events.filter((event) => event.type === 'text').length).toBeGreaterThanOrEqual(1);
    expect(events.at(-1)).toEqual({ type: 'done', reason: 'stop' });
  });

  it('turns a tool call into the shared shape and ends with tool', async () => {
    const provider = suite.provider(() => Promise.resolve(respond(suite.toolStream())));
    const events = await collect(provider.chat(request, new AbortController().signal));
    const calls = events.filter((event) => event.type === 'toolCall');
    expect(calls).toHaveLength(1);
    expect(calls[0]).toMatchObject({ type: 'toolCall', call: { name: 'set_field', args: { field: 'orbit.class' } } });
    expect(events.at(-1)).toEqual({ type: 'done', reason: 'tool' });
  });

  it('reports an HTTP failure as retryable for a server error and ends with error', async () => {
    const provider = suite.provider(
      () => Promise.resolve({ ok: false, status: 503, body: null } as unknown as Response),
    );
    const events = await collect(provider.chat(request, new AbortController().signal));
    expect(events[0]).toMatchObject({ type: 'error', retryable: true });
    expect(events.at(-1)).toEqual({ type: 'done', reason: 'error' });
  });

  it('reports a malformed frame and still finishes the stream', async () => {
    const provider = suite.provider(() => Promise.resolve(respond(suite.malformedStream())));
    const events = await collect(provider.chat(request, new AbortController().signal));
    expect(events[0]).toMatchObject({ type: 'error', retryable: false });
    expect(events.at(-1)).toEqual({ type: 'done', reason: 'stop' });
  });

  it('stops when the caller aborts mid-stream', async () => {
    const controller = new AbortController();
    const provider = suite.provider(
      ((_url: string, init: RequestInit) =>
        Promise.resolve({ ok: true, status: 200, body: suite.unendingStream(init.signal as AbortSignal) } as unknown as Response)) as unknown as typeof fetch,
    );

    const seen: ChatEvent[] = [];
    await expect(
      (async () => {
        for await (const event of provider.chat(request, controller.signal)) {
          seen.push(event);
          if (seen.length === 1) {
            controller.abort();
          }
        }
      })(),
    ).rejects.toThrow(/abort/i);
    expect(seen[0]?.type).toBe('text');
  });
});
