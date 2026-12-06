# Phase 1 Implementation Plan — Map and inputs

Version 2.0 · 6 December 2026 · Companion to `PRD.md` section 14, Phase 1, and `docs/phase-0-plan.md`.

Goal: a user can enter every input in PRD section 2 and keep it. Nothing is computed yet; Phase 1 ends when a complete, persisted, validated input set exists and the map shows it.

---

## 1. Scope

| In scope | Out of scope |
| --- | --- |
| MapLibre map on the local zoom 0–12 PMTiles file, local style, fonts and icons | Any constellation maths (Phase 2) |
| Drawing: point with radius, polygon, region, corridor, edit handles | Solver, trade-off set, readiness beyond the level number (Phase 3) |
| Target table with keyboard entry | Link budget, capacity (Phase 4) |
| Import: GeoJSON, KML/KMZ, CSV | AI plain-language input (Phase 7) |
| Place search over the GeoNames index | Exports beyond `.cplan` (Phase 8) |
| Paste parser: coordinates, map links, Plus Codes, MGRS/UTM | 3D globe (Phase 6) |
| Every input form with units, ranges, defaults, "Assumed" badges | Heatmaps and footprints (Phase 3) |
| Priority ranking control | |
| IndexedDB autosave, `.cplan` export and import, undo and redo | |
| Readiness meter showing the level only | |

## 2. What Phase 0 leaves us

### 2.1 Carry-overs that shape this plan

| Carry-over | Consequence for Phase 1 |
| --- | --- |
| The repository uses SHA-256 object ids (D9). `actions/checkout` fails and every job must run `git init --object-format=sha256` | Any new CI job copies the shell checkout block verbatim. Do not reintroduce the action |
| Reading a workflow badge is not evidence; only job logs are | Every gate report quotes job names and conclusions, never the run summary |
| A silent `existsSync` guard turned a path bug into a 404 three layers away | New optional wiring fails loudly: a missing map file, place index or style throws at startup with the resolved path |
| `services/relay/src/server.ts` reached `main` unlinted because only targeted tests ran | Each work package ends with `pnpm verify`, not a single test file |
| TypeScript is pinned to 6.x because typescript-eslint rejects 7 (D14) | No change needed; do not upgrade TypeScript without re-checking the lint stack |
| pnpm 12 (D11) and ESLint 10 | Use the flat config as it stands; ESLint 10 syntax only |
| Docker is absent from this host (D20) | Relay endpoints are tested with `app.inject`, which needs no container |
| Bundle used: 69.1 kB gzip of 1.5 MB | MapLibre, turf and the drawing tools fit, but the budget is measured per work package, not at the end |
| CBT1 tables, `packages/tables` reader and pure TypeScript SHA-256 exist | Reuse them for boundaries and the place index manifest; do not invent a second format |
| Schema 1.0.0 with a migration chain exists | Any input field added or renamed in Phase 1 bumps `schemaVersion` and ships a migration plus a fixture |
| Test files that use Node APIs need `/// <reference types="node" />` | Same pattern for the new fixture-reading tests |
| Open debt: Dependabot reports 2 high and 10 moderate findings | Clear the highs in W1.10; PRD section 13.3 blocks release on them |

### 2.2 Phase 0 assets to reuse

| Asset | Use in Phase 1 |
| --- | --- |
| `@cp/schema` project document | The only shape the UI edits; targets already modelled |
| `@cp/engine` purity gates | Readiness computation and geodesic helpers go here, not in React |
| `packages/tables` reader plus manifest | Natural Earth boundaries as a CBT1 table |
| `tools/generators` uv project | Boundary converter, geodesic oracle fixtures, place index builder |
| Relay with static and range serving | Adds three routes: place search, short-link expansion, health of the data sets |
| `fixtures/` JSON discipline | Every P1 gate that compares numbers uses a JSON fixture, so V2 Rust can reuse it |

## 3. Decisions to take before work starts

Proposals below; each is recorded as D21–D27 when accepted.

| # | Question | Proposal | Why |
| --- | --- | --- | --- |
| D21 | What map file does the repo commit for tests? | One small **public extract**, 2–5 MB, downloaded once and committed. The eight-script test moves to a font specimen page, so no map data is needed for it | One download and one commit, no generator to build or maintain. ODbL data may be redistributed with attribution, which the map already shows. An earlier synthetic-archive proposal was dropped as disproportionate work |
| D22 | Where do geodesic helpers live? | In-house spherical maths in `packages/engine`; turf only as a test oracle and for interactive preview in the UI | PRD section 10.1 keeps the engine free of heavy maths dependencies; the engine needs area, buffer and clipping in Phase 2 anyway |
| D23 | Which boundaries for the region picker? | Natural Earth 1:50m, simplified to a CBT1 table, loaded on demand; 1:10m deferred to Phase 3 | 5–10 MB lazy load matches PRD section 7; 1:10m adds detail the picker does not need |
| D24 | How is the place index served? | `node:sqlite` FTS5 inside the relay, index built by the existing runbook script | No native module to build in the container, which keeps the image simple |
| D25 | When does the four-browser matrix run? | Chromium on every pull request; Firefox, WebKit and Edge-flagged Chromium nightly | P1-2 needs four browsers; doing all four per push would blow the 10-minute budget |
| D26 | Which KML parser? | A strict, non-DOM XML parser in a worker, with XXE fixtures in the test set | Browsers make `DOMParser` XXE-safe, but the relay also reads KML in later phases; one parser everywhere avoids two behaviours |
| D27 | How is undo implemented? | Zustand plus Immer patches over the project document, one stack per project session | PRD section 10.1 names this stack; patches also give the autosave diff for free |

## 4. Repository additions

```
apps/web/src/
  map/            MapLibre view, style, pmtiles protocol, attribution, label handling
  draw/           terra-draw wiring, point/polygon/corridor tools, edit handles
  inputs/         one component per PRD section 2 block, field primitives with units
  table/          target table, keyboard entry, inline edit
  paste/          parser UI and result preview
  import/         file pickers, mapping preview, error surface
  search/         place search type-ahead
  state/          Zustand store, undo stack, autosave, .cplan load and save
packages/engine/src/
  geodesy/        spherical cap area, corridor area, buffered ring, clipping helpers
  readiness/      R0–R3 from inputs, and the next-input suggestion
  tests for both, with JSON fixtures
packages/schema/src/
  version 1.1.0   any input field added during Phase 1, plus migration
services/relay/src/
  places.ts       FTS5 type-ahead route
  shortlink.ts    allow-listed expansion with SSRF guards
  data.ts         data-set presence and versions
tools/generators/
  boundaries/     Natural Earth to CBT1 converter
  maptiles/       synthetic PMTiles builder for tests
  paste/          golden string generator for P1-9
fixtures/map/     synthetic tiles plus expected label rendering
fixtures/paste/   60 golden strings with expected coordinates
fixtures/imports/ valid, malformed and XXE cases
```

## 5. Work packages

Each package ends with `pnpm verify` green, a checkpoint commit, and the gates it owns.

### W1.1 Map foundation (L)

| Task | Detail |
| --- | --- |
| Test map file | One small public extract committed; the full cut comes from the runbook job |
| MapLibre view | Local style, local glyphs and sprites, no external host |
| Range requests | Confirmed against the relay, not a static dev server |
| Labels | Local name with the English name beneath, eight scripts |
| Attribution | OpenMapTiles, OpenStreetMap and GeoNames line, visible at every zoom |
| Zoom behaviour | Stops at 12; zoom 13+ enlarges zoom 12 data |
| Failure mode | A missing map file throws at startup with the resolved path |
| Gate | P1-8, P1-13, P1-14 |

### W1.2 Geodesic helpers and readiness (M)

| Task | Detail |
| --- | --- |
| Spherical cap area | 2πR²(1 − cos(r/R)) and its inverse |
| Corridor area | Buffered polyline on the sphere |
| Clipping | Targets clipped to a grid cell, needed by Phase 2 |
| Oracle fixtures | turf and analytic values in JSON, generated offline |
| Readiness | R0–R3 with the next-input suggestion, pure and deterministic |
| Gates | P1-1, P1-6 |

### W1.3 Drawing tools (L)

| Task | Detail |
| --- | --- |
| Point and radius | Click to place, drag handle, type the radius |
| Polygon | Vertex by vertex, closes on first vertex, vertices editable |
| Corridor | Polyline plus width, drag handle, type the width |
| Edit and delete | Every target type, with undo and redo |
| Keyboard parity | Create and edit through the table, no mouse needed |
| Gates | P1-2, P1-7 |

### W1.4 Target table and priorities (M)

| Task | Detail |
| --- | --- |
| Columns | Name, type, position, radius or width, priority, demand |
| Inline validation | Same rules as the forms, same messages |
| Priority ranking | Drag to reorder, keyboard alternative |
| Gates | P1-4, P1-7 |

### W1.5 Input forms (L)

| Task | Detail |
| --- | --- |
| One component per PRD section 2 block | Coverage, orbit, communications, terminal, ground, decision |
| Field primitive | Unit, range, default, validation message, "Assumed" badge |
| Defaults | Provenance recorded in `assumed` so the badge is data, not UI state |
| Gates | P1-4, P1-6 |

### W1.6 Imports (L)

| Task | Detail |
| --- | --- |
| GeoJSON, KML and KMZ, CSV | Map to targets, preview before commit |
| Limits | 50 MB cap, 500 targets, 2,000 polygon vertices |
| Malformed input | Named error with the file and the field, never a silent skip |
| XXE | Fixtures prove external entities are not resolved |
| Gates | P1-3 |

### W1.7 Place search (M)

| Task | Detail |
| --- | --- |
| Route | Type-ahead over SQLite FTS5, accent and case folding |
| Every language | Local name and English name both searchable |
| Latency | 100 ms p95 on the reference machine |
| Gates | P1-12 |

### W1.8 Paste parser and short links (M)

| Task | Detail |
| --- | --- |
| Coordinates | Decimal and degrees-minutes-seconds |
| Map links | Google Maps both forms, Apple Maps, OpenStreetMap, Bing |
| Grids | Plus Codes, MGRS, UTM |
| Short links | Relay expands only `maps.app.goo.gl` and `goo.gl/maps`, at most three redirects, 5 s timeout, private addresses refused |
| Gates | P1-9, P1-10, P1-11 |

### W1.9 State, persistence and undo (M)

| Task | Detail |
| --- | --- |
| Zustand store | Project document plus derived UI state |
| Undo and redo | Immer patches, keyboard shortcuts, one stack per session |
| Autosave | IndexedDB on every change, crash recovery |
| `.cplan` | Export and import through `@cp/schema`, inputs hash compared on round trip |
| Readiness meter | Level from the engine, wired to the top bar |
| Gates | P1-5, P1-6 |

### W1.10 CI and close-out (M)

| Task | Detail |
| --- | --- |
| New jobs | `browsers` nightly matrix; `axe` merged into `e2e` |
| Checkout | Shell SHA-256 block copied into every new job |
| Budget | Whole workflow stays under 10 minutes per push |
| Debt | Clear the two high Dependabot findings |
| Docs | Phase 1 evidence file, D21–D27 recorded, runbook updated with the boundary and tile builders |

## 6. Gate matrix

| Gate | Proves | Implementation | Pass criterion |
| --- | --- | --- | --- |
| P1-1 | Area maths is right | Spherical cap and corridor area against the analytic formula and turf, JSON fixtures | Within 0.5% |
| P1-2 | Every target type is editable | Playwright: draw, edit, delete, undo, redo, each type | Pass in four browsers |
| P1-3 | Imports are safe and honest | Fixtures: valid, malformed, XXE | 100% |
| P1-4 | Every field validates | Table-driven test over the schema metadata | 100% of fields |
| P1-5 | State survives | Reload restores; export then import gives the same inputs hash | Pass |
| P1-6 | Readiness is correct | 20 input fixtures with expected levels | 100% |
| P1-7 | Accessibility | axe on every panel; create a target by keyboard | 0 serious violations |
| P1-8 | Attribution always visible | Assert the line at zooms 0, 6, 12 | Pass |
| P1-9 | Paste parsing | 60 golden strings across five services | Coordinates within 10⁻⁶° |
| P1-10 | Grid decoding | MGRS, UTM and Plus Codes against reference libraries, 1,000 random points | MGRS and UTM within 1 m; Plus Code inside its cell |
| P1-11 | Short links are safe | Mocked redirects, allow-list, private addresses, redirect count | 100% |
| P1-12 | Search works in every language | 200 queries including München, Munich and 慕尼黑, with and without accents | Correct place in top 3 for 95% or more; 100 ms p95 |
| P1-13 | The map is offline | Browse zoom 0–12 with the network blocked | No external request; 206 for partial downloads; zoom 13+ enlarges |
| P1-14 | Every script renders | Font specimen page with eight strings, screenshot comparison; independent of map data | No missing-glyph boxes |

## 7. Budgets and their checkpoints

| Budget | Limit | Checked at |
| --- | --- | --- |
| Initial JavaScript | 1.5 MB gzip | End of W1.1, W1.3, W1.9 |
| Map interaction | 50 fps while panning | End of W1.1 |
| Place search | 100 ms p95 | End of W1.7 |
| One input edit to re-render | 100 ms p95 | End of W1.5 |
| CI workflow | 10 minutes per push | End of W1.10 |

Expected large additions: MapLibre about 250–300 kB gzip, terra-draw and turf about 60 kB, fonts served separately and not counted against the JavaScript budget.

## 8. Risks

| Risk | Effect | Control |
| --- | --- | --- |
| MapLibre plus drawing tools exceed the bundle budget | P1 gate fails late | Measure at the end of W1.1 and lazy-load any panel that is not on the first screen |
| A synthetic tile archive does not behave like a real one | P1-13 passes but the real map fails | Build it with the same tool the runbook uses, only with invented geometry |
| Four-browser matrix blows the CI budget | P1-2 slow, developers wait | Chromium per push, nightly matrix (D25) |
| `node:sqlite` API changes under us | Place search breaks on a Node upgrade | Pin the Node minor in CI and add a route smoke test |
| Place index latency on a cold start | P1-12 misses 100 ms | Warm the FTS5 connection at startup and cache the top results |
| Boundary table too large for a lazy load | Slow first region pick | 1:50m only (D23), measure the load in W1.10 |
| Fonts for eight scripts inflate the image | Map renders without labels | Subset per script, OFL licence recorded in NOTICE |
| Undo stack and autosave disagree after a reload | P1-5 fails intermittently | One source of truth: the document, patches derived from it |

## 9. Exit checklist

1. Every field in PRD section 2 is enterable, validated, defaulted and persisted.
2. P1-1 to P1-14 pass, tagged `@gate-P1`, with evidence recorded.
3. The app works with the network blocked, apart from the short-link route.
4. Keyboard-only entry through the target table passes.
5. `docs/decisions.md` records D21–D27.
6. The initial JavaScript budget still holds after MapLibre.
7. The nightly four-browser matrix is green.
8. Phase 2 plan drafted.

## 10. Open questions for the lead developer

| Question | Proposal |
| --- | --- |
| Commit the synthetic tiles, or generate them in CI? | Commit, at 1–3 MB, so P1-13 runs without a download |
| Do we need admin-1 boundaries in Phase 1? | Yes, the region picker names admin-1 areas in PRD section 9.2; 1:50m only |
| Should the place index ship to the browser for offline use? | No, per PRD section 10.3; it stays on the relay |
| Which four browsers gate P1-2? | Chrome, Edge, Firefox, Safari, all on the reference Windows machine |
