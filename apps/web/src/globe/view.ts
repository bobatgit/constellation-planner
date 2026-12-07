/**
 * The globe viewer, PRD section 10.1, work packages W6.3 and W6.4, decisions D45 and D46.
 *
 * Cesium is imported here and nowhere else, so the initial answer never waits for it. The
 * render path is a custom data source that samples engine positions at the shared clock
 * instant; CZML stays an export format, as D46 records.
 *
 * This module is only loaded when the user opens the globe, and only after the capability
 * probe has confirmed WebGL2.
 */

import type { SatellitePosition } from '@cp/engine';
import { drawnIndices, levelOfDetail } from './lod';

/** What the page needs from a viewer. */
export interface GlobeHandle {
  /** Replace the satellite positions drawn at the current instant. */
  setPositions: (positions: ReadonlyArray<SatellitePosition>) => void;
  /** Remove the viewer and its canvas. */
  destroy: () => void;
}

/**
 * Create the globe inside a container.
 *
 * The import is dynamic and the viewer is configured without a Cesium ion token: imagery is
 * bundled with the app, which is what PRD 10.1 asks for.
 * @param container the element the viewer fills
 * @returns a handle to update and destroy the viewer
 */
export async function createGlobe(container: HTMLElement): Promise<GlobeHandle> {
  const Cesium = await import('cesium');
  const viewer = new Cesium.Viewer(container, {
    // No Cesium ion token, per PRD 10.1. The bundled imagery is not in the repository yet, so
    // the globe starts with a plain surface rather than a black rectangle and the missing
    // imagery is recorded rather than hidden.
    baseLayer: false,
    baseLayerPicker: false,
    geocoder: false,
    homeButton: false,
    sceneModePicker: false,
    navigationHelpButton: false,
    timeline: false,
    animation: false,
    infoBox: false,
    selectionIndicator: false,
  });
  viewer.scene.globe.baseColor = Cesium.Color.fromCssColorString('#12263a');

  // A batched point primitive, not one entity per satellite: D46 rejected the entity path for
  // this size, and a PointPrimitiveCollection draws the whole constellation in one draw call
  // with no per-object scene graph entry.
  const points = viewer.scene.primitives.add(new Cesium.PointPrimitiveCollection());
  const colour = Cesium.Color.fromCssColorString('#2b6cb0');

  return {
    setPositions: (positions) => {
      points.removeAll();
      // The draw budget follows the camera, W6.4: a pulled-back view thins the constellation
      // rather than asking the renderer for every satellite at once.
      const heightKm = viewer.camera.positionCartographic.height / 1_000;
      const settings = levelOfDetail(Number.isFinite(heightKm) ? Math.max(0, heightKm) : 0, positions.length);
      for (const index of drawnIndices(positions.length, settings)) {
        const position = positions[index] as SatellitePosition;
        points.add({
          position: Cesium.Cartesian3.fromDegrees(position.lonDeg, position.latDeg, position.altitudeKm * 1_000),
          pixelSize: settings.pixelSize,
          color: colour,
        });
      }
    },
    destroy: () => {
      viewer.destroy();
    },
  };
}
