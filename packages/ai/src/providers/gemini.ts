/**
 * Google Gemini adapter, PRD section 8.1, work package W7.1, decision D49.
 *
 * Gemini puts the model in the URL, sends function calls as content parts rather than tool-call
 * deltas, and returns usage in every frame. The translation into the shared union is the whole job;
 * nothing here knows what the application does with the answer.
 */

import { parseFrameJson, splitSse } from '../sse';
import type { ChatEvent, ChatMessage, LlmProvider, ModelInfo, ToolCall } from '../types';

/** What the adapter needs. */
export interface GeminiOptions {
  /** Provider id, normally `gemini`. */
  id: string;
  /** Human label. */
  label: string;
  /** Base URL, normally `https://generativelanguage.googleapis.com/v1beta`. */
  baseUrl: string;
  /** API key, sent as `x-goog-api-key`. */
  apiKey: string;
  /** Fetch to use; injected so tests need no network. */
  fetchImpl?: typeof fetch;
  /** Context window to advertise. */
  maxContext?: number;
}

/**
 * Split the transcript into a system instruction and contents.
 *
 * Gemini has no system role in the contents list, so a system message becomes a separate
 * instruction, and tool results become function responses in a user turn, which is where the API
 * expects them.
 * @param messages the transcript
 * @returns the system instruction and the contents
 */
export function toGeminiContents(messages: readonly ChatMessage[]): {
  systemInstruction?: { parts: Array<{ text: string }> };
  contents: Array<Record<string, unknown>>;
} {
  const systemParts: string[] = [];
  const contents: Array<Record<string, unknown>> = [];
  for (const message of messages) {
    if (message.role === 'system') {
      systemParts.push(message.content);
      continue;
    }
    if (message.role === 'tool') {
      contents.push({
        role: 'user',
        parts: [
          {
            // Gemini matches a function response by the declared function name; the call id means
            // nothing to it, so the name travels with the transcript and the id is only a fallback.
            functionResponse: { name: message.toolName ?? message.toolCallId ?? '', response: { content: message.content } },
          },
        ],
      });
      continue;
    }
    if (message.role === 'assistant' && message.toolCalls !== undefined && message.toolCalls.length > 0) {
      contents.push({
        role: 'model',
        parts: message.toolCalls.map((call) => ({ functionCall: { name: call.name, args: call.args ?? {} } })),
      });
      continue;
    }
    contents.push({ role: message.role === 'assistant' ? 'model' : 'user', parts: [{ text: message.content }] });
  }
  return systemParts.length === 0
    ? { contents }
    : { systemInstruction: { parts: systemParts.map((text) => ({ text })) }, contents };
}

/**
 * Create the adapter.
 * @param options endpoint, key and fetch
 * @returns the provider
 */
export function createGeminiProvider(options: GeminiOptions): LlmProvider {
  const fetchImpl = options.fetchImpl ?? fetch;
  const base = options.baseUrl.replace(/\/$/, '');

  return {
    id: options.id,
    label: options.label,
    capabilities: { tools: true, streaming: true, jsonSchema: true, maxContext: options.maxContext ?? 1_000_000 },

    async listModels(): Promise<ModelInfo[]> {
      const response = await fetchImpl(`${base}/models`, { headers: { 'x-goog-api-key': options.apiKey } });
      if (!response.ok) {
        throw new Error(`Listing models failed: HTTP ${response.status}`);
      }
      const body = (await response.json()) as { models?: Array<{ name?: string; displayName?: string }> };
      return (body.models ?? [])
        .filter((entry): entry is { name: string; displayName?: string } => typeof entry.name === 'string')
        .map((entry) => ({ id: entry.name.replace(/^models\//, ''), label: entry.displayName ?? entry.name }));
    },

    async *chat(req, signal): AsyncIterable<ChatEvent> {
      const { systemInstruction, contents } = toGeminiContents(req.messages);
      const body: Record<string, unknown> = { contents };
      if (systemInstruction !== undefined) {
        body['systemInstruction'] = systemInstruction;
      }
      if (req.tools !== undefined) {
        body['tools'] = [
          {
            functionDeclarations: req.tools.map((tool) => ({
              name: tool.name,
              description: tool.description,
              parameters: tool.parameters,
            })),
          },
        ];
      }
      const generationConfig: Record<string, unknown> = {};
      if (req.temperature !== undefined) {
        generationConfig['temperature'] = req.temperature;
      }
      if (req.maxTokens !== undefined) {
        generationConfig['maxOutputTokens'] = req.maxTokens;
      }
      if (req.responseSchema !== undefined) {
        generationConfig['responseMimeType'] = 'application/json';
        generationConfig['responseSchema'] = req.responseSchema;
      }
      if (Object.keys(generationConfig).length > 0) {
        body['generationConfig'] = generationConfig;
      }

      let response: Response;
      try {
        response = await fetchImpl(`${base}/models/${encodeURIComponent(req.model)}:streamGenerateContent?alt=sse`, {
          method: 'POST',
          headers: { 'content-type': 'application/json', 'x-goog-api-key': options.apiKey },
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
      let finished = false;
      let sawFunctionCall = false;
      // A local counter rather than a clock: a call id has to be unique within the stream, and an
      // ambient time source would make the adapter's output depend on when it ran.
      let callIndex = 0;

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
                candidates?: Array<{
                  content?: { parts?: Array<{ text?: string; functionCall?: { name?: string; args?: unknown } }> };
                  finishReason?: string;
                }>;
                usageMetadata?: { promptTokenCount?: number; candidatesTokenCount?: number };
              }
            | undefined;
          if (parsed === undefined) {
            yield { type: 'error', message: `Unreadable frame: ${frame.data.slice(0, 200)}`, retryable: false };
            continue;
          }
          for (const candidate of parsed.candidates ?? []) {
            for (const part of candidate.content?.parts ?? []) {
              if (typeof part.text === 'string' && part.text.length > 0) {
                yield { type: 'text', delta: part.text };
              }
              if (part.functionCall !== undefined && part.functionCall.name !== undefined) {
                sawFunctionCall = true;
                const call: ToolCall = {
                  id: `gemini-${part.functionCall.name}-${callIndex}`,
                  name: part.functionCall.name,
                  args: part.functionCall.args ?? {},
                };
                callIndex += 1;
                yield { type: 'toolCall', call };
              }
            }
            if (candidate.finishReason === 'MAX_TOKENS') {
              finished = true;
              yield { type: 'done', reason: 'length' };
            } else if (candidate.finishReason === 'STOP') {
              finished = true;
              yield { type: 'done', reason: sawFunctionCall ? 'tool' : 'stop' };
            }
          }
          if (parsed.usageMetadata !== undefined) {
            yield {
              type: 'usage',
              inputTokens: parsed.usageMetadata.promptTokenCount ?? 0,
              outputTokens: parsed.usageMetadata.candidatesTokenCount ?? 0,
            };
          }
        }
      }

      if (!finished) {
        yield { type: 'done', reason: sawFunctionCall ? 'tool' : 'stop' };
      }
    },
  };
}
