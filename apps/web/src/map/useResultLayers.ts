import { solve } from '@cp/engine';
import type { ProjectInputs } from '@cp/schema';
import type { GeoJSONSource, Map } from 'maplibre-gl';
import { useEffect } from 'react';
import { coverageCollection, serviceAreaCollection } from './layers';

/**
 * Result layers on the map, PRD section 9.2.
 *
 * The solve runs on every input change because it costs about a millisecond, and
 * the layers are painted from its output, so the map and the panels cannot show
 * different numbers. Sources and layers are created once and then only refilled.
 * The heatmap uses the per-point statistics the Tier 2 check already computed,
 * so it never shows a cell without a measurement behind it.
 */

const FOOTPRINTS = 'result-footprints';
const COVERAGE = 'result-coverage';
const HALF_DEGREE = Math.PI / 180;

/**
 * Add the result sources and layers once, then refill them.
 * @param map the map, once it exists
 * @param inputs current project inputs
 * @returns nothing
 */
export function useResultLayers(map: Map | undefined, inputs: ProjectInputs): void {
  useEffect(() => {
    if (map === undefined) {
      return;
    }

    const result = solve(inputs);
    const recommended = result.candidates.find((candidate) => candidate.id === result.recommendedId);
    const mask = inputs.minElevationDeg ?? 10;

    const footprints =
      recommended === undefined
        ? { type: 'FeatureCollection' as const, features: [] }
        : serviceAreaCollection(
            inputs.targets,
            Math.max(
              1,
              (Math.acos((6371.0088 / (6371.0088 + recommended.altitudeKm)) * Math.cos(mask * HALF_DEGREE)) / HALF_DEGREE) -
                mask,
            ),
            recommended,
          );

    const sample = result.verification.sample;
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
        map.addSource(FOOTPRINTS, { type: 'geojson', data: footprints });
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
        void (map.getSource(FOOTPRINTS) as GeoJSONSource).setData(footprints);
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
        // A test hook and a debugging aid: the counts the layers were given.
        map.getContainer().dataset['footprintFeatures'] = String(footprints.features.length);
        map.getContainer().dataset['coverageFeatures'] = String(coverage.features.length);
      } catch (error) {
        // Report rather than swallow: a silent failure here looks like empty data.
        console.error('Result layers could not be applied', error);
      }
    };

    apply();
    map.once('idle', apply);
  }, [map, inputs]);
}
