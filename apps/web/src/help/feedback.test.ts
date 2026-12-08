import { describe, expect, it } from 'vitest';
import { feedbackUrl } from './feedback';

/**
 * P9-4's source of issues: a feedback link that carries the version and the browser, opens the user's own browser, and
 * sends nothing by itself.
 */

const base = { repository: 'owner/name', version: '1.0.0', browser: 'Chromium 140' };

describe('the feedback link', () => {
  it('points at the repository issue form', () => {
    expect(feedbackUrl(base)).toMatch(/^https:\/\/github\.com\/owner\/name\/issues\/new\?/);
  });

  it('carries the version and the browser in the body', () => {
    const url = new URL(feedbackUrl(base));
    expect(url.searchParams.get('body')).toContain('Version: 1.0.0');
    expect(url.searchParams.get('body')).toContain('Browser: Chromium 140');
  });

  it('puts the user’s own words first when they have typed some', () => {
    const url = new URL(feedbackUrl({ ...base, problem: 'The export dialog closed itself' }));
    expect(url.searchParams.get('body')?.startsWith('The export dialog closed itself')).toBe(true);
    expect(url.searchParams.get('title')).toBe('Feedback: The export dialog closed itself');
  });

  it('asks for a description when the user has typed nothing', () => {
    const url = new URL(feedbackUrl(base));
    expect(url.searchParams.get('body')).toContain('Describe what happened');
  });

  it('keeps the title to one short line', () => {
    const long = 'a'.repeat(200);
    const url = new URL(feedbackUrl({ ...base, problem: `${long}\nsecond line` }));
    const title = url.searchParams.get('title') ?? '';
    expect(title.length).toBeLessThanOrEqual(90);
    expect(title).not.toContain('\n');
  });

  it('tags the issue as feedback', () => {
    expect(new URL(feedbackUrl(base)).searchParams.get('labels')).toBe('feedback');
  });
});
