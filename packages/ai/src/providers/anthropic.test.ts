import { describe, expect, it } from 'vitest';
import { createAnthropicProvider, toAnthropicMessages } from './anthropic';
import type { ChatEvent, ChatRequest } from '../types';

/**
 * P7-1's contract, Anthropic dialect: a different event grammar must produce the same union.
 * Blocks start and stop, tool arguments arrive as partial JSON, and usage is split in two.
 */

const request: ChatRequest = { model: 'claude-test', messages: [{ role: 'user', content: 'hi' }] };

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

const answering = (make: () => Response): typeof fetch => () => Promise.resolve(make());

async function collect(events: AsyncIterable<ChatEvent>): Promise<ChatEvent[]> {
  const collected: ChatEvent[] = [];
  for await (const event of events) {
    collected.push(event);
  }
  return collected;
}

describe('Anthropic adapter: text', () => {
  it('streams text deltas and ends with stop', async () => {
    const provider = createAnthropicProvider({
      id: 'anthropic',
      label: 'Anthropic',
      baseUrl: 'https://example.test/v1',
      apiKey: 'key',
      fetchImpl: answering(() =>
        streamResponse([
          'event: message_start\ndata: {"type":"message_start","message":{"usage":{"input_tokens":12,"output_tokens":1}}}\n\n',
          'event: content_block_delta\ndata: {"type":"content_block_delta","index":0,"delta":{"type":"text_delta","text":"Hel"}}\n\n',
          'event: content_block_delta\ndata: {"type":"content_block_delta","index":0,"delta":{"type":"text_delta","text":"lo"}}\n\n',
          'event: message_delta\ndata: {"type":"message_delta","delta":{"stop_reason":"end_turn"},"usage":{"output_tokens":9}}\n\n',
        ]),
      ),
    });
    const events = await collect(provider.chat(request, new AbortController().signal));
    expect(events.filter((event) => event.type === 'text')).toEqual([
      { type: 'text', delta: 'Hel' },
      { type: 'text', delta: 'lo' },
    ]);
    expect(events.at(-1)).toEqual({ type: 'done', reason: 'stop' });
  });

  it('reports usage from both frames', async () => {
    const provider = createAnthropicProvider({
      id: 'anthropic',
      label: 'Anthropic',
      baseUrl: 'https://example.test/v1',
      apiKey: 'key',
      fetchImpl: answering(() =>
        streamResponse([
          'data: {"type":"message_start","message":{"usage":{"input_tokens":12,"output_tokens":1}}}\n\n',
          'data: {"type":"message_delta","delta":{"stop_reason":"end_turn"},"usage":{"output_tokens":9}}\n\n',
        ]),
      ),
    });
    const events = await collect(provider.chat(request, new AbortController().signal));
    expect(events).toContainEqual({ type: 'usage', inputTokens: 12, outputTokens: 1 });
    expect(events).toContainEqual({ type: 'usage', inputTokens: 0, outputTokens: 9 });
  });
});

describe('Anthropic adapter: tools', () => {
  it('assembles a tool call from block start and partial JSON deltas', async () => {
    const provider = createAnthropicProvider({
      id: 'anthropic',
      label: 'Anthropic',
      baseUrl: 'https://example.test/v1',
      apiKey: 'key',
      fetchImpl: answering(() =>
        streamResponse([
          'data: {"type":"content_block_start","index":0,"content_block":{"type":"tool_use","id":"toolu_1","name":"set_field"}}\n\n',
          'data: {"type":"content_block_delta","index":0,"delta":{"type":"input_json_delta","partial_json":"{\\"field\\":"}}\n\n',
          'data: {"type":"content_block_delta","index":0,"delta":{"type":"input_json_delta","partial_json":"\\"orbit.class\\"}"}}\n\n',
          'data: {"type":"content_block_stop","index":0}\n\n',
          'data: {"type":"message_delta","delta":{"stop_reason":"tool_use"}}\n\n',
        ]),
      ),
    });
    const events = await collect(provider.chat(request, new AbortController().signal));
    expect(events).toContainEqual({
      type: 'toolCall',
      call: { id: 'toolu_1', name: 'set_field', args: { field: 'orbit.class' } },
    });
    expect(events.at(-1)).toEqual({ type: 'done', reason: 'tool' });
  });

  it('maps a max_tokens stop to length', async () => {
    const provider = createAnthropicProvider({
      id: 'anthropic',
      label: 'Anthropic',
      baseUrl: 'https://example.test/v1',
      apiKey: 'key',
      fetchImpl: answering(() =>
        streamResponse(['data: {"type":"message_delta","delta":{"stop_reason":"max_tokens"}}\n\n']),
      ),
    });
    const events = await collect(provider.chat(request, new AbortController().signal));
    expect(events.at(-1)).toEqual({ type: 'done', reason: 'length' });
  });
});

describe('Anthropic adapter: failures', () => {
  it('reports a server error as retryable', async () => {
    const provider = createAnthropicProvider({
      id: 'anthropic',
      label: 'Anthropic',
      baseUrl: 'https://example.test/v1',
      apiKey: 'key',
      fetchImpl: answering(() => ({ ok: false, status: 503, body: null }) as unknown as Response),
    });
    const events = await collect(provider.chat(request, new AbortController().signal));
    expect(events[0]).toEqual({ type: 'error', message: 'The provider answered HTTP 503', retryable: true });
    expect(events.at(-1)).toEqual({ type: 'done', reason: 'error' });
  });

  it('reports an auth failure as not retryable', async () => {
    const provider = createAnthropicProvider({
      id: 'anthropic',
      label: 'Anthropic',
      baseUrl: 'https://example.test/v1',
      apiKey: 'key',
      fetchImpl: answering(() => ({ ok: false, status: 401, body: null }) as unknown as Response),
    });
    const events = await collect(provider.chat(request, new AbortController().signal));
    expect(events[0]).toMatchObject({ type: 'error', retryable: false });
  });
});

describe('Anthropic transcript shape', () => {
  it('lifts the system prompt out and groups tool results into user turns', () => {
    const { system, messages } = toAnthropicMessages([
      { role: 'system', content: 'be terse' },
      { role: 'user', content: 'hi' },
      { role: 'assistant', content: '', toolCalls: [{ id: 'c1', name: 'n', args: { a: 1 } }] },
      { role: 'tool', content: 'ok', toolCallId: 'c1' },
    ]);
    expect(system).toBe('be terse');
    expect(messages[0]).toEqual({ role: 'user', content: 'hi' });
    expect(messages[1]).toMatchObject({ role: 'assistant' });
    expect(messages[2]).toMatchObject({ role: 'user' });
  });
});

describe('Anthropic transcript: parallel tool results', () => {
  it('puts two tool results in one user turn', () => {
    const { messages } = toAnthropicMessages([
      { role: 'user', content: 'go' },
      { role: 'assistant', content: '', toolCalls: [{ id: 'a', name: 'n', args: {} }, { id: 'b', name: 'm', args: {} }] },
      { role: 'tool', content: 'one', toolCallId: 'a' },
      { role: 'tool', content: 'two', toolCallId: 'b' },
    ]);
    const userTurns = messages.filter((message) => message['role'] === 'user');
    expect(userTurns).toHaveLength(2);
    const results = userTurns[1]?.['content'] as unknown[];
    expect(results).toHaveLength(2);
  });
});
