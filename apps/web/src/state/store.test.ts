import type { Project, Target } from '@cp/schema';
import { describe, expect, it } from 'vitest';
import { memoryAdapter } from './persist';
import { confirmField, emptyProject } from './project';
import { createProjectStore } from './store';

/**
 * Gate P1-5 and P1-6 in the small: state survives, undo and redo are exact,
 * and readiness follows the document.
 */

const point = (id: string, lon = 8.6, lat = 47.37): Target => ({
  id,
  name: `Target ${id}`,
  kind: 'point',
  position: [lon, lat],
  priority: 'must',
});

const withTargets = (count: number): Project => {
  const project = emptyProject('Test', '2026-12-06T00:00:00.000Z');
  for (let index = 0; index < count; index += 1) {
    project.inputs.targets.push(point(`t${index}`));
  }
  return project;
};

describe('project store', () => {
  it('starts at R0 with no targets and rises to R1 with one', () => {
    const store = createProjectStore();
    expect(store.getState().readiness.level).toBe('R0');
    store.getState().addTarget(point('a'));
    expect(store.getState().readiness.level).toBe('R1');
    expect(store.getState().project.inputs.targets).toHaveLength(1);
  });

  it('undoes and redoes a target exactly', () => {
    const store = createProjectStore();
    store.getState().addTarget(point('a'));
    const after = store.getState().project;

    store.getState().undo();
    expect(store.getState().project.inputs.targets).toHaveLength(0);
    expect(store.getState().canRedo).toBe(true);

    store.getState().redo();
    const redone = store.getState().project;
    expect(redone.inputs.targets).toHaveLength(1);
    expect(redone.inputs.targets[0]?.name).toBe(after.inputs.targets[0]?.name);
    expect(store.getState().readiness.level).toBe('R1');
  });

  it('undoes an edit to a target', () => {
    const store = createProjectStore({ initial: withTargets(1) });
    store.getState().updateTarget('t0', (draft) => {
      draft.name = 'Renamed';
    });
    expect(store.getState().project.inputs.targets[0]?.name).toBe('Renamed');
    store.getState().undo();
    expect(store.getState().project.inputs.targets[0]?.name).toBe('Target t0');
  });

  it('clears the redo stack on a new edit', () => {
    const store = createProjectStore();
    store.getState().addTarget(point('a'));
    store.getState().undo();
    store.getState().addTarget(point('b'));
    expect(store.getState().canRedo).toBe(false);
    store.getState().redo();
    expect(store.getState().project.inputs.targets).toHaveLength(1);
  });

  it('refuses to edit a target that does not exist', () => {
    const store = createProjectStore();
    expect(() =>
      store.getState().updateTarget('missing', (draft) => {
        draft.name = 'x';
      }),
    ).toThrow('Target missing does not exist');
  });

  it('autosaves the document after the debounce', async () => {
    const persist = memoryAdapter();
    const store = createProjectStore({ persist, autosaveMs: 1 });
    store.getState().addTarget(point('a'));
    await new Promise((resolve) => setTimeout(resolve, 30));
    const saved = await persist.load();
    expect(saved?.inputs.targets).toHaveLength(1);
  });

  it('restores a stored project and drops its history', async () => {
    const persist = memoryAdapter(withTargets(2));
    const store = createProjectStore({ persist });
    const stored = await persist.load();
    store.getState().replace(stored as Project);
    expect(store.getState().project.inputs.targets).toHaveLength(2);
    expect(store.getState().canUndo).toBe(false);
    expect(store.getState().readiness.level).toBe('R1');
  });
});

describe('project defaults', () => {
  it('records every defaulted field in assumed', () => {
    const project = emptyProject();
    expect(project.assumed).toContain('coverage.mode');
    expect(project.assumed).toContain('orbit.class');
  });

  it('removes a field from assumed once confirmed', () => {
    const project = emptyProject();
    expect(confirmField(project.assumed, 'orbit.class')).not.toContain('orbit.class');
  });
});
