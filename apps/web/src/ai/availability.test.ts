import { describe, expect, it } from 'vitest';
import { checkAvailability } from './availability';

/**
 * P7-8: the assistant is off with a reason when it cannot work, and the reason names what is
 * missing rather than blaming the user.
 */

describe('availability', () => {
  it('is off when no provider is configured, and does not ask for a key', () => {
    const availability = checkAvailability({ hasKey: false, online: true });
    expect(availability.available).toBe(false);
    expect(availability.reason).toBe('no-provider');
    expect(availability.message).not.toMatch(/API key/);
  });

  it('is off without a key and says everything else works', () => {
    const availability = checkAvailability({ providerId: 'openai', hasKey: false, online: true });
    expect(availability.reason).toBe('no-key');
    expect(availability.message).toMatch(/Everything else works/);
  });

  it('is off when offline even with a key', () => {
    const availability = checkAvailability({ providerId: 'openai', hasKey: true, online: false });
    expect(availability.reason).toBe('offline');
  });

  it('is on when a provider, a key and a connection are all present', () => {
    const availability = checkAvailability({ providerId: 'openai', hasKey: true, online: true });
    expect(availability.available).toBe(true);
    expect(availability.reason).toBeUndefined();
  });

  it('treats an empty provider id as none', () => {
    expect(checkAvailability({ providerId: '', hasKey: true, online: true }).reason).toBe('no-provider');
  });
});
