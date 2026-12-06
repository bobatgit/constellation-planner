# Phase 8 Implementation Plan — Exports

Version 1.0 · 6 December 2026 · Companion to `PRD.md` section 14, Phase 8.

The purpose of Phase 8 is to get the design out of the app: a PDF a client can read, CSV tables an engineer can check, TLE and OEM files that open in high-fidelity tools, and two Google Earth files whose labels are never confused.

Phase 8 starts when P6-1 to P6-5 and P7-1 to P7-8 pass (PRD section 14).

---

## 1. Scope

| In scope | Out of scope |
| --- | --- |
| PDF report in three audience depths (PRD 3.9, 12) | Any new computation: every export is a pure function of project and results |
| CSV bundle, UTF-8 with BOM for Excel (PRD 12) | Emailing, uploading or sharing links |
| TLE with valid checksums (PRD 12, P8-1) | Video or image sequences |
| CCSDS OEM in KVN and XML (PRD 12, P8-2) | Any change to the design itself |
| Static KMZ without time elements (PRD 12.2, P8-3) | |
| Animated KMZ with gx:Track and a time slider (PRD 12.2, P8-4) | |
| Export dialog with the PRD 12.1 labels and file names | |

## 2. What earlier phases leave us

| Asset | Use in Phase 8 |
| --- | --- |
| Engine outputs and the design sheet (Phases 2 to 5) | The only source of numbers in any export |
| CZML slices (Phase 6) | Reused by the animated KMZ writer |
| Propagator samples and ground tracks (Phase 2) | TLE epoch state, OEM ephemeris, KMZ tracks |
| Override log and warnings (Phase 3, 4) | Report sections and CSV tables |
| Project schema and migrations (Phase 0) | The project file is the input to every writer |
| Fixture discipline (PRD 15.2) | Export fixtures are JSON, so the V2 Rust writers face the same tests |

## 3. Decisions

Put to the `oracle` agent through the pi-subagents extension on 6 December 2026.

### 3.1 Oracle consultations

| # | Question | Answer summary | Decision |
| --- | --- | --- | --- |
| Q1 | With a client-side PDF built from rendered SVG, what keeps every number provably identical to its engine field? | The PDF builder consumes a view model in which every cell is a reference to an engine field, the same template-token mechanism as AI provenance in PRD 8.4. Layout templates hold no numeric literals, so there is no free-typed path. P8-7 then parses the generated SVG, extracts every numeric token and compares it to the engine result | D53 |
| Q2 | For the 10,000 feature budget, which structures dominate and what coarsens first? | Footprint polygons and orbit rings dominate, about two features per satellite. Coarsen in order: cut footprint ring vertices, then drop footprints outside the service region and keep one per plane, then thin the ground tracks, which never adds features | D54 |
| Q3 | Which mean elements should the TLE writer emit so sgp4 reproduces the design within 10 km at epoch? | Mean motion from Kepler on the design semi-major axis, eccentricity zero, argument of perigee zero, mean anomaly set to the argument of latitude at epoch, RAAN at epoch rather than at a reference epoch, B* zero. Emitting a reference-epoch RAAN with drift applied since is the classic way this gate fails | D55 |
| Q4 | What time step and sampling keep Google Earth Pro playback smooth under the 50 MB warning threshold? | Tracks are cheap: 2 h at 30 s is about 240 samples per satellite. A 24 h span at 30 s reaches roughly 72 MB, so widen to 60 s as PRD 12.2 allows. Footprints, not tracks, break the budget, so sample them at 60 s or coarser with reduced vertices, or per plane. Compute the uncompressed size before writing | D56 |

### 3.2 Decisions recorded

| ID | Decision | Consequence |
| --- | --- | --- |
| D53 | Report numbers are engine-field tokens in the view model; templates carry no numeric literals | P8-7 becomes a mechanical comparison, not a review |
| D54 | Static KMZ coarsening order: footprint vertices, then footprints outside the service region, then ground tracks | P8-3 holds under the web import limit with a documented warning path |
| D55 | TLE mean elements are emitted at the design epoch, with mean anomaly carrying the argument of latitude | P8-1's 10 km agreement is achievable rather than lucky |
| D56 | Animated KMZ widens the time step and coarsens footprints to stay under 50 MB, computing size before writing | P8-4 passes on a 24 h span without a silent oversized file |

## 4. PRD deliverable to artifact map

| PRD section 14, Phase 8 builds | Artifact | Proved by |
| --- | --- | --- |
| PDF report, three audience modes (PRD 12) | `packages/exporters/src/pdf/` | P8-7 |
| CSV bundle (PRD 12) | `packages/exporters/src/csv/` | P8-6 |
| TLE writer (PRD 12) | `packages/exporters/src/tle/` | P8-1 |
| OEM writer, KVN and XML (PRD 12) | `packages/exporters/src/oem/` | P8-2 |
| Static KMZ (PRD 12, 12.2) | `packages/exporters/src/kmz/static/` | P8-3, P8-5 |
| Animated KMZ (PRD 12, 12.2) | `packages/exporters/src/kmz/animated/` | P8-4, P8-5 |
| Export dialog and labels (PRD 12.1) | `apps/web/src/export/Dialog.tsx` | manual plus P8-4 |

## 5. The six exports and their labels

| Export | Format | Content | Opens in | Labelling rule (PRD 12.1) |
| --- | --- | --- | --- | --- |
| PDF design report | PDF, A4 or Letter | Summary, inputs, assumptions, overrides, layout, coverage maps, link budget, capacity, payload, mass and power, gateways, terminal requirements, risks | Any reader | Depth follows audience mode |
| CSV tables | CSV, UTF-8 with BOM, zipped | Satellite list, link budget, coverage per target, gateways, terminal requirements, trade-off set | Excel, Sheets | Units in every header |
| TLE | Two-line elements | One per satellite, mean elements at the chosen epoch | STK, GMAT, Orekit, trackers | — |
| CCSDS OEM | KVN and XML | Ephemeris at 60 s, header states the J2 model | STK, GMAT, Orekit | — |
| Static KMZ | KML 2.2 in KMZ | Targets, gateways, footprints at one epoch, one ground track per plane, orbit rings, heatmap image; no time elements | Google Earth web, Pro, mobile | Menu item "Google Earth — Static (web, Pro, mobile)"; file `<project>_GoogleEarth_STATIC.kmz`; document name "<project> — Static view"; first description line "Static snapshot. Opens in Google Earth web, Pro and mobile." |
| Animated KMZ | KML 2.2 plus gx extensions in KMZ | Everything in the static file plus moving satellites with one gx:Track each, footprints per step, time slider | Google Earth Pro desktop only | Menu item "Google Earth Pro — Animated" with a "Requires Google Earth Pro" badge; file `<project>_GoogleEarthPro_ANIMATED.kmz`; document name "<project> — Animated (Google Earth Pro)"; first description line "Requires Google Earth Pro (desktop). Google Earth web will not play the animation." |

The PDF and the CSV readme list the files as "Static KMZ" and "Animated KMZ (Google Earth Pro only)" (PRD 12.1).

## 6. Repository additions

```
packages/exporters/src/
  pdf/        view model of engine tokens, SVG pages, per-audience depth
  csv/        one writer per table, RFC 4180, BOM, units in headers
  tle/        mean elements at epoch, checksum, catalogue placeholders
  oem/        KVN and XML writers, 60 s step, J2 header note
  kmz/        KML writers, feature budget, coarsening, size estimate
apps/web/src/export/  dialog, progress, warnings
fixtures/exports/     expected files or hashes per export, per audience mode
tools/generators/     TLE and OEM validation harness (python-sgp4, Orekit)
```

## 7. Work packages

### W8.1 PDF report (L)

| Task | Detail |
| --- | --- |
| View model | Every number is a token bound to an engine field (D53) |
| Depth | Engineer, Business and Hobbyist variants (PRD 6.3, 12) |
| Content | The sections listed in PRD 12 |
| Numbers | No literals in templates (D53) |
| Gate | P8-7 |

### W8.2 CSV bundle (M)

| Task | Detail |
| --- | --- |
| Encoding | UTF-8 with BOM so Excel reads names correctly |
| Format | RFC 4180, zipped (PRD 12) |
| Headers | Unit in every header (PRD 12) |
| Round trip | Numbers re-parse to the same value (P8-6) |
| Gate | P8-6 |

### W8.3 TLE (M)

| Task | Detail |
| --- | --- |
| Elements | Mean motion from the design, e = 0, argument of perigee 0, mean anomaly = argument of latitude at epoch, RAAN at epoch. B* zero, placeholder catalogue numbers | 
| Checksums | Valid per line (PRD 12) |
| Validation | Parsed by python-sgp4 in CI (P8-1) |
| Gate | P8-1 |

### W8.4 OEM (M)

| Task | Detail |
| --- | --- |
| Formats | KVN and XML (PRD 12) |
| Step | 60 s from the Tier 2 propagator |
| Header | States the J2 model explicitly (PRD 12) |
| Validation | XML against the CCSDS schema, KVN in Orekit, states compared (P8-2) |
| Gate | P8-2 |

### W8.5 Static KMZ (L)

| Task | Detail |
| --- | --- |
| Content | Targets, gateways, footprints at one epoch, one ground track per plane, orbit rings, heatmap image (PRD 12) |
| Time | No TimeStamp, TimeSpan or gx:Track; the writer refuses them (PRD 12.2) |
| Budget | Under 10,000 features, coarsening in the order of D54, warning when applied |
| Altitude | Orbit rings absolute, ground tracks and footprints clamped (PRD 12.2) |
| Gates | P8-3, P8-5 |

### W8.6 Animated KMZ (L)

| Task | Detail |
| --- | --- |
| Tracks | One gx:Track per satellite, monotonic timestamps (PRD 12.2) |
| Footprints | TimeSpan per step, sampled at 60 s or coarser (D56) |
| Duration | Default 2 h at 30 s, maximum 24 h, width widened when needed (PRD 12.2) |
| Size | Uncompressed size computed before writing; warn and widen above 50 MB (D56) |
| Labels | Menu, file name, document name and first description line per PRD 12.1 |
| Gates | P8-4, P8-5 |

### W8.7 Export dialog (S)

| Task | Detail |
| --- | --- |
| Menu | Six items with the PRD 12.1 wording, including the "Requires Google Earth Pro" badge |
| File names | Exactly as PRD 12.1 |
| Progress | Long exports report progress and can be cancelled |
| Gate | manual plus P8-4 |

## 8. Gate matrix

| Gate | PRD pass criterion (PRD 14, Phase 8) | Implementation | Source |
| --- | --- | --- | --- |
| P8-1 | TLE checksums valid; parsed by python-sgp4; position at epoch within 10 km | Validation harness in CI (D55) | PRD 12 |
| P8-2 | OEM XML validates against the CCSDS schema; KVN loads in Orekit; states within 1 m | Both formats from the same samples | PRD 12 |
| P8-3 | Static KMZ is valid KML 2.2 with zero TimeStamp, TimeSpan or gx:Track; under 10,000 features | Writer refuses time elements; feature count asserted (D54) | PRD 12.2 |
| P8-4 | Animated KMZ has one gx:Track per satellite, monotonic timestamps, and the PRD 12.1 labels | Structural check plus label assertion | PRD 12.1, 12.2 |
| P8-5 | Manual acceptance: static opens in Google Earth web and Pro; animated plays in Pro | Signed checklist each release | PRD 12.1 |
| P8-6 | CSV parses per RFC 4180, units in headers, numbers round-trip | Parse and compare | PRD 12 |
| P8-7 | PDF page snapshots per audience mode; every number matches its engine field | SVG token parse and compare (D53) | PRD 12 |

## 9. Budgets

| Budget | Limit | Source |
| --- | --- | --- |
| Static KMZ features | Under 10,000 | PRD 12.2 |
| Animated KMZ size | Warn above 50 MB uncompressed | PRD 12.2 |
| Animated duration | Default 2 h at 30 s, maximum 24 h | PRD 12.2 |
| OEM step | 60 s | PRD 12 |

## 10. Risks

| Risk | Effect | Control | Source |
| --- | --- | --- | --- |
| Google Earth behaviour changes | KMZ files stop opening or playing | Manual acceptance each release; the static file is the fallback | PRD 17.1 |
| Report numbers drift from engine fields | Wrong figures in a client document | Token-only view model and the SVG token comparison (D53) | PRD 12 |
| Large constellations exceed the feature budget | Static file will not import | Coarsening order and a visible warning (D54) | PRD 12.2 |
| TLE epoch mistakes | Positions off by kilometres | Mean elements at epoch, asserted by python-sgp4 (D55) | PRD 12 |
| Animated file too large to play | Poor demo in a meeting | Size computed before writing, step widened (D56) | PRD 12.2 |

## 11. Exit checklist

1. P8-1 to P8-7 pass, tagged `@gate-P8`, with evidence in `docs/phase-8-evidence.md`.
2. All six exports exist with the exact PRD 12.1 labels and file names.
3. The manual Google Earth checklist is signed for the release.
4. D53 to D56 recorded in `docs/decisions.md`.
5. Phase 9 plan reviewed before Phase 9 starts.

## 12. Open questions

| Question | Proposal | Blocks |
| --- | --- | --- |
| Which PDF layout engine? | Hand-built SVG pages, so no extra dependency and the token model stays intact | W8.1 |
| Is the coverage heatmap in KMZ a raster image or vector cells? | A single ground overlay image, far cheaper in features | W8.5 |
| Do we print "Estimated" or "Verified" in the report? | Print the badge state and the verification date | W8.1 |
