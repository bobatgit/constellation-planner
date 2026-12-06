# Phase 1 Implementation Plan — Map and inputs

Version 1.0 · Companion to `PRD.md` section 14, Phase 1, and `docs/phase-0-plan.md`.

Goal: a user can enter every input from PRD section 2 and keep it.

## Dependencies from Phase 0

| Need | Where it stands |
| --- | --- |
| Workspace, lint, typecheck, CI | Green |
| Project schema and migrations | `packages/schema`, version 1.0.0 |
| App shell | Four regions, empty states |
| Engine boundary | `EngineClient` with a stub |
| Table pipeline | CBT1 reader, manifest, checksums |
| Data jobs | Scripts and runbook exist; the runs are deferred (D2) |

## Work packages

| ID | Deliverable | Gate test |
| --- | --- | --- |
| W1.1 | MapLibre map on the local zoom 0–12 PMTiles file, local style, fonts and icons, attribution | P1-8, P1-13, P1-14 |
| W1.2 | Drawing tools: point with radius, polygon, region picker, corridor | P1-1, P1-2 |
| W1.3 | Target table: create and edit every field without a mouse | P1-2, P1-7 |
| W1.4 | Imports: GeoJSON, KML and KMZ, CSV, with XXE-safe parsing and a 50 MB cap | P1-3 |
| W1.5 | Place search: server FTS5 endpoint over the GeoNames index, type-ahead | P1-12 |
| W1.6 | Paste parser: coordinates, map links, Plus Codes, MGRS and UTM; short-link expansion on the relay | P1-9, P1-10, P1-11 |
| W1.7 | Input forms for every section, with units, ranges, defaults and "Assumed" badges | P1-4, P1-6 |
| W1.8 | Autosave to IndexedDB, `.cplan` export and import, undo and redo | P1-5 |
| W1.9 | Readiness meter (level only) | P1-6 |

## Sequence

W1.1 first, because drawing needs a map. W1.7 can run in parallel with W1.2 to W1.6. W1.5 and W1.6 depend on relay endpoints, so the relay gains two routes before the forms use them.

## Decisions needed before work starts

| Question | Proposal |
| --- | --- |
| Which small PMTiles fixture to commit for map tests | One country at zoom 0–12, 2–5 MB, checked for range support in CI |
| Vector tile provider for tests | A generated test tile set, so no third-party data enters the repo |
| Region boundaries | Lazy Natural Earth 1:50m, table format CBT1 |
| Place index in the browser or on the server | Server, per PRD section 10.3 |

## Constraints that carry forward

- No DOM in `packages/engine`.
- Every input has a unit, a range and a default, and a default shows an "Assumed" badge.
- A map file request never leaves the server.
- Paste parsing happens locally; only short links go to the relay.

## Exit checklist

1. Every field in PRD section 2 is enterable, validated, and persisted.
2. P1-1 to P1-14 pass and are tagged `@gate-P1`.
3. The app works offline with the map file served locally.
4. Keyboard-only entry through the target table passes.
5. `docs/decisions.md` records the four decisions above.
