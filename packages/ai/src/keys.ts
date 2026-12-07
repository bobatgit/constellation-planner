/**
 * Provider keys, PRD section 8.1, work package W7.3.
 *
 * A key lives in memory for the session. Remembering it on the device is opt-in, and the caller is
 * expected to show the warning that comes with it; nothing is written anywhere unless that choice is
 * made. The storage is injected so the policy is testable, and so a later version can put the key in
 * the OS keychain without touching this module.
 */

/** Somewhere a remembered key can live. */
export interface KeyStorage {
  /** Read the stored key for a provider. */
  read: (provider: string) => string | undefined;
  /** Remember a key. */
  write: (provider: string, key: string) => void;
  /** Forget it. */
  erase: (provider: string) => void;
}

/** The warning a caller must show before remembering a key. */
export const REMEMBER_WARNING =
  'Remembering a key on this device stores it in this browser. Anyone who can use this browser profile can use the key.';

/** What the store offers. */
export interface KeyStore {
  /** The key for a provider, from memory or from storage. */
  get: (provider: string) => string | undefined;
  /**
   * Set the session key.
   * @param provider provider id
   * @param key the key
   * @param remember true to also store it on the device
   */
  set: (provider: string, key: string, remember?: boolean) => void;
  /** Forget the key, in memory and on the device. */
  forget: (provider: string) => void;
  /** Whether a key is remembered on the device. */
  isRemembered: (provider: string) => boolean;
}

/**
 * Create a key store.
 *
 * Without storage, the store is memory-only: the key disappears when the page does. With storage, a
 * key is remembered only when `set` is told to, so a caller cannot remember one by accident.
 * @param storage optional device storage
 * @returns the store
 */
export function createKeyStore(storage?: KeyStorage): KeyStore {
  const memory = new Map<string, string>();
  // Whether a key is remembered is read from storage rather than kept beside it: a set that lives in
  // memory is empty after a reload, and the erasure rule would then leave a stored key behind.
  const isStored = (provider: string): boolean => storage?.read(provider) !== undefined;

  return {
    get: (provider) => memory.get(provider) ?? storage?.read(provider),
    set: (provider, key, shouldRemember = false) => {
      if (key.trim() === '') {
        memory.delete(provider);
        storage?.erase(provider);
        return;
      }
      memory.set(provider, key);
      if (shouldRemember) {
        if (storage === undefined) {
          throw new Error('This build cannot remember a key on the device');
        }
        storage.write(provider, key);
        return;
      }
      // Choosing not to remember also removes a previously remembered key, including one stored
      // before this page loaded: the setting is a statement about this key, not the one it replaced.
      if (isStored(provider)) {
        storage?.erase(provider);
      }
    },
    forget: (provider) => {
      memory.delete(provider);
      storage?.erase(provider);
    },
    isRemembered: (provider) => isStored(provider),
  };
}
