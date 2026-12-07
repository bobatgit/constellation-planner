/**
 * Anthropic adapter, PRD section 8.1, work package W7.1, decision D49.
 *
 * The Messages API speaks a different event dialect from the OpenAI one: content blocks start
 * and stop, text arrives as `text_delta`, tool arguments arrive as `input_json_delta`, and usage
 * is split across two frames. This adapter translates all of it into the same union, so nothing
 * downstream can tell which provider answered.
 */

import { parseFrameJson, splitSse } from '../sse';
import type { ChatEvent, ChatMessage, LlmProvider, ModelInfo, ToolCall } from '../types';

/** What the adapter needs. */
export interface AnthropicOptions {
  /** Provider id, normally `anthropic`. */
  id: string;
  /** Human label. */
  label: string;
  /** Base URL without a trailing slash, normally `https://api.anthropic.com/v1`. */
  baseUrl: string;
  /** API key, sent as `x-api-key`. */
  apiKey: string;
  /** Fetch to use; injected so tests need no network. */
  fetchImpl?: typeof fetch;
  /** Context window to advertise. */
  maxContext?: number;
  /** API version header; the default is the pinned version. */
  apiVersion?: string;
}

/** A tool call being assembled from block deltas. */
interface BlockCall {
  id: string;
  name: string;
  argumentsJson: string;
}

/**
 * Split the transcript into the system prompt and the message list.
 *
 * Anthropic takes the system prompt as a top-level field and rejects tool results that are not
 * inside a user message, so the transcript is regrouped rather than passed through.
 * @param messages the transcript
 * @returns the system text and the wire messages
 */
export function toAnthropicMessages(messages: readonly ChatMessage[]): {
  system: string;
  messages: Array<Record<string, unknown>>;
} {
  const systemParts: string[] = [];
  const wire: Array<Record<string, unknown>> = [];
  for (const message of messages) {
    if (message.role === 'system') {
      systemParts.push(message.content);
      continue;
    }
    if (message.role === 'tool') {
      // Two results from one parallel call must arrive together: the Messages API rejects two
      // consecutive user turns, so the blocks accumulate into the turn that is already open.
      const block = { type: 'tool_result', tool_use_id: message.toolCallId ?? '', content: message.content };
      const open = wire.at(-1);
      if (open !== undefined && open['role'] === 'user' && Array.isArray(open['content'])) {
        (open['content'] as unknown[]).push(block);
        continue;
      }
      wire.push({ role: 'user', content: [block] });
      continue;
    }
    if (message.role === 'assistant' && message.toolCalls !== undefined && message.toolCalls.length > 0) {
      const blocks: Array<Record<string, unknown>> = [];
      if (message.content !== '') {
        blocks.push({ type: 'text', text: message.content });
      }
      for (const call of message.toolCalls) {
        blocks.push({ type: 'tool_use', id: call.id, name: call.name, input: call.args ?? {} });
      }
      wire.push({ role: 'assistant', content: blocks });
      continue;
    }
    wire.push({ role: message.role, content: message.content });
  }
  return { system: systemParts.join('\n\n'), messages: wire };
}

/**
 * Map an Anthropic stop reason to the union.
 * @param reason the provider's reason
 * @returns the union's reason
 */
function stopReason(reason: string | undefined): 'stop' | 'length' | 'tool' {
  if (reason === 'max_tokens') {
    return 'length';
  }
  if (reason === 'tool_use') {
    return 'tool';
  }
  return 'stop';
}

/**
 * Create the adapter.
 * @param options endpoint, key and fetch
 * @returns the provider
 */
export function createAnthropicProvider(options: AnthropicOptions): LlmProvider {
  const fetchImpl = options.fetchImpl ?? fetch;
  const base = options.baseUrl.replace(/\/$/, '');
  const version = options.apiVersion ?? '2023-06-01';

  return {
    id: options.id,
    label: options.label,
    capabilities: { tools: true, streaming: true, jsonSchema: false, maxContext: options.maxContext ?? 200_000 },

    async listModels(): Promise<ModelInfo[]> {
      const response = await fetchImpl(`${base}/models`, {
        headers: { 'x-api-key': options.apiKey, 'anthropic-version': version },
      });
      if (!response.ok) {
        throw new Error(`Listing models failed: HTTP ${response.status}`);
      }
      const body = (await response.json()) as { data?: Array<{ id?: string; display_name?: string }> };
      return (body.data ?? [])
        .filter((entry): entry is { id: string; display_name?: string } => typeof entry.id === 'string')
        .map((entry) => ({ id: entry.id, label: entry.display_name ?? entry.id }));
    },

    async *chat(req, signal): AsyncIterable<ChatEvent> {
      const { system, messages } = toAnthropicMessages(req.messages);
      const body: Record<string, unknown> = {
        model: req.model,
        max_tokens: req.maxTokens ?? 4_096,
        messages,
        stream: true,
      };
      if (system !== '') {
        body['system'] = system;
      }
      if (req.tools !== undefined) {
        body['tools'] = req.tools.map((tool) => ({
          name: tool.name,
          description: tool.description,
          input_schema: tool.parameters,
        }));
      }
      if (req.temperature !== undefined) {
        body['temperature'] = req.temperature;
      }

      let response: Response;
      try {
        response = await fetchImpl(`${base}/messages`, {
          method: 'POST',
          headers: {
            'content-type': 'application/json',
            'x-api-key': options.apiKey,
            'anthropic-version': version,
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
        const retryable = response.status === 408 || response.status === 429 || response.status >= 500;
        yield { type: 'error', message: `The provider answered HTTP ${response.status}`, retryable };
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
      const blocks = new Map<number, BlockCall>();
      let finished = false;

      for (;;) {
        const chunk = await reader.read();
        if (chunk.done) {
          break;
        }
        buffer += decoder.decode(chunk.value as Uint8Array, { stream: true });
        const { frames, rest } = splitSse(buffer);
        buffer = rest;

        for (const frame of frames) {
          const parsed = parseFrameJson(frame) as
            | {
                type?: string;
                index?: number;
                message?: { usage?: { input_tokens?: number; output_tokens?: number }; stop_reason?: string };
                content_block?: { type?: string; id?: string; name?: string };
                delta?: { type?: string; text?: string; partial_json?: string; stop_reason?: string };
                usage?: { output_tokens?: number };
              }
            | undefined;
          if (parsed === undefined) {
            yield { type: 'error', message: `Unreadable frame: ${frame.data.slice(0, 200)}`, retryable: false };
            continue;
          }

          if (parsed.type === 'content_block_start' && parsed.content_block?.type === 'tool_use') {
            blocks.set(parsed.index ?? 0, {
              id: parsed.content_block.id ?? `call_${parsed.index ?? 0}`,
              name: parsed.content_block.name ?? '',
              argumentsJson: '',
            });
            continue;
          }
          if (parsed.type === 'content_block_delta') {
            const block = blocks.get(parsed.index ?? 0);
            if (parsed.delta?.type === 'text_delta' && typeof parsed.delta.text === 'string') {
              if (parsed.delta.text.length > 0) {
                yield { type: 'text', delta: parsed.delta.text };
              }
            } else if (parsed.delta?.type === 'input_json_delta' && block !== undefined) {
              block.argumentsJson += parsed.delta.partial_json ?? '';
            }
            continue;
          }
          if (parsed.type === 'content_block_stop') {
            const block = blocks.get(parsed.index ?? 0);
            if (block !== undefined) {
              const call: ToolCall = {
                id: block.id,
                name: block.name,
                args: block.argumentsJson.trim() === '' ? {} : safeJson(block.argumentsJson),
              };
              blocks.delete(parsed.index ?? 0);
              yield { type: 'toolCall', call };
            }
            continue;
          }
          if (parsed.type === 'message_start' && parsed.message?.usage !== undefined) {
            yield {
              type: 'usage',
              inputTokens: parsed.message.usage.input_tokens ?? 0,
              outputTokens: parsed.message.usage.output_tokens ?? 0,
            };
            continue;
          }
          if (parsed.type === 'message_delta') {
            if (parsed.usage?.output_tokens !== undefined) {
              yield { type: 'usage', inputTokens: 0, outputTokens: parsed.usage.output_tokens };
            }
            if (parsed.delta?.stop_reason !== undefined) {
              finished = true;
              yield { type: 'done', reason: stopReason(parsed.delta.stop_reason) };
            }
            continue;
          }
          if (parsed.type === 'error' || frame.event === 'error') {
            yield { type: 'error', message: frame.data.slice(0, 200), retryable: true };
          }
        }
      }

      if (!finished) {
        yield { type: 'done', reason: blocks.size > 0 ? 'tool' : 'stop' };
      }
    },
  };
}

/**
 * Parse tool arguments, falling back to an empty object.
 * @param json argument text
 * @returns parsed arguments
 */
function safeJson(json: string): unknown {
  try {
    return JSON.parse(json) as unknown;
  } catch {
    return {};
  }
}
