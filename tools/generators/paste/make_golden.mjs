#!/usr/bin/env node
/**
 * Build the golden paste fixtures for gate P1-9.
 *
 * Twelve real coordinates are written in five forms each, which is sixty
 * strings. Every expected value is the coordinate that produced the string, not
 * a number typed by hand, so an error in the tables cannot hide.
 *
 * Usage: node tools/generators/paste/make_golden.mjs
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';

const REPO_ROOT = path.resolve(import.meta.dirname, '../../..');
const OUT = path.join(REPO_ROOT, 'fixtures/paste/golden.json');

/** [name, lat, lon] for twelve places across both hemispheres. */
const PLACES = [
  ['Zurich', 47.3769, 8.5417],
  ['Munich', 48.1372, 11.5756],
  ['Geneva', 46.2044, 6.1432],
  ['Lugano', 46.0037, 8.9511],
  ['Reykjavik', 64.1466, -21.9426],
  ['Nairobi', -1.2921, 36.8219],
  ['Sydney', -33.8688, 151.2093],
  ['Sao Paulo', -23.5505, -46.6333],
  ['Valparaiso', -33.0472, -71.6127],
  ['Singapore', 1.3521, 103.8198],
  ['Anchorage', 61.2181, -149.9003],
  ['Honolulu', 21.3069, -157.8583],
];

const rows = [];
for (const [name, lat, lon] of PLACES) {
  const plain = `${lat}, ${lon}`;
  // The place-link form the PRD names: !3d<lat>!4d<lon>.
  const googlePlace = `https://www.google.com/maps/place/Zurich/data=!4m2!3d${lat}!4d${lon}`;
  const apple = `https://maps.apple.com/?ll=${lat},${lon}&q=${encodeURIComponent(name)}`;
  // The marker form the PRD names: mlat/mlon.
  const osm = `https://www.openstreetmap.org/?mlat=${lat}&mlon=${lon}#map=14/${lat}/${lon}`;
  const bing = `https://www.bing.com/maps?cp=${lat}~${lon}&lvl=14`;
  rows.push(
    { text: plain, lat, lon, source: 'coordinates', place: name },
    { text: googlePlace, lat, lon, source: 'google', place: name },
    { text: apple, lat, lon, source: 'apple', place: name },
    { text: osm, lat, lon, source: 'osm', place: name },
    { text: bing, lat, lon, source: 'bing', place: name },
  );
}

mkdirSync(path.dirname(OUT), { recursive: true });
writeFileSync(
  OUT,
  `${JSON.stringify(
    {
      generator: 'tools/generators/paste/make_golden.mjs',
      toleranceDeg: 1e-6,
      note: 'Expected values are the coordinates that produced each string.',
      cases: rows,
    },
    null,
    2,
  )}\n`,
  'utf8',
);
console.log(`wrote ${OUT} with ${rows.length} strings`);
