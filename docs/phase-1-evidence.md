# Phase 1 evidence — Map and inputs

Recorded 6 December 2026, updated after the Phase 1 review. Companion to `docs/phase-1-plan.md`. Every row is a command that ran. Where a gate is only partly proven, the row says so.

## Commits

| Work package | Commit | Contents |
| --- | --- | --- |
| W1.1, W1.2 | `8d35a64` | Map on a committed extract, glyphs, fonts, geodesy, readiness, undo store |
| W1.3 | `b593568` | Drawing tools, undo, redo, delete by hit test |
| W1.4 | `480a5af` | Target table, inline validation, keyboard reordering |
| W1.5 | `ebffe31` | Input forms on a shared field catalogue, lazy map |
| W1.6 | `77a3c90` | GeoJSON, KML, KMZ and CSV import with limits |
| W1.7 | `ff9e1b6` | Place search over SQLite FTS5 |
| W1.8 | `011ec27` | Paste parsing, UTM grid, short-link guards |
| W1.9 | `19d6ed4` | `.cplan` save and open, readiness meter |
| W1.10 | `29073ad` | Nightly browser matrix, audit cleared, flush on exit |
| W1.3, W1.10 | `08358b7` | Region picker, runbook and evidence |
| Review fixes | `743197d` | Both blocking findings and the important ones |

## Gate results

| Gate | Criterion from PRD 14 | Result | Evidence |
| --- | --- | --- | --- |
| P1-1 | Area maths within 0.5% | Pass | `packages/engine/src/geodesy/geodesy.test.ts` against `fixtures/geometry/areas.json`; worst difference 0.07% |
| P1-2 | Every target type editable, four browsers | Proved in Chromium, four-browser pending | `e2e/types.e2e.spec.ts` draws a point, a circle, a polygon and a corridor, adds a region, edits a radius and deletes a mark; `e2e/draw.e2e.spec.ts` covers undo and redo. WebKit and Edge are green in the nightly workflow. Firefox failed with the map never loading, which was no WebGL context in headless Linux Firefox; software WebGL is now forced for that project and the run is confirming it |
| P1-3 | Imports safe and honest | Pass | `apps/web/src/import/parse.test.ts` (17 tests), `e2e/import.e2e.spec.ts`; XXE refused, KMZ expansion capped, GeoJSON altitude not read as a radius |
| P1-4 | Every field validates | Pass | `apps/web/src/inputs/fields.test.ts` walks all catalogue entries; `e2e/inputs.e2e.spec.ts` checks a control per field and the conditional groups |
| P1-5 | State survives, inputs hash equal | Pass | `apps/web/src/state/cplan.test.ts` compares `hashInputs` across a round trip; `e2e/state.e2e.spec.ts` reload and save/open |
| P1-6 | Readiness correct | Pass | `packages/engine/src/readiness/readiness.test.ts`, 20 fixtures; meter in `e2e/state.e2e.spec.ts` |
| P1-7 | Accessibility, no serious violations | Pass | axe over the whole page in `e2e/table.e2e.spec.ts`; keyboard-only creation in the same file |
| P1-8 | Attribution visible at zooms 0, 6, 12 | Pass | `e2e/map.e2e.spec.ts` |
| P1-9 | 60 golden strings within 1e-6° | Pass | `apps/web/src/paste/parse.test.ts`; the golden set uses the forms the PRD names, including Google `!3d…!4d…` and OpenStreetMap `mlat`/`mlon` |
| P1-10 | MGRS and UTM within 1 m, Plus Code inside its cell | Pass | `packages/engine/src/grids/utm.test.ts`, 1,000 points against the `utm` library; MGRS and Plus Codes against their reference libraries (D61) |
| P1-11 | Short links safe | Pass | `services/relay/src/shortlink.test.ts`; `services/relay/src/expand-route.test.ts` uses an injected fetch, so no test reaches the network |
| P1-12 | Right place in top 3 for 95%, 100 ms p95 | Pass | `services/relay/src/places-queries.test.ts`, 200 distinct generated queries; route-level p95 in `places-route.test.ts` |
| P1-13 | Offline map, 206 responses, overzoom past 12 | Pass | `e2e/map.e2e.spec.ts` against the relay |
| P1-14 | Every script renders | Pass | `e2e/fonts.e2e.spec.ts` on the specimen page; the pixel baseline belongs to the Chromium project |

## Measurements

| Measure | Value | Source |
| --- | --- | --- |
| Unit tests | 238 passing | `pnpm test` |
| End-to-end tests | 31 passing in Chromium | `pnpm e2e` |
| Initial JavaScript | 186.5 kB gzip of the 1.5 MB budget, entry chunk only | `pnpm bundle` |
| Map extract | 3.3 MB, zooms 0–12, committed (D21) | `apps/web/public/maps/zurich.pmtiles` |
| Dependency findings | 0 after `@fastify/static` 10.1.12 | `pnpm audit` |
| Golden paste strings | 60 across five services | `fixtures/paste/golden.json` |
| Place index fixture | 115 name rows, 40 places | `fixtures/places/test.sqlite` |
| Country index | 242 rows, 20 kB | `apps/web/src/region/countries.json` |

## Review

A `reviewer` pass ran over the Phase 1 code and returned two blocking findings and eight others. Both blocking findings are fixed in `743197d`, with a regression test each:

| Finding | Fix | Test |
| --- | --- | --- |
| A region target was deleted by the next map edit | Only targets the map can draw count as removed | `e2e/types.e2e.spec.ts` region survival |
| A document could be committed in a shape the schema refuses | The store validates every change, restores through the schema, and comms and coverage seed their required siblings | `e2e/inputs.e2e.spec.ts` conditional groups |
| Inputs hash compared serialisation order | Canonical serialisation inside `hashInputs` | `apps/web/src/state/cplan.test.ts` |
| Table drafts survived undo | Rows resync from the store | table tests and `e2e/table.e2e.spec.ts` |
| Map redraw compared ids only | Geometry compared through a stable key | `e2e/types.e2e.spec.ts` circle radius edit |
| KMZ had no expansion limit | Only entries that declare a fitting size are decompressed | `apps/web/src/import/parse.test.ts` |
| GeoJSON altitude read as a radius | Radius only from `properties.radiusKm`, range-checked | `apps/web/src/import/parse.test.ts` |
| Short-link gaps | Mapped IPv6 refused, hops are HTTPS only, sockets released | `services/relay/src/shortlink.test.ts` |
| Silent static mount guard | A configured mount that is missing throws with its path | `services/relay/src/server.ts` |
| Corridor width and UTM band | Width read as full width; band derived from latitude | `packages/engine/src/geodesy/geodesy.test.ts`, `apps/web/src/paste/parse.test.ts` |

## Known gaps

| Gap | Why it is acceptable now | When it closes |
| --- | --- | --- |
| Firefox in CI is the last four-browser leg | Headless Linux Firefox ships without WebGL, so MapLibre could not start; the Firefox project now forces software rendering and the nightly run confirms it | The next green nightly firefox job |
| Region geometry is not loaded | D62: the picker needs names and codes, coverage needs polygons | Phase 2 boundary table |
| No CJK glyph PBFs for map labels | The eight-script gate moved to the specimen page, which passes | Phase 2, if labels need it |
| Tier 1 sensitivities do not choose the next input | The readiness meter uses the PRD section 2 level order | Phase 3 |

## Reproduce

```bash
pnpm verify                        # lint, zones, purity, typecheck, unit, build, bundle
pnpm e2e                           # builds, serves from the relay, runs Chromium
PW_BROWSERS=firefox pnpm e2e       # the nightly browsers
```
