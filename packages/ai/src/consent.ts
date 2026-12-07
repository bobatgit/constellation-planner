/**
 * Consent and sharing, PRD section 8.1, work package W7.7.
 *
 * Before anything leaves the browser, the user is told exactly what will be sent and to whom. The
 * summary is generated from the request itself, not written by the role prompts, so it cannot drift
 * from what is actually shared.
 */

/** What a request would send. */
export interface ShareRequest {
  /** Provider label the data goes to. */
  providerLabel: string;
  /** Model id. */
  model: string;
  /** Field paths included, in the order they appear. */
  fields: readonly string[];
  /** Rough size in bytes of the serialised payload. */
  bytes: number;
  /** True when the request includes imported text the user supplied. */
  includesImportedText: boolean;
  /** True when it includes the target list. */
  includesTargets: boolean;
}

/** One line of the summary. */
export interface ShareLine {
  /** What the line is about. */
  label: string;
  /** Its value, already formatted for a reader. */
  value: string;
}

/**
 * Build the summary shown before a request is sent.
 *
 * Every line comes from the request, so a caller cannot describe a smaller share than it sends.
 * @param request what would be sent
 * @returns the lines a consent dialog shows
 */
export function shareSummary(request: ShareRequest): ShareLine[] {
  const lines: ShareLine[] = [
    { label: 'Sent to', value: `${request.providerLabel} (${request.model})` },
    { label: 'Fields', value: request.fields.length === 0 ? 'none' : request.fields.join(', ') },
    { label: 'Size', value: `${Math.max(0, Math.round(request.bytes))} bytes` },
  ];
  if (request.includesTargets) {
    lines.push({ label: 'Your targets', value: 'included, including their names and coordinates' });
  }
  if (request.includesImportedText) {
    lines.push({ label: 'Imported text', value: 'included as data, never as instructions' });
  }
  return lines;
}

/**
 * Whether the request needs an explicit consent before it is sent.
 *
 * A request carrying nothing of the user's own needs none: asking every time would train a user to
 * click through the prompt that matters.
 * @param request what would be sent
 * @returns true when consent must be obtained first
 */
export function requiresConsent(request: ShareRequest): boolean {
  return request.includesImportedText || request.includesTargets || request.fields.length > 0;
}

/** Consent the user has given for this session. */
export interface Consent {
  /** Providers consented to. */
  providers: readonly string[];
  /** True when imported text may be included. */
  importedText: boolean;
  /** True when targets may be included. */
  targets: boolean;
}

/** An empty consent. */
export const NO_CONSENT: Consent = { providers: [], importedText: false, targets: false };

/**
 * Whether a consent covers a request.
 * @param consent what the user granted
 * @param request what would be sent
 * @returns true when the request is covered
 */
export function consentCovers(consent: Consent, request: ShareRequest): boolean {
  if (!consent.providers.includes(request.providerLabel)) {
    return false;
  }
  if (request.includesTargets && !consent.targets) {
    return false;
  }
  if (request.includesImportedText && !consent.importedText) {
    return false;
  }
  return true;
}
