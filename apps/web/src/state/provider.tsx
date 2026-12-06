import type { Project, Target } from '@cp/schema';
import { createContext, useContext, type ReactNode } from 'react';
import { useStore, type StoreApi } from 'zustand';
import type { ProjectState } from './store';

/**
 * React access to the project store.
 *
 * The store itself is created outside React so a later worker or test can drive
 * it directly, and so a remount cannot silently reset the project.
 */

const StoreContext = createContext<StoreApi<ProjectState> | undefined>(undefined);

/** Props for the provider. */
export interface ProjectProviderProps {
  store: StoreApi<ProjectState>;
  children: ReactNode;
}

/**
 * Provide the project store to the tree.
 * @returns the provider
 */
export function ProjectProvider({ store, children }: ProjectProviderProps) {
  return <StoreContext.Provider value={store}>{children}</StoreContext.Provider>;
}

/**
 * The store itself, for code that must read the latest document synchronously.
 * @returns the store
 */
export function useProjectApi(): StoreApi<ProjectState> {
  const store = useContext(StoreContext);
  if (store === undefined) {
    throw new Error('useProjectApi must be used inside ProjectProvider');
  }
  return store;
}

/**
 * Read one slice of the project store.
 * @param selector slice selector
 * @returns the selected value
 */
export function useProject<T>(selector: (state: ProjectState) => T): T {
  const store = useContext(StoreContext);
  if (store === undefined) {
    throw new Error('useProject must be used inside ProjectProvider');
  }
  return useStore(store, selector);
}

/**
 * Turn a drawing change into one undoable store update.
 * @param state current state accessor
 * @param diff additions, updates and removals
 * @returns nothing
 */
export function applyTargetDiff(
  state: Pick<ProjectState, 'update'>,
  diff: { added: Target[]; updated: Target[]; removed: string[] },
): void {
  if (diff.added.length === 0 && diff.updated.length === 0 && diff.removed.length === 0) {
    return;
  }
  state.update((draft: Project) => {
    const removed = new Set(diff.removed);
    draft.inputs.targets = draft.inputs.targets.filter((target) => !removed.has(target.id));
    for (const update of diff.updated) {
      const index = draft.inputs.targets.findIndex((target) => target.id === update.id);
      if (index >= 0) {
        draft.inputs.targets[index] = update;
      }
    }
    draft.inputs.targets.push(...diff.added);
  });
}
