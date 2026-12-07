import type { ProjectInputs } from '@cp/schema';
import type { GeoJSONSource, Map } from 'maplibre-gl';
import { useEffect } from 'react';
import { useStore } from 'zustand';
import { clockStore } from '../time/clockStore';
import { debounce } from '../engine/debounce';

/** Quiet period before a solve, PRD section 5.1. */
const SOLVE_DEBOUNCE_MS = 150;
import { groundTrack } from '@cp/engine';
import { createEngineClient } from '../engine/client';

// This consumer's own client: its generation counter decides its own staleness.
const client = createEngineClient();
import { coverageCollection, satelliteCollection, serviceAreaCollection, trackCollection } from './layers';

/**
 * Result layers on the map, PRD section 9.2.
 *
 * The solve runs on every input change because it costs about a millisecond, and
 * the layers are painted from its output, so the map and the panels cannot show
 * different numbers. Sources and layers are created once and then only refilled.
 * The heatmap uses the per-point statistics the Tier 2 check already computed,
 * so it never shows a cell without a measurement behind it.
 */

const FOOTPRINTS = 'result-serviceAreas';
const COVERAGE = 'result-coverage';
const TRACK = 'result-track';
const SATELLITES = 'result-satellites';
const HALF_DEGREE = Math.PI / 180;

/**
 * Add the result sources and layers once, then refill them.
 * @param map the map, once it exists
 * @param inputs current project inputs
 * @returns nothing
 */
export function useResultLayers(map: Map | undefined, inputs: ProjectInputs): void {
  // The map follows the same clock as the globe, D47. Without this the two views disagree
  // the moment the scrubber moves, which is exactly what the decision exists to prevent.
  const offsetS = useStore(clockStore, (state) => state.offsetS);

  useEffect(() => {
    if (map === undefined) {
      return;
    }

    const scheduled = debounce(() => {
      void client.solve(inputs).then((result) => {
      // A superseded solve must never paint: the generation is the ordering.
      if (client.currentGeneration() !== result.generation) {
        return;
      }
      const recommended = result.candidates.find((candidate) => candidate.id === result.recommendedId);
      const mask = inputs.minElevationDeg ?? 10;

      const serviceAreas =
        recommended === undefined
          ? { type: 'FeatureCollection' as const, features: [] }
          : serviceAreaCollection(
              inputs.targets,
              Math.max(
                1,
                Math.acos((6371.0088 / (6371.0088 + recommended.altitudeKm)) * Math.cos(mask * HALF_DEGREE)) /
                  HALF_DEGREE -
                  mask,
              ),
              {
                id: recommended.id,
                orbitClass: recommended.orbitClass,
                altitudeKm: recommended.altitudeKm,
                inclinationDeg: recommended.inclinationDeg,
                planes: recommended.planes,
                perPlane: recommended.perPlane,
                metrics: { satellites: recommended.totalSatellites, marginDeg: 0, latencyMs: 0 },
              },
            );

      // One representative satellite, so the layer shows what a plane actually does.
    const track =
      recommended === undefined
        ? { type: 'FeatureCollection' as const, features: [] }
        : trackCollection(
            groundTrack(
              {
                altitudeKm: recommended.altitudeKm,
                inclinationDeg: recommended.inclinationDeg,
                raanDeg: 0,
                argLatDeg: 0,
              },
              1_797_000_000 + offsetS,
              5_400,
              60,
            ),
            recommended.id,
          );

    const sample = result.sample;
      const coverage =
        sample === undefined
          ? { type: 'FeatureCollection' as const, features: [] }
          : coverageCollection(sample.points, sample.coverage, 0.5);

    const apply = (): void => {
      if (!map.isStyleLoaded()) {
        return;
      }
      try {
        if (map.getSource(FOOTPRINTS) === undefined) {
        map.addSource(FOOTPRINTS, { type: 'geojson', data: serviceAreas });
        map.addLayer({
          id: `${FOOTPRINTS}-fill`,
          type: 'fill',
          source: FOOTPRINTS,
          paint: { 'fill-color': '#1f4f8b', 'fill-opacity': 0.12 },
        });
        map.addLayer({
          id: `${FOOTPRINTS}-line`,
          type: 'line',
          source: FOOTPRINTS,
          paint: { 'line-color': '#1f4f8b', 'line-width': 1 },
        });
      } else {
        void (map.getSource(FOOTPRINTS) as GeoJSONSource).setData(serviceAreas);
      }

      if (map.getSource(COVERAGE) === undefined) {
        map.addSource(COVERAGE, { type: 'geojson', data: coverage });
        map.addLayer({
          id: `${COVERAGE}-fill`,
          type: 'fill',
          source: COVERAGE,
          paint: { 'fill-color': ['get', 'colour'], 'fill-opacity': 0.35 },
        });
        } else {
          void (map.getSource(COVERAGE) as GeoJSONSource).setData(coverage);
        }
        if (map.getSource(TRACK) === undefined) {
          map.addSource(TRACK, { type: 'geojson', data: track });
          map.addLayer({
            id: `${TRACK}-line`,
            type: 'line',
            source: TRACK,
            paint: { 'line-color': '#b35900', 'line-width': 1.5, 'line-dasharray': [3, 2] },
          });
        } else {
          void (map.getSource(TRACK) as GeoJSONSource).setData(track);
        }
        // A test hook and a debugging aid: the counts the layers were given.
        map.getContainer().dataset['footprintFeatures'] = String(serviceAreas.features.length);
        map.getContainer().dataset['coverageFeatures'] = String(coverage.features.length);
        map.getContainer().dataset['trackFeatures'] = String(track.features.length);
      } catch (error) {
        // Report rather than swallow: a silent failure here looks like empty data.
        console.error('Result layers could not be applied', error);
      }
    };

      apply();
      map.once('idle', apply);
    });
    }, SOLVE_DEBOUNCE_MS);
    scheduled.run();
    return scheduled.cancel;
  }, [map, inputs, offsetS]);

  // Satellite points at the clock instant: the same values the globe draws.
  useEffect(() => {
    if (map === undefined) {
      return;
    }
    let cancelled = false;
    void client
      .positionsFor(inputs, offsetS)
      .then((positions) => {
        if (cancelled) {
          return;
        }
        const collection = satelliteCollection(positions);
        const paint = (): void => {
          if (!map.isStyleLoaded()) {
            return;
          }
          try {
            if (map.getSource(SATELLITES) === undefined) {
              map.addSource(SATELLITES, { type: 'geojson', data: collection });
              map.addLayer({
                id: `${SATELLITES}-points`,
                type: 'circle',
                source: SATELLITES,
                paint: { 'circle-radius': 2.5, 'circle-color': '#2b6cb0' },
              });
            } else {
              void (map.getSource(SATELLITES) as GeoJSONSource).setData(collection);
            }
            map.getContainer().dataset['satelliteFeatures'] = String(collection.features.length);
          } catch {
            // A style reload removes sources; the next frame adds them again.
          }
        };
        paint();
        map.once('idle', paint);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [map, inputs, offsetS]);
}
