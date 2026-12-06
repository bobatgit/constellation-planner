#!/usr/bin/env node
/**
 * Build the small place index used by tests.
 *
 * The real index comes from tools/generators/places/build_index.py and the
 * GeoNames dump; this fixture keeps a few dozen places in several languages so
 * the search route and its ranking can be tested without a download. One row
 * per name variant, which is what makes "search in every language" work.
 *
 * Usage: node tools/generators/places/make_test_index.mjs
 */
import { mkdirSync, rmSync } from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

const REPO_ROOT = path.resolve(import.meta.dirname, '../../..');
const OUT = path.join(REPO_ROOT, 'fixtures/places/test.sqlite');

/** Fold a name the same way the search folds a query. */
const fold = (text) =>
  text
    .normalize('NFKD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .trim();

/** [local name, English name, other names, country, lat, lon, population] */
const PLACES = [
  ['München', 'Munich', ['慕尼黑', 'Monaco di Baviera'], 'DE', 48.137, 11.575, 1_500_000],
  ['Zürich', 'Zurich', ['Zuerich'], 'CH', 47.376, 8.541, 430_000],
  ['Genève', 'Geneva', ['Genf', '日内瓦'], 'CH', 46.204, 6.143, 200_000],
  ['Basel', 'Basel', ['Bâle', '巴塞尔'], 'CH', 47.559, 7.588, 175_000],
  ['Bern', 'Bern', ['Berne'], 'CH', 46.948, 7.447, 134_000],
  ['Lugano', 'Lugano', [], 'CH', 46.003, 8.951, 63_000],
  ['Wien', 'Vienna', ['维也納'], 'AT', 48.208, 16.373, 1_900_000],
  ['Salzburg', 'Salzburg', [], 'AT', 47.809, 13.055, 155_000],
  ['Innsbruck', 'Innsbruck', [], 'AT', 47.269, 11.404, 132_000],
  ['Berlin', 'Berlin', ['柏林'], 'DE', 52.520, 13.405, 3_600_000],
  ['Hamburg', 'Hamburg', [], 'DE', 53.551, 9.993, 1_800_000],
  ['Köln', 'Cologne', ['科隆'], 'DE', 50.938, 6.960, 1_080_000],
  ['Frankfurt am Main', 'Frankfurt', ['法兰克福'], 'DE', 50.110, 8.682, 750_000],
  ['Stuttgart', 'Stuttgart', [], 'DE', 48.776, 9.183, 630_000],
  ['Paris', 'Paris', ['巴黎'], 'FR', 48.857, 2.352, 2_100_000],
  ['Lyon', 'Lyon', [], 'FR', 45.764, 4.836, 520_000],
  ['Milano', 'Milan', ['Mailand', '米兰'], 'IT', 45.464, 9.190, 1_370_000],
  ['Roma', 'Rome', ['罗马'], 'IT', 41.903, 12.496, 2_800_000],
  ['Napoli', 'Naples', ['那不勒斯'], 'IT', 40.852, 14.268, 960_000],
  ['Torino', 'Turin', ['都灵'], 'IT', 45.070, 7.687, 870_000],
  ['Praha', 'Prague', ['Prag', '布拉格'], 'CZ', 50.076, 14.438, 1_300_000],
  ['Brno', 'Brno', ['Brünn'], 'CZ', 49.195, 16.607, 380_000],
  ['Warszawa', 'Warsaw', ['华沙'], 'PL', 52.230, 21.012, 1_790_000],
  ['Kraków', 'Krakow', ['Cracow'], 'PL', 50.062, 19.937, 780_000],
  ['Budapest', 'Budapest', ['布达佩斯'], 'HU', 47.498, 19.040, 1_750_000],
  ['Ljubljana', 'Ljubljana', ['Laibach'], 'SI', 46.056, 14.506, 295_000],
  ['Zagreb', 'Zagreb', ['萨格勒布'], 'HR', 45.815, 15.982, 800_000],
  ['Sarajevo', 'Sarajevo', [], 'BA', 43.856, 18.413, 275_000],
  ['Beograd', 'Belgrade', ['贝尔格莱德'], 'RS', 44.787, 20.457, 1_380_000],
  ['Sofia', 'Sofia', ['София'], 'BG', 42.698, 23.322, 1_240_000],
  ['Athina', 'Athens', ['Αθήνα', '雅典'], 'GR', 37.984, 23.728, 660_000],
  ['İstanbul', 'Istanbul', ['Istanbul'], 'TR', 41.008, 28.978, 15_500_000],
  ['Ankara', 'Ankara', [], 'TR', 39.933, 32.860, 5_600_000],
  ['Kyiv', 'Kyiv', ['Kiev', 'Київ'], 'UA', 50.450, 30.523, 2_900_000],
  ['Moskva', 'Moscow', ['Москва'], 'RU', 55.756, 37.617, 12_500_000],
  ['Cairo', 'Cairo', ['القاهرة'], 'EG', 30.044, 31.235, 9_500_000],
  ['Nairobi', 'Nairobi', [], 'KE', -1.292, 36.822, 4_400_000],
  ['São Paulo', 'Sao Paulo', [], 'BR', -23.551, -46.633, 12_300_000],
  ['Reykjavík', 'Reykjavik', [], 'IS', 64.147, -21.942, 139_000],
  ['Longyearbyen', 'Longyearbyen', [], 'SJ', 78.223, 15.649, 2_400],
];

rmSync(OUT, { force: true });
mkdirSync(path.dirname(OUT), { recursive: true });

const database = new DatabaseSync(OUT);
database.exec(`
  CREATE TABLE places (id INTEGER PRIMARY KEY, place_id INTEGER NOT NULL, name TEXT NOT NULL, name_folded TEXT NOT NULL, lang TEXT, country TEXT, lat REAL NOT NULL, lon REAL NOT NULL, population INTEGER NOT NULL);
  CREATE VIRTUAL TABLE places_fts USING fts5(name_folded, tokenize = 'unicode61', content = 'places', content_rowid = 'id');
`);

const insert = database.prepare(
  'INSERT INTO places (place_id, name, name_folded, lang, country, lat, lon, population) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
);
let id = 0;
let placeId = 0;
for (const [local, english, others, country, lat, lon, population] of PLACES) {
  placeId += 1;
  for (const [name, lang] of [
    [local, 'local'],
    [english, 'en'],
    ...others.map((other) => [other, 'other']),
  ]) {
    id += 1;
    insert.run(placeId, name, fold(name), lang, country, lat, lon, population);
  }
}
database.exec('INSERT INTO places_fts (rowid, name_folded) SELECT id, name_folded FROM places');
database.close();
console.log(`wrote ${OUT} with ${id} name rows`);
