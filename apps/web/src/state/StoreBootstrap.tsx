import { useEffect, useState } from 'react';
import type { StoreApi } from 'zustand';
import { indexedDbAdapter } from './persist';
import { ProjectProvider } from './provider';
import { createProjectStore, restoreProject, type ProjectState } from './store';

/** Test hook so Playwright can read the document the way the UI does. */
declare global {
  interface Window {
    __cpStore?: StoreApi<ProjectState>;
  }
}

/**
 * App bootstrap: build the store, restore the last autosaved project, and hand
 * the store to the tree. A restore failure is reported, never swallowed.
 * @param props children to render inside the provider
 * @returns the provider with a live store
 */
export function StoreBootstrap({ children }: { children: React.ReactNode }) {
  const [store] = useState(() => createProjectStore({ persist: indexedDbAdapter() }));
  window.__cpStore = store;

  useEffect(() => {
    let cancelled = false;
    restoreProject(indexedDbAdapter())
      .then((project) => {
        if (!cancelled && project !== undefined) {
          store.getState().replace(project);
        }
      })
      .catch((error: unknown) => {
        console.error('Autosave restore failed', error);
      });
    // A reload must not lose the last edit, so a pending save is flushed when
    // the page goes away.
    const flush = (): void => {
      void store.getState().flush();
    };
    globalThis.addEventListener('pagehide', flush);
    return () => {
      cancelled = true;
      globalThis.removeEventListener('pagehide', flush);
    };
  }, [store]);

  return <ProjectProvider store={store}>{children}</ProjectProvider>;
}
