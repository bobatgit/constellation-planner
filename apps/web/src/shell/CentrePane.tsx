import { Suspense, lazy, useCallback, useState } from 'react';
import type { Map } from 'maplibre-gl';
import { DrawToolbar } from '../draw/DrawToolbar';
import { useDrawing, type DrawTool } from '../draw/useDrawing';
/** The map carries its own tile library, so it loads after the shell paints. */
const MapView = lazy(() => import('../map/MapView').then((module) => ({ default: module.MapView })));
import { useResultLayers } from '../map/useResultLayers';
import { applyTargetDiff, useProject, useProjectApi } from '../state/provider';

/**
 * Centre area: the 2D map with its drawing toolbar, plus the inert time
 * scrubber that Phase 6 fills in.
 * @returns the centre region
 */
export function CentrePane() {
  const [map, setMap] = useState<Map>();
  const targets = useProject((state) => state.project.inputs.targets);
  const canUndo = useProject((state) => state.canUndo);
  const canRedo = useProject((state) => state.canRedo);
  const update = useProject((state) => state.update);
  const undo = useProject((state) => state.undo);
  const redo = useProject((state) => state.redo);
  const removeTarget = useProject((state) => state.removeTarget);

  const apply = useCallback(
    (diff: { added: Parameters<typeof applyTargetDiff>[1]['added']; updated: Parameters<typeof applyTargetDiff>[1]['updated']; removed: string[] }) => {
      applyTargetDiff({ update }, diff);
    },
    [update],
  );

  const api = useProjectApi();
  const getTargets = useCallback(() => api.getState().project.inputs.targets, [api]);
  const drawing = useDrawing(map, targets, apply, removeTarget, getTargets);
  const inputs = useProject((state) => state.project.inputs);
  useResultLayers(map, inputs);

  return (
    <main className="panel panel--centre" aria-label="Map" data-testid="centre">
      <Suspense fallback={<div className="map" data-testid="map-loading" />}>
        <MapView onReady={setMap} />
      </Suspense>
      <DrawToolbar
        tool={drawing.tool}
        onTool={(tool: DrawTool) => drawing.setTool(tool)}
        onDelete={drawing.deleteSelected}
        onUndo={undo}
        onRedo={redo}
        canUndo={canUndo}
        canRedo={canRedo}
      />

      <div className="scrubber">
        <label className="scrubber__label" htmlFor="scrubber-time">
          Time
        </label>
        <input
          id="scrubber-time"
          className="scrubber__input"
          type="range"
          min={0}
          max={1440}
          defaultValue={0}
          disabled
          aria-describedby="scrubber-hint"
        />
        <span id="scrubber-hint" className="scrubber__hint">
          24 h span, available once a design exists
        </span>
      </div>
    </main>
  );
}
