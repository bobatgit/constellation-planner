import type { StyleSpecification } from 'maplibre-gl';

/**
 * Local style: every tile, glyph and font comes from this origin, so the map
 * works with the network blocked (gate P1-13). Layer names and source layers
 * follow the Protomaps basemap schema.
 */

const GLYPHS = '/glyphs/{fontstack}/{range}.pbf';

const FONT = ['NotoSans'];

/** Bilingual label: local name, then the English name beneath (PRD 9.2). */
const LABEL_TEXT: unknown = [
  'case',
  ['==', ['coalesce', ['get', 'name:en'], ''], ''],
  ['get', 'name'],
  ['==', ['get', 'name:en'], ['get', 'name']],
  ['get', 'name'],
  ['format', ['get', 'name'], {}, '\n', ['get', 'name:en'], { 'font-scale': 0.8 }],
];

/**
 * Build the MapLibre style.
 * @param tilesUrl absolute PMTiles URL
 * @param maxZoom deepest zoom the archive actually holds, read from its header
 * @returns a complete style document
 */
export function buildMapStyle(tilesUrl: string, maxZoom: number): StyleSpecification {
  return {
    version: 8,
    glyphs: GLYPHS,
    sources: {
      protomaps: {
        type: 'vector',
        url: `pmtiles://${tilesUrl}`,
        maxzoom: maxZoom,
        attribution: '© OpenMapTiles · © OpenStreetMap contributors',
      },
    },
    layers: [
      { id: 'background', type: 'background', paint: { 'background-color': '#eef2f4' } },
      {
        id: 'earth',
        type: 'fill',
        source: 'protomaps',
        'source-layer': 'earth',
        paint: { 'fill-color': '#f6f4ee' },
      },
      {
        id: 'water',
        type: 'fill',
        source: 'protomaps',
        'source-layer': 'water',
        paint: { 'fill-color': '#b7d3e8' },
      },
      {
        id: 'landuse',
        type: 'fill',
        source: 'protomaps',
        'source-layer': 'landuse',
        paint: { 'fill-color': '#e8efe4', 'fill-opacity': 0.6 },
      },
      {
        id: 'boundaries',
        type: 'line',
        source: 'protomaps',
        'source-layer': 'boundaries',
        paint: { 'line-color': '#8a8a8a', 'line-width': ['interpolate', ['linear'], ['zoom'], 0, 0.4, 8, 1.2] },
      },
      {
        id: 'roads',
        type: 'line',
        source: 'protomaps',
        'source-layer': 'roads',
        minzoom: 5,
        paint: {
          'line-color': '#ffffff',
          'line-width': ['interpolate', ['linear'], ['zoom'], 5, 0.4, 12, 2.4],
          'line-opacity': 0.9,
        },
        filter: ['in', ['get', 'kind'], ['literal', ['highway', 'major_road']]],
      },
      {
        id: 'places-labels',
        type: 'symbol',
        source: 'protomaps',
        'source-layer': 'places',
        layout: {
          'text-field': LABEL_TEXT as never,
          'text-font': FONT,
          'text-size': ['interpolate', ['linear'], ['zoom'], 2, 10, 10, 14],
          'text-anchor': 'top',
          'text-max-width': 9,
        },
        paint: {
          'text-color': '#2b2b2b',
          'text-halo-color': '#ffffff',
          'text-halo-width': 1.2,
        },
      },
    ],
  };
}
