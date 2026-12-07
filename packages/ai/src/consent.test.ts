import { describe, expect, it } from 'vitest';
import { consentCovers, NO_CONSENT, requiresConsent, shareSummary, type ShareRequest } from './consent';

/**
 * W7.7: the dialog's content is generated from the request, so it cannot say less than is sent, and
 * consent is scoped to what the user actually allowed.
 */

const request: ShareRequest = {
  providerLabel: 'Anthropic',
  model: 'claude-test',
  fields: ['orbit.altitudeKm', 'coverage.nInView'],
  bytes: 1_240,
  includesImportedText: false,
  includesTargets: true,
};

describe('the share summary', () => {
  it('names the destination, the fields and the size', () => {
    const lines = shareSummary(request);
    expect(lines.find((line) => line.label === 'Sent to')?.value).toBe('Anthropic (claude-test)');
    expect(lines.find((line) => line.label === 'Fields')?.value).toBe('orbit.altitudeKm, coverage.nInView');
    expect(lines.find((line) => line.label === 'Size')?.value).toBe('1240 bytes');
  });

  it('says when targets are included', () => {
    expect(shareSummary(request).map((line) => line.label)).toContain('Your targets');
  });

  it('says when imported text is included, and how it is treated', () => {
    const lines = shareSummary({ ...request, includesImportedText: true });
    const imported = lines.find((line) => line.label === 'Imported text');
    expect(imported?.value).toMatch(/never as instructions/);
  });

  it('says "none" rather than an empty list', () => {
    const lines = shareSummary({ ...request, fields: [] });
    expect(lines.find((line) => line.label === 'Fields')?.value).toBe('none');
  });
});

describe('when consent is needed', () => {
  it('is needed when the user’s own data is included', () => {
    expect(requiresConsent(request)).toBe(true);
    expect(requiresConsent({ ...request, includesTargets: false })).toBe(true);
  });

  it('is not needed for a request carrying nothing of the user’s', () => {
    expect(
      requiresConsent({ ...request, fields: [], includesTargets: false, includesImportedText: false }),
    ).toBe(false);
  });
});

describe('what a consent covers', () => {
  it('covers nothing by default', () => {
    expect(consentCovers(NO_CONSENT, request)).toBe(false);
  });

  it('needs the provider and the target permission together', () => {
    expect(consentCovers({ providers: ['Anthropic'], importedText: false, targets: false }, request)).toBe(false);
    expect(consentCovers({ providers: ['Anthropic'], importedText: false, targets: true }, request)).toBe(true);
  });

  it('does not cover imported text without that permission', () => {
    const withImport = { ...request, includesImportedText: true };
    expect(consentCovers({ providers: ['Anthropic'], importedText: false, targets: true }, withImport)).toBe(false);
    expect(consentCovers({ providers: ['Anthropic'], importedText: true, targets: true }, withImport)).toBe(true);
  });

  it('does not cover another provider', () => {
    expect(consentCovers({ providers: ['OpenAI'], importedText: true, targets: true }, request)).toBe(false);
  });
});
