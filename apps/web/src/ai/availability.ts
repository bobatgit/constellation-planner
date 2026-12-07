/**
 * Whether the assistant can be used, PRD section 8.1, work package W7.8, gate P7-8.
 *
 * The assistant is the only feature that needs a key and a network. When either is missing it says
 * why and steps aside, and every other feature carries on: a planner that cannot size a
 * constellation without a language model would be a planner with a dependency it does not need.
 */

/** Why the assistant is unavailable. */
export type AiUnavailableReason = 'no-provider' | 'no-key' | 'offline';

/** What the panel needs to know. */
export interface AiAvailability {
  /** True when a request could be made now. */
  available: boolean;
  /** Why not, when it is not. */
  reason?: AiUnavailableReason;
  /** The sentence the panel shows. */
  message: string;
}

/** What the check looks at. */
export interface AiAvailabilityInput {
  /** Provider id chosen by the user, or undefined when none is configured. */
  providerId?: string;
  /** Whether a key is held for it. */
  hasKey: boolean;
  /** Whether the browser believes it is online. */
  online: boolean;
}

/** Messages, one per reason. */
const MESSAGES: Record<AiUnavailableReason, string> = {
  'no-provider': 'The assistant is off: no AI provider is configured for this build.',
  'no-key': 'The assistant is off: add your own API key to use it. Everything else works without one.',
  offline: 'The assistant is off: it needs a connection, and this browser is offline.',
};

/**
 * Decide whether the assistant is available.
 *
 * The order matters: a build with no provider is not asking for a key, so the missing provider is
 * reported first rather than inviting a key that has nowhere to go.
 * @param input what the check looks at
 * @returns availability and the reason
 */
export function checkAvailability(input: AiAvailabilityInput): AiAvailability {
  if (input.providerId === undefined || input.providerId === '') {
    return { available: false, reason: 'no-provider', message: MESSAGES['no-provider'] };
  }
  if (!input.hasKey) {
    return { available: false, reason: 'no-key', message: MESSAGES['no-key'] };
  }
  if (!input.online) {
    return { available: false, reason: 'offline', message: MESSAGES.offline };
  }
  return { available: true, message: 'The assistant is ready.' };
}
