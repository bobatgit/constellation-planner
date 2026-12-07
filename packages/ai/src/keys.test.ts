import { describe, expect, it } from 'vitest';
import { createKeyStore, REMEMBER_WARNING, type KeyStorage } from './keys';

/**
 * W7.3: a key is in memory for the session, and on the device only when the user says so. The
 * storage is a fake, so every write is visible to the test.
 */

function fakeStorage(): KeyStorage & { written: Array<[string, string]>; erased: string[] } {
  const values = new Map<string, string>();
  const written: Array<[string, string]> = [];
  const erased: string[] = [];
  return {
    written,
    erased,
    read: (provider) => values.get(provider),
    write: (provider, key) => {
      values.set(provider, key);
      written.push([provider, key]);
    },
    erase: (provider) => {
      values.delete(provider);
      erased.push(provider);
    },
  };
}

describe('memory-only keys', () => {
  it('answers from memory within the session', () => {
    const store = createKeyStore();
    store.set('openai', 'sk-test');
    expect(store.get('openai')).toBe('sk-test');
  });

  it('writes nowhere without storage', () => {
    const store = createKeyStore();
    store.set('openai', 'sk-test');
    expect(store.isRemembered('openai')).toBe(false);
  });

  it('refuses to remember when the build cannot', () => {
    const store = createKeyStore();
    expect(() => store.set('openai', 'sk-test', true)).toThrow(/cannot remember/);
  });

  it('forgets in memory', () => {
    const store = createKeyStore();
    store.set('openai', 'sk-test');
    store.forget('openai');
    expect(store.get('openai')).toBeUndefined();
  });
});

describe('remembering a key', () => {
  it('writes only when asked', () => {
    const storage = fakeStorage();
    const store = createKeyStore(storage);
    store.set('openai', 'sk-test');
    expect(storage.written).toEqual([]);
    expect(store.isRemembered('openai')).toBe(false);
  });

  it('writes when asked and reads it back', () => {
    const storage = fakeStorage();
    const store = createKeyStore(storage);
    store.set('openai', 'sk-test', true);
    expect(storage.written).toEqual([['openai', 'sk-test']]);
    expect(store.isRemembered('openai')).toBe(true);
    expect(store.get('openai')).toBe('sk-test');
  });

  it('erases a remembered key when the next one is not remembered', () => {
    const storage = fakeStorage();
    const store = createKeyStore(storage);
    store.set('openai', 'first', true);
    store.set('openai', 'second');
    expect(storage.erased).toContain('openai');
    expect(store.isRemembered('openai')).toBe(false);
    expect(store.get('openai')).toBe('second');
  });

  it('erases on forget', () => {
    const storage = fakeStorage();
    const store = createKeyStore(storage);
    store.set('openai', 'sk-test', true);
    store.forget('openai');
    expect(storage.erased).toContain('openai');
    expect(store.get('openai')).toBeUndefined();
  });

  it('clears everything when the key is set to blank', () => {
    const storage = fakeStorage();
    const store = createKeyStore(storage);
    store.set('openai', 'sk-test', true);
    store.set('openai', '   ');
    expect(store.get('openai')).toBeUndefined();
    expect(store.isRemembered('openai')).toBe(false);
  });
});

describe('the warning', () => {
  it('says what remembering means', () => {
    expect(REMEMBER_WARNING).toMatch(/browser profile/i);
  });
});

describe('state survives a reload', () => {
  it('reports a remembered key after a fresh store is built over the same storage', () => {
    const storage = fakeStorage();
    createKeyStore(storage).set('openai', 'sk-test', true);
    const afterReload = createKeyStore(storage);
    expect(afterReload.isRemembered('openai')).toBe(true);
    expect(afterReload.get('openai')).toBe('sk-test');
  });

  it('erases a key remembered before a reload when the next one is not remembered', () => {
    const storage = fakeStorage();
    createKeyStore(storage).set('openai', 'first', true);
    const afterReload = createKeyStore(storage);
    afterReload.set('openai', 'second');
    expect(storage.erased).toContain('openai');
    expect(afterReload.isRemembered('openai')).toBe(false);
  });
});
