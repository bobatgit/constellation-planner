import type { Project } from '@cp/schema';

/**
 * Autosave storage, PRD section 11: the working project lives in IndexedDB and
 * survives a crash or reload.
 *
 * The adapter is an interface so the store can be tested without a browser and
 * so a future desktop shell can swap the implementation.
 */

/** One storage backend. */
export interface PersistAdapter {
  save: (project: Project) => Promise<void>;
  load: () => Promise<Project | undefined>;
  clear: () => Promise<void>;
}

/** Storage that keeps one project in memory. Used by tests. */
export function memoryAdapter(initial?: Project): PersistAdapter {
  let current = initial;
  return {
    save: (project) => {
      current = project;
      return Promise.resolve();
    },
    load: () => Promise.resolve(current),
    clear: () => {
      current = undefined;
      return Promise.resolve();
    },
  };
}

const DB_NAME = 'constellation-planner';
const STORE_NAME = 'projects';
const KEY = 'current';

/**
 * Open the database, failing loudly with the database name.
 * @returns the open database
 */
function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => {
      const database = request.result;
      if (!database.objectStoreNames.contains(STORE_NAME)) {
        database.createObjectStore(STORE_NAME);
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () =>
      reject(new Error(`Autosave database "${DB_NAME}" could not be opened: ${String(request.error?.message)}`));
  });
}

/**
 * Run one transaction against the object store.
 * @param mode read or write
 * @param run work to run with the store
 * @returns the work result
 */
async function withStore<T>(mode: IDBTransactionMode, run: (store: IDBObjectStore) => IDBRequest): Promise<T> {
  const database = await openDatabase();
  try {
    return await new Promise<T>((resolve, reject) => {
      const transaction = database.transaction(STORE_NAME, mode);
      const request = run(transaction.objectStore(STORE_NAME));
      request.onsuccess = () => resolve(request.result as T);
      request.onerror = () =>
        reject(new Error(`Autosave request failed in "${DB_NAME}": ${String(request.error?.message)}`));
    });
  } finally {
    database.close();
  }
}

/** IndexedDB adapter used by the browser app. */
export function indexedDbAdapter(): PersistAdapter {
  return {
    save: async (project) => {
      await withStore('readwrite', (store) => store.put(project, KEY));
    },
    load: () => withStore<Project | undefined>('readonly', (store) => store.get(KEY)),
    clear: async () => {
      await withStore('readwrite', (store) => store.delete(KEY));
    },
  };
}
