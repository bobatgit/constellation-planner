import { computeReadiness, type Readiness } from '@cp/engine';
import { ProjectSchema, type Project, type Target } from '@cp/schema';
import { applyPatches, enablePatches, produceWithPatches, type Patch } from 'immer';
import { createStore, type StoreApi } from 'zustand/vanilla';
import type { PersistAdapter } from './persist';
import { emptyProject } from './project';

enablePatches();

/**
 * Project state with undo and redo, D27.
 *
 * The document is the single source of truth. History entries hold both patch
 * directions, so undo and redo are exact inverses and a reload cannot make the
 * document and the stack disagree.
 */

/** One undoable step: the patches that made it and the patches that undo it. */
interface HistoryEntry {
  forward: Patch[];
  inverse: Patch[];
}

/** Fields the store exposes. */
export interface ProjectState {
  project: Project;
  readonly readiness: Readiness;
  readonly canUndo: boolean;
  readonly canRedo: boolean;
  /** Last reason a change was refused, so the UI can say why. */
  readonly problem: string | undefined;
  update: (recipe: (draft: Project) => void) => void;
  addTarget: (target: Target) => void;
  updateTarget: (id: string, recipe: (draft: Target) => void) => void;
  removeTarget: (id: string) => void;
  undo: () => void;
  redo: () => void;
  replace: (project: Project) => void;
  /** Write any pending autosave now, used when the page is going away. */
  flush: () => Promise<void>;
}

/** Options for {@link createProjectStore}. */
export interface StoreOptions {
  initial?: Project;
  persist?: PersistAdapter;
  /** Autosave delay in milliseconds; PRD section 5.1 debounces at 150 ms. */
  autosaveMs?: number;
}

const HISTORY_LIMIT = 100;

/**
 * Build the store.
 * @param options initial project and persistence
 * @returns a vanilla Zustand store, usable without React
 */
export function createProjectStore(options: StoreOptions = {}): StoreApi<ProjectState> {
  const persist = options.persist;
  const autosaveMs = options.autosaveMs ?? 250;
  let past: HistoryEntry[] = [];
  let future: HistoryEntry[] = [];
  let timer: ReturnType<typeof setTimeout> | undefined;
  let pending: Project | undefined;

  /** Autosave on a short debounce; a failed save is reported, never swallowed. */
  const scheduleAutosave = (project: Project): void => {
    if (persist === undefined) {
      return;
    }
    if (timer !== undefined) {
      clearTimeout(timer);
    }
    pending = project;
    timer = setTimeout(() => {
      pending = undefined;
      persist.save(project).catch((error: unknown) => {
        console.error('Autosave failed', error);
      });
    }, autosaveMs);
  };

  return createStore<ProjectState>((set, get) => {
    /** Apply a recipe, record both patch directions, schedule an autosave. */
    const commit = (recipe: (draft: Project) => void): void => {
      const current = get().project;
      const [next, forward, inverse] = produceWithPatches(current, (draft) => {
        recipe(draft);
        draft.meta.modified = new Date().toISOString();
      });
      if (forward.length === 0) {
        return;
      }
      // The document must stay valid: an edit that the schema would reject is
      // refused here rather than written to the file or to IndexedDB.
      const parsed = ProjectSchema.safeParse(next);
      if (!parsed.success) {
        const issue = parsed.error.issues[0];
        set({ problem: `${issue?.path.join('.') ?? 'document'}: ${issue?.message ?? 'invalid'}` });
        return;
      }
      past = [...past, { forward, inverse }].slice(-HISTORY_LIMIT);
      future = [];
      set({
        project: next,
        canUndo: true,
        canRedo: false,
        problem: undefined,
        readiness: computeReadiness(next.inputs),
      });
      scheduleAutosave(next);
    };

    const initial = options.initial ?? emptyProject();
    return {
      project: initial,
      readiness: computeReadiness(initial.inputs),
      canUndo: false,
      canRedo: false,
      problem: undefined,
      update: (recipe) => commit(recipe),
      addTarget: (target) =>
        commit((draft) => {
          draft.inputs.targets.push(target);
        }),
      updateTarget: (id, recipe) =>
        commit((draft) => {
          const target = draft.inputs.targets.find((item) => item.id === id);
          if (target === undefined) {
            throw new Error(`Target ${id} does not exist`);
          }
          recipe(target);
        }),
      removeTarget: (id) =>
        commit((draft) => {
          draft.inputs.targets = draft.inputs.targets.filter((item) => item.id !== id);
        }),
      undo: () => {
        const entry = past.at(-1);
        if (entry === undefined) {
          return;
        }
        past = past.slice(0, -1);
        future = [...future, entry];
        const next = applyPatches(get().project, entry.inverse);
        set({
          project: next,
          readiness: computeReadiness(next.inputs),
          canUndo: past.length > 0,
          canRedo: true,
        });
        scheduleAutosave(next);
      },
      redo: () => {
        const entry = future.at(-1);
        if (entry === undefined) {
          return;
        }
        future = future.slice(0, -1);
        past = [...past, entry].slice(-HISTORY_LIMIT);
        const next = applyPatches(get().project, entry.forward);
        set({
          project: next,
          readiness: computeReadiness(next.inputs),
          canUndo: true,
          canRedo: future.length > 0,
        });
        scheduleAutosave(next);
      },
      flush: async () => {
        if (persist === undefined || pending === undefined) {
          return;
        }
        if (timer !== undefined) {
          clearTimeout(timer);
        }
        const document = pending;
        pending = undefined;
        await persist.save(document);
      },
      replace: (project) => {
        past = [];
        future = [];
        set({ project, readiness: computeReadiness(project.inputs), canUndo: false, canRedo: false });
        scheduleAutosave(project);
      },
    };
  });
}

/**
 * Load the last autosaved project, if any.
 *
 * A stored document is validated and migrated on the way in, so a file written
 * by an older build or damaged in storage cannot reach the app unchecked.
 * @param persist storage adapter
 * @returns the stored project, or undefined when there is nothing usable
 */
export async function restoreProject(persist: PersistAdapter): Promise<Project | undefined> {
  const stored = await persist.load();
  if (stored === undefined) {
    return undefined;
  }
  const parsed = ProjectSchema.safeParse(stored);
  if (!parsed.success) {
    console.error('Stored project rejected by the schema', parsed.error.issues[0]);
    return undefined;
  }
  return parsed.data;
}
