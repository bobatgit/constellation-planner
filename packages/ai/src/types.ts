/**
 * Provider types, PRD section 8.1, work package W7.1, decision D49.
 *
 * The interface is the PRD's, verbatim: adapters translate and hold no policy. The event union
 * is the one shape every adapter emits, so the contract suite and the application see the same
 * thing whoever is behind it.
 */

/** A model a provider offers. */
export interface ModelInfo {
  /** Provider-local id, used in the request. */
  id: string;
  /** Human name for the picker. */
  label: string;
  /** Context window in tokens, when the provider reports one. */
  contextWindow?: number;
}

/** A tool the model may call. */
export interface ToolDefinition {
  /** Function name, matched with the tool layer. */
  name: string;
  /** What it does, in language the model reads. */
  description: string;
  /** JSON schema of its arguments. */
  parameters: Record<string, unknown>;
}

/** One tool call the model asked for. */
export interface ToolCall {
  /** Provider or generated id, echoed back with the result. */
  id: string;
  /** Tool name. */
  name: string;
  /** Arguments as parsed JSON, not as a string. */
  args: unknown;
}

/** One message in the transcript. */
export interface ChatMessage {
  /** Who said it. */
  role: 'system' | 'user' | 'assistant' | 'tool';
  /** Text content; empty for a call without commentary. */
  content: string;
  /** Tool calls an assistant message asked for. */
  toolCalls?: ToolCall[];
  /** For a tool message, the call it answers. */
  toolCallId?: string;
  /** For a tool message, the function that was called; Gemini needs the name, not the id. */
  toolName?: string;
}

/** One request. */
export interface ChatRequest {
  /** Model id. */
  model: string;
  /** The transcript so far. */
  messages: ChatMessage[];
  /** Tools offered, when the role has any. */
  tools?: ToolDefinition[];
  /** Sampling temperature, when the role sets one. */
  temperature?: number;
  /** Output cap in tokens. */
  maxTokens?: number;
  /** JSON schema the reply must satisfy, for providers without tool calling. */
  responseSchema?: Record<string, unknown>;
}

/** How a generation ended. */
export type ChatStopReason = 'stop' | 'length' | 'tool' | 'error';

/** Everything an adapter may emit, D49. */
export type ChatEvent =
  | { type: 'text'; delta: string }
  | { type: 'toolCall'; call: ToolCall }
  | { type: 'toolResult'; callId: string; content: string }
  | { type: 'usage'; inputTokens: number; outputTokens: number }
  | { type: 'error'; message: string; retryable: boolean }
  | { type: 'done'; reason: ChatStopReason };

/** What a provider must implement, exactly as PRD 8.1 states it. */
export interface LlmProvider {
  /** Stable id, for the relay path and the record. */
  id: string;
  /** Human label. */
  label: string;
  /** What it can do, so the app can choose a fallback rather than guess. */
  capabilities: { tools: boolean; streaming: boolean; jsonSchema: boolean; maxContext: number };
  /** Models it offers. */
  listModels(): Promise<ModelInfo[]>;
  /** One generation, streamed. */
  chat(req: ChatRequest, signal: AbortSignal): AsyncIterable<ChatEvent>;
}
