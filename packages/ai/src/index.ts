/**
 * The AI package, PRD section 8.1, phase 7.
 *
 * The provider interface is the PRD's, verbatim (D49): adapters translate, and the event union
 * is the one shape every provider emits. Nothing here holds policy — retries, rate limits and
 * tool execution belong to the relay and the app.
 */

export type {
  ChatEvent,
  ChatMessage,
  ChatRequest,
  ChatStopReason,
  LlmProvider,
  ModelInfo,
  ToolCall,
  ToolDefinition,
} from './types';
export { isDoneFrame, parseFrameJson, splitSse, type SseFrame } from './sse';
export { assistantToolMessage, createOpenAiProvider, type OpenAiOptions } from './providers/openai';
export { createAnthropicProvider, toAnthropicMessages, type AnthropicOptions } from './providers/anthropic';
export { createGeminiProvider, toGeminiContents, type GeminiOptions } from './providers/gemini';
export {
  TOOL_DEFINITIONS,
  effectOf,
  runTool,
  type ToolContext,
  type ToolEffect,
  type ToolName,
  type ToolResult,
} from './tools';
export {
  checkProvenance,
  withinOnePercent,
  type Claim,
  type Dimension,
  type EngineField,
  type ProvenanceReport,
} from './provenance';
export {
  asDataBlock,
  mayAct,
  scanForInjection,
  type DataBlock,
  type InjectionMatch,
  type InjectionScan,
} from './injection';
export {
  CHALLENGE_CATEGORIES,
  challengeCoverage,
  checkPatch,
  type ChallengeCategory,
  type ChallengeCoverage,
  type PatchCheck,
  type RoleId,
} from './roles';
export { createKeyStore, REMEMBER_WARNING, type KeyStorage, type KeyStore } from './keys';
export {
  consentCovers,
  NO_CONSENT,
  requiresConsent,
  shareSummary,
  type Consent,
  type ShareLine,
  type ShareRequest,
} from './consent';
export {
  readPath,
  scoreCase,
  scoreSuite,
  valueMatches,
  type CaseScore,
  type EvalCase,
  type SuiteScore,
} from './evals';
export { runRole, startMessages, toolsForRole, type RunningRole, type RunOptions, type RunResult, type Suggestion } from './run';
