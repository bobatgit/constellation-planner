import { describe, expect, it } from 'vitest';
import { createGeminiProvider, toGeminiContents } from './gemini';
import type { ChatEvent, ChatRequest } from '../types';

/**
 * P7-1's contract, Gemini dialect: the model in the URL, function calls as content parts, usage in
 * every frame. The union must look identical to the other two adapters.
 */

const request: ChatRequest = { model: 'gemini-test', messages: [{ role: 'user', content: 'hi' }] };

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

const answering = (make: () => Response): typeof fetch => () => Promise.resolve(make());

async function collect(events: AsyncIterable<ChatEvent>): Promise<ChatEvent[]> {
  const collected: ChatEvent[] = [];
  for await (const event of events) {
    collected.push(event);
  }
  return collected;
}

const provider = (fetchImpl: typeof fetch) =>
  createGeminiProvider({
    id: 'gemini',
    label: 'Gemini',
    baseUrl: 'https://generativelanguage.example.test/v1beta',
    apiKey: 'key',
    fetchImpl,
  });

describe('Gemini adapter: text', () => {
  it('streams text parts and ends with stop', async () => {
    const events = await collect(
      provider(
        answering(() =>
          streamResponse([
            'data: {"candidates":[{"content":{"parts":[{"text":"Hel"}]}}]}\n\n',
            'data: {"candidates":[{"content":{"parts":[{"text":"lo"}]},"finishReason":"STOP"}]}\n\n',
          ]),
        ),
      ).chat(request, new AbortController().signal),
    );
    expect(events.filter((event) => event.type === 'text')).toEqual([
      { type: 'text', delta: 'Hel' },
      { type: 'text', delta: 'lo' },
    ]);
    expect(events.at(-1)).toEqual({ type: 'done', reason: 'stop' });
  });

  it('maps MAX_TOKENS to length', async () => {
    const events = await collect(
      provider(
        answering(() => streamResponse(['data: {"candidates":[{"content":{"parts":[]},"finishReason":"MAX_TOKENS"}]}\n\n'])),
      ).chat(request, new AbortController().signal),
    );
    expect(events.at(-1)).toEqual({ type: 'done', reason: 'length' });
  });

  it('carries usage from a frame', async () => {
    const events = await collect(
      provider(
        answering(() =>
          streamResponse([
            'data: {"candidates":[{"content":{"parts":[]},"finishReason":"STOP"}],"usageMetadata":{"promptTokenCount":5,"candidatesTokenCount":2}}\n\n',
          ]),
        ),
      ).chat(request, new AbortController().signal),
    );
    expect(events).toContainEqual({ type: 'usage', inputTokens: 5, outputTokens: 2 });
  });
});

describe('Gemini adapter: tools', () => {
  it('turns a function call part into a tool call and ends with tool', async () => {
    const events = await collect(
      provider(
        answering(() =>
          streamResponse([
            'data: {"candidates":[{"content":{"parts":[{"functionCall":{"name":"set_field","args":{"field":"orbit.class"}}}]},"finishReason":"STOP"}]}\n\n',
          ]),
        ),
      ).chat(request, new AbortController().signal),
    );
    expect(events).toContainEqual({
      type: 'toolCall',
      call: { id: 'gemini-set_field-0', name: 'set_field', args: { field: 'orbit.class' } },
    });
    expect(events.at(-1)).toEqual({ type: 'done', reason: 'tool' });
  });

  it('gives two calls distinct ids', async () => {
    const events = await collect(
      provider(
        answering(() =>
          streamResponse([
            'data: {"candidates":[{"content":{"parts":[{"functionCall":{"name":"a"}},{"functionCall":{"name":"b"}}]},"finishReason":"STOP"}]}\n\n',
          ]),
        ),
      ).chat(request, new AbortController().signal),
    );
    const ids = events.filter((event) => event.type === 'toolCall').map((event) => (event as { call: { id: string } }).call.id);
    expect(new Set(ids).size).toBe(2);
  });
});

describe('Gemini adapter: failures and shape', () => {
  it('reports a rate limit as retryable', async () => {
    const events = await collect(
      provider(answering(() => ({ ok: false, status: 429, body: null }) as unknown as Response)).chat(
        request,
        new AbortController().signal,
      ),
    );
    expect(events[0]).toMatchObject({ type: 'error', retryable: true });
    expect(events.at(-1)).toEqual({ type: 'done', reason: 'error' });
  });

  it('puts the model in the URL and the key in its own header', async () => {
    let seen: { url?: string; init?: RequestInit } = {};
    await collect(
      provider(((url: string, init: RequestInit) => {
        seen = { url, init };
        return Promise.resolve(streamResponse(['data: {"candidates":[{"content":{"parts":[]},"finishReason":"STOP"}]}\n\n']));
      }) as unknown as typeof fetch).chat(request, new AbortController().signal),
    );
    expect(seen.url).toBe('https://generativelanguage.example.test/v1beta/models/gemini-test:streamGenerateContent?alt=sse');
    expect((seen.init?.headers as Record<string, string>)['x-goog-api-key']).toBe('key');
  });

  it('moves the system prompt into its own instruction', () => {
    const { systemInstruction, contents } = toGeminiContents([
      { role: 'system', content: 'be terse' },
      { role: 'user', content: 'hi' },
    ]);
    expect(systemInstruction?.parts[0]?.text).toBe('be terse');
    expect(contents).toEqual([{ role: 'user', parts: [{ text: 'hi' }] }]);
  });
});

describe('Gemini transcript: tool results', () => {
  it('answers a tool result by the function name, not by the call id', () => {
    const { contents } = toGeminiContents([
      { role: 'user', content: 'cover the North Sea' },
      { role: 'assistant', content: '', toolCalls: [{ id: 'call-9', name: 'set_field', args: { a: 1 } }] },
      { role: 'tool', content: 'ok', toolCallId: 'call-9', toolName: 'set_field' },
    ]);
    const last = contents.at(-1) as { parts: Array<{ functionResponse: { name: string } }> };
    expect(last.parts[0]?.functionResponse.name).toBe('set_field');
  });
});
