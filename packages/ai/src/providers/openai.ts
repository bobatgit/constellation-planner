/**
 * OpenAI and OpenAI-compatible adapter, PRD section 8.1, work package W7.1, decision D49.
 *
 * One adapter covers the hosted OpenAI API and every server that speaks its wire format, which
 * is what makes Ollama, LM Studio and vLLM reachable without a second implementation. It
 * translates only: the request is built, the stream is read, and every frame becomes a
 * `ChatEvent`. Retries and policy belong to the caller.
 */

import { isDoneFrame, parseFrameJson, splitSse } from '../sse';
import type { ChatEvent, ChatMessage, LlmProvider, ModelInfo, ToolCall } from '../types';

/** What the adapter needs to talk to a server. */
export interface OpenAiOptions {
  /** Provider id, for example `openai` or `ollama`. */
  id: string;
  /** Human label. */
  label: string;
  /** Base URL without a trailing slash, for example `https://api.openai.com/v1`. */
  baseUrl: string;
  /** Bearer key; empty for a local server that needs none. */
  apiKey: string;
  /** Fetch to use; injected so tests need no network. */
  fetchImpl?: typeof fetch;
  /** Context window to advertise, when the server does not report one. */
  maxContext?: number;
}

/** Map a transcript message to the wire shape. */
function toWireMessage(message: ChatMessage): Record<string, unknown> {
  if (message.role === 'tool') {
    return { role: 'tool', tool_call_id: message.toolCallId ?? '', content: message.content };
  }
  if (message.role === 'assistant' && message.toolCalls !== undefined && message.toolCalls.length > 0) {
    return {
      role: 'assistant',
      content: message.content,
      tool_calls: message.toolCalls.map((call) => ({
        id: call.id,
        type: 'function',
        function: { name: call.name, arguments: JSON.stringify(call.args ?? {}) },
      })),
    };
  }
  return { role: message.role, content: message.content };
}

/** A tool call being assembled from deltas. */
interface PartialCall {
  id: string;
  name: string;
  argumentsJson: string;
}

/**
 * Check whether a status is worth retrying.
 * @param status HTTP status
 * @returns true for rate limits and server errors
 */
function isRetryable(status: number): boolean {
  return status === 408 || status === 409 || status === 429 || status >= 500;
}

/**
 * Create the adapter.
 * @param options endpoint, key and fetch
 * @returns the provider
 */
export function createOpenAiProvider(options: OpenAiOptions): LlmProvider {
  const fetchImpl = options.fetchImpl ?? fetch;
  const base = options.baseUrl.replace(/\/$/, '');

  return {
    id: options.id,
    label: options.label,
    capabilities: { tools: true, streaming: true, jsonSchema: false, maxContext: options.maxContext ?? 128_000 },

    async listModels(): Promise<ModelInfo[]> {
      const response = await fetchImpl(`${base}/models`, {
        headers: options.apiKey === '' ? {} : { authorization: `Bearer ${options.apiKey}` },
      });
      if (!response.ok) {
        throw new Error(`Listing models failed: HTTP ${response.status}`);
      }
      const body = (await response.json()) as { data?: Array<{ id?: string }> };
      return (body.data ?? [])
        .filter((entry): entry is { id: string } => typeof entry.id === 'string')
        .map((entry) => ({ id: entry.id, label: entry.id }));
    },

    async *chat(req, signal): AsyncIterable<ChatEvent> {
      const body: Record<string, unknown> = {
        model: req.model,
        messages: req.messages.map(toWireMessage),
        stream: true,
      };
      if (req.tools !== undefined) {
        body['tools'] = req.tools.map((tool) => ({
          type: 'function',
          function: { name: tool.name, description: tool.description, parameters: tool.parameters },
        }));
      }
      if (req.temperature !== undefined) {
        body['temperature'] = req.temperature;
      }
      if (req.maxTokens !== undefined) {
        body['max_tokens'] = req.maxTokens;
      }

      let response: Response;
      try {
        response = await fetchImpl(`${base}/chat/completions`, {
          method: 'POST',
          headers: {
            'content-type': 'application/json',
            ...(options.apiKey === '' ? {} : { authorization: `Bearer ${options.apiKey}` }),
          },
          body: JSON.stringify(body),
          signal,
        });
      } catch (error) {
        yield { type: 'error', message: error instanceof Error ? error.message : String(error), retryable: true };
        yield { type: 'done', reason: 'error' };
        return;
      }

      if (!response.ok) {
        yield {
          type: 'error',
          message: `The provider answered HTTP ${response.status}`,
          retryable: isRetryable(response.status),
        };
        yield { type: 'done', reason: 'error' };
        return;
      }
      if (response.body === null) {
        yield { type: 'error', message: 'The provider returned no stream', retryable: true };
        yield { type: 'done', reason: 'error' };
        return;
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';
      const partials = new Map<number, PartialCall>();
      let finished = false;

      const flushCalls = function* (): Generator<ChatEvent> {
        for (const partial of partials.values()) {
          yield {
            type: 'toolCall',
            call: {
              id: partial.id === '' ? `call_${partials.size}` : partial.id,
              name: partial.name,
              args: parseArguments(partial.argumentsJson),
            },
          };
        }
        partials.clear();
      };

      for (;;) {
        const chunk = await reader.read();
        if (chunk.done) {
          break;
        }
        // Node's Response body types the chunk as any; the decoder wants bytes.
        buffer += decoder.decode(chunk.value as Uint8Array, { stream: true });
        const { frames, rest } = splitSse(buffer);
        buffer = rest;

        for (const frame of frames) {
          if (isDoneFrame(frame)) {
            continue;
          }
          const parsed = parseFrameJson(frame) as
            | {
                choices?: Array<{
                  delta?: { content?: string; tool_calls?: Array<{ index: number; id?: string; function?: { name?: string; arguments?: string } }> };
                  finish_reason?: string | null;
                }>;
                usage?: { prompt_tokens?: number; completion_tokens?: number };
              }
            | undefined;
          if (parsed === undefined) {
            yield { type: 'error', message: `Unreadable frame: ${frame.data.slice(0, 200)}`, retryable: false };
            continue;
          }
          for (const choice of parsed.choices ?? []) {
            const text = choice.delta?.content;
            if (typeof text === 'string' && text.length > 0) {
              yield { type: 'text', delta: text };
            }
            for (const call of choice.delta?.tool_calls ?? []) {
              const existing = partials.get(call.index) ?? { id: '', name: '', argumentsJson: '' };
              partials.set(call.index, {
                id: call.id ?? existing.id,
                name: call.function?.name ?? existing.name,
                argumentsJson: existing.argumentsJson + (call.function?.arguments ?? ''),
              });
            }
            if (choice.finish_reason === 'tool_calls' || choice.finish_reason === 'function_call') {
              yield* flushCalls();
              finished = true;
              yield { type: 'done', reason: 'tool' };
            } else if (choice.finish_reason === 'length') {
              finished = true;
              yield { type: 'done', reason: 'length' };
            } else if (choice.finish_reason === 'stop') {
              finished = true;
              yield { type: 'done', reason: 'stop' };
            }
          }
          if (parsed.usage !== undefined) {
            yield {
              type: 'usage',
              inputTokens: parsed.usage.prompt_tokens ?? 0,
              outputTokens: parsed.usage.completion_tokens ?? 0,
            };
          }
        }
      }

      if (!finished) {
        if (partials.size > 0) {
          yield* flushCalls();
          yield { type: 'done', reason: 'tool' };
        } else {
          yield { type: 'done', reason: 'stop' };
        }
      }
    },
  };
}

/**
 * Parse a tool call's argument string.
 * @param json accumulated argument text
 * @returns the parsed arguments, or an empty object when the text is not JSON
 */
function parseArguments(json: string): unknown {
  if (json.trim() === '') {
    return {};
  }
  try {
    return JSON.parse(json) as unknown;
  } catch {
    return {};
  }
}

/**
 * One assistant message with tool calls, for the transcript a caller sends back.
 * @param calls the calls
 * @returns a message the adapter formats
 */
export function assistantToolMessage(calls: readonly ToolCall[]): ChatMessage {
  return { role: 'assistant', content: '', toolCalls: [...calls] };
}
