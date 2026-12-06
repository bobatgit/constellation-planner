import type { Target } from '@cp/schema';
import {
  TerraDraw,
  TerraDrawCircleMode,
  TerraDrawLineStringMode,
  TerraDrawPointMode,
  TerraDrawPolygonMode,
  TerraDrawSelectMode,
} from 'terra-draw';
import { TerraDrawMapLibreGLAdapter } from 'terra-draw-maplibre-gl-adapter';
import type { Map } from 'maplibre-gl';
import { useEffect, useRef, useState } from 'react';
import { diffTargets, nearestTarget, stableKey, targetToDrawn, type DrawnFeature } from './convert';

/** Tool names shown in the toolbar. */
export type DrawTool = 'select' | 'point' | 'circle' | 'polygon' | 'corridor';

/** TerraDraw mode name for each tool. */
const MODE_FOR: Record<DrawTool, string> = {
  select: 'select',
  point: 'point',
  circle: 'circle',
  polygon: 'polygon',
  corridor: 'linestring',
};

/** What the hook gives the toolbar. */
export interface Drawing {
  tool: DrawTool;
  setTool: (tool: DrawTool) => void;
  deleteSelected: () => void;
  selectedId: string | undefined;
  ready: boolean;
}

/**
 * Keep the map and the store in step.
 *
 * The store is the source of truth: every gesture becomes one store update, so
 * undo removes a whole gesture. Selection is tracked by a screen-space hit test
 * against the store rather than by terra-draw's internal flags, which keeps
 * deletion deterministic.
 * @param map the map, once its style has loaded
 * @param targets targets currently in the project
 * @param apply write a batch of target changes into the store
 * @param removeTarget remove one target by id
 * @returns drawing state for the toolbar
 */
export function useDrawing(
  map: Map | undefined,
  targets: readonly Target[],
  apply: (diff: { added: Target[]; updated: Target[]; removed: string[] }) => void,
  removeTarget: (id: string) => void,
  getTargets: () => readonly Target[],
): Drawing {
  const drawRef = useRef<TerraDraw | undefined>(undefined);
  const programmatic = useRef(false);
  const applyRef = useRef(apply);
  applyRef.current = apply;
  const targetsRef = useRef<readonly Target[]>(targets);
  targetsRef.current = targets;
  const getTargetsRef = useRef(getTargets);
  getTargetsRef.current = getTargets;
  const toolRef = useRef<DrawTool>('select');
  const [tool, setToolState] = useState<DrawTool>('select');
  const [selectedId, setSelectedId] = useState<string>();
  const [ready, setReady] = useState(false);

  useEffect(() => {
    if (map === undefined) {
      return;
    }
    const draw = new TerraDraw({
      adapter: new TerraDrawMapLibreGLAdapter({ map }),
      modes: [
        new TerraDrawPointMode(),
        new TerraDrawCircleMode(),
        new TerraDrawPolygonMode(),
        new TerraDrawLineStringMode(),
        new TerraDrawSelectMode({
          flags: {
            polygon: { feature: { draggable: true, coordinates: { midpoints: true, draggable: true, deletable: true } } },
            linestring: { feature: { draggable: true, coordinates: { midpoints: true, draggable: true, deletable: true } } },
            circle: { feature: { draggable: true, coordinates: { midpoints: true, draggable: true, deletable: true } } },
            point: { feature: { draggable: true } },
          },
        }),
      ],
    });
    draw.start();
    draw.setMode('select');
    drawRef.current = draw;
    setReady(true);

    const syncFromMap = (): void => {
      if (programmatic.current) {
        return;
      }
      const snapshot = draw.getSnapshot() as unknown as DrawnFeature[];
      applyRef.current(diffTargets(getTargetsRef.current(), snapshot));
    };

    // Both events may fire for one gesture. The diff is computed against the
    // store, so applying twice is idempotent and needs no timer.
    draw.on('change', syncFromMap);
    draw.on('finish', syncFromMap);

    return () => {
      draw.stop();
      drawRef.current = undefined;
      setReady(false);
    };
  }, [map]);

  // Selection: the nearest target to the click, in screen pixels.
  useEffect(() => {
    if (map === undefined) {
      return;
    }
    const onClick = (event: { point: { x: number; y: number } }): void => {
      if (toolRef.current !== 'select') {
        return;
      }
      const nearest = nearestTarget(getTargetsRef.current(), event.point, ([lon, lat]) => {
        const screen = map.project([lon, lat]);
        return { x: screen.x, y: screen.y };
      });
      setSelectedId(nearest?.id);
    };
    map.on('click', onClick);
    return () => {
      map.off('click', onClick);
    };
  }, [map]);

  // Store to map: redraw whenever the project changes, including undo.
  useEffect(() => {
    const draw = drawRef.current;
    if (draw === undefined) {
      return;
    }
    const desired = targets
      .map((target) => targetToDrawn(target))
      .filter((feature): feature is DrawnFeature => feature !== undefined);
    const current = draw.getSnapshot() as unknown as DrawnFeature[];
    // Compare geometry, not just identity: a radius edited in the table must
    // reach the map, or the next map event writes the old geometry back.
    const currentKey = current.map((feature) => stableKey(feature)).sort().join('|');
    const desiredKey = desired.map((feature) => stableKey(feature)).sort().join('|');
    if (currentKey === desiredKey) {
      return;
    }
    programmatic.current = true;
    try {
      draw.clear();
      if (desired.length > 0) {
        draw.addFeatures(desired as never);
      }
    } finally {
      programmatic.current = false;
    }
  }, [targets]);

  const setTool = (next: DrawTool): void => {
    const draw = drawRef.current;
    if (draw === undefined) {
      return;
    }
    toolRef.current = next;
    draw.setMode(MODE_FOR[next]);
    setToolState(next);
    if (next !== 'select') {
      setSelectedId(undefined);
    }
  };

  const deleteSelected = (): void => {
    if (selectedId === undefined) {
      return;
    }
    removeTarget(selectedId);
    setSelectedId(undefined);
  };

  return { tool, setTool, deleteSelected, selectedId, ready };
}
