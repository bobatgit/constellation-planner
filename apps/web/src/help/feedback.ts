/**
 * The feedback link, PRD section 9.4.
 *
 * A feedback button opens a pre-filled issue rather than a blank page, because a report that arrives with the version,
 * the browser and the page it came from is a report somebody can act on. Nothing is sent automatically: the link opens
 * the user's own browser at a new issue, and they decide whether to submit it.
 */

/** What a feedback link carries. */
export interface FeedbackContext {
  /** Repository in `owner/name` form. */
  repository: string;
  /** Application version. */
  version: string;
  /** Browser identification, as the browser reports it. */
  browser: string;
  /** The problem, when the user has already typed one. */
  problem?: string;
}

/**
 * Build the issue URL.
 *
 * The title names the version so a triage pass can sort by release, and the body carries the environment the report
 * came from. A user-supplied problem is placed above the environment block, because that is what they wrote.
 * @param context what the link carries
 * @returns an https URL for a new issue
 */
export function feedbackUrl(context: FeedbackContext): string {
  const title = `Feedback: ${context.problem === undefined ? 'a problem in the planner' : firstLine(context.problem)}`;
  const body = [
    context.problem ?? 'Describe what happened, and what you expected instead.',
    '',
    '---',
    `Version: ${context.version}`,
    `Browser: ${context.browser}`,
    'Reported from the in-app feedback button.',
  ].join('\n');
  const query = new URLSearchParams({ title, body, labels: 'feedback' });
  return `https://github.com/${context.repository}/issues/new?${query.toString()}`;
}

/**
 * The first line of a problem statement, trimmed for a title.
 * @param text the statement
 * @returns its first line, at most eighty characters
 */
function firstLine(text: string): string {
  const line = text.split('\n')[0]?.trim() ?? '';
  return line.length > 80 ? `${line.slice(0, 77)}…` : line;
}
