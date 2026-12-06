#!/usr/bin/env node
/**
 * Build the country and territory index used by the region picker (D23).
 *
 * Geometry stays out of the repository and out of this file: the picker needs
 * names and codes to name a region, and Phase 2 loads polygons from the CBT1
 * boundary table built by the runbook job. Source: Natural Earth 1:50m
 * admin-0 countries, public domain.
 *
 * Usage:
 *   node tools/generators/boundaries/make_country_index.mjs            # download
 *   node tools/generators/boundaries/make_country_index.mjs --source ne_50m.geojson
 */
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import path from 'node:path';

const REPO_ROOT = path.resolve(import.meta.dirname, '../../..');
const OUT = path.join(REPO_ROOT, 'apps/web/src/region/countries.json');
const SOURCE_URL =
  'https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_50m_admin_0_countries.geojson';

const sourceIndex = process.argv.indexOf('--source');
const localSource = sourceIndex >= 0 ? process.argv[sourceIndex + 1] : undefined;

const text =
  localSource === undefined
    ? await (await fetch(SOURCE_URL)).text()
    : readFileSync(path.resolve(localSource), 'utf8');

const collection = JSON.parse(text);
if (!Array.isArray(collection.features)) {
  throw new Error('source is not a GeoJSON FeatureCollection');
}

const rows = collection.features
  .map((feature) => {
    const properties = feature.properties ?? {};
    const code = String(properties['ADM0_A3'] ?? properties['ISO_A3'] ?? '').trim();
    const name = String(properties['NAME'] ?? properties['ADMIN'] ?? '').trim();
    const nameEn = String(properties['NAME_EN'] ?? properties['NAME'] ?? '').trim();
    return { code, name, nameEn };
  })
  .filter((row) => /^[A-Z]{3}$/.test(row.code) && row.name !== '')
  .sort((a, b) => a.nameEn.localeCompare(b.nameEn));

const unique = [...new Map(rows.map((row) => [row.code, row])).values()];

mkdirSync(path.dirname(OUT), { recursive: true });
writeFileSync(OUT, `${JSON.stringify(unique, null, 2)}\n`, 'utf8');
console.log(`wrote ${OUT} with ${unique.length} countries and territories`);
