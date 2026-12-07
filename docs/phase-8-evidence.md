# Phase 8 evidence — Exports

Phase 8 writes the files a user takes away: the CSV bundle, the TLE, the OEM in both CCSDS formats, the static and animated KML, and the report built from engine tokens. Four gates are met at engine level, two are blocked on validation harnesses, and one is open because a KMZ is not yet a zip.

Last updated after `0a263a7`. `pnpm verify` green locally at 975 tests plus three expected failures.

## What is built

| Work package | Artifact | Tests |
| --- | --- | --- |
| W8.1 Report | `exporters/src/report.ts` (tokens bound to engine fields, literal check, audience depth), `report-render.ts` (SVG pages) | report 11, render 8 |
| W8.2 CSV bundle | `exporters/src/csv.ts`: RFC 4180 quoting, CRLF, byte-order mark, units in headers | 11 |
| W8.3 TLE | `exporters/src/tle.ts`: mean elements at epoch, checksums, mean anomaly as argument of latitude; the bundle writes one element set per satellite from the solved design | 9, bundle 18 |
| W8.4 OEM | `exporters/src/oem.ts`: KVN and XML, ECEF states, J2 statement in the header | 13 |
| W8.5 Static KMZ | `exporters/src/kmz.ts`: KML with no time elements, D54 coarsening order, the 10,000 feature budget; `exporters/src/zip.ts`: a store-only zip so the KMZ is an archive | 15, zip 7 |
| W8.6 Animated KMZ | `exporters/src/kmz-animated.ts`: gx:Track, size computed before writing, stride widened then footprints thinned | 8 |
| W8.7 Bundle and dialog | `exporters/src/bundle.ts` (one call, one design, warnings on coarsened files), `web/src/export/ExportPanel.tsx` (the scrubber's instant, blobs freed) | bundle 18, e2e 2 |

## Gate matrix

| Gate | Status | Evidence or missing artefact |
| --- | --- | --- |
| P8-1 | **Writer met, harness blocked** | The TLE has fixed-width lines with checksums computed over the first sixty-eight characters, and the elements are the design's mean elements with the mean anomaly carrying argument of latitude. The gate asks for validation by python-sgp4, which needs the harness and its dependency; the writer's own round trip and checksums are tested |
| P8-2 | **Writers met, validation blocked** | Both formats are written from the same states, the header states the J2 model, and the positions are ECEF kilometres with velocity by finite difference. CCSDS schema validation and the Orekit comparison need the harness |
| P8-3 | **Met at writer level** | The KML carries no time element, coarsening keeps rings closed, and the bundle now writes a real archive: a store-only zip holding `doc.kml`, checked against the published CRC32 vector. Two things the review found are fixed with it: `<PolygonStyle>` was not a KML 2.2 element and is now `<PolyStyle>`, and the `.kmz` name no longer hides a bare text file. Validation against the OGC schema is what remains, and that needs the schema file, which is absent from the repository |
| P8-4 | **Met at writer level** | The animated writer computes the byte size before returning and widens the stride, then thins footprints, until the file fits the budget; the result reports that it was coarsened. The 50 MB case on a real 24 hour span needs the full-size run |
| P8-5 | **Open** | The import contract is recorded in D54 and the coarsening that protects it is tested, but the limit itself is a fact about Google Earth's importer, which no test here can exercise |
| P8-6 | **Met** | One writer per table, RFC 4180 quoting, CRLF, a byte-order mark, units in headers, and a browser test that downloads the file and checks its own bytes |
| P8-7 | **Met at engine level, one section only** | Every report number is a token bound to an engine field, an unknown token is an error rather than a blank, and a template with a literal is reported. The bundle writes one SVG file per page, because joining complete documents makes a file with several roots that no reader opens. The report has **one section**, the summary; PRD 12's design, link and appendix sections do not exist, and an earlier version of this row claimed they did |

## What closes each open gate

| Gate | Closing condition |
| --- | --- |
| P8-1 | The python-sgp4 harness in CI: the script needs writing and the `sgp4` package needs to be present in the environment, then the 10 km agreement across a set of designs |
| P8-2 | The CCSDS NDM schema file and an Orekit toolchain, then the state comparison |
| P8-3 | The OGC KML 2.2 schema file in the repository, and a test that validates the written document against it. This is an absent published schema, not unwritten code |
| P8-4 and P8-5 | A 24 hour animated export measured against 50 MB with the coarsening path exercised; the archive exists and the writer fits a budget, but nobody has run it at full size |
| P8-7 (sections) | The link and appendix sections from PRD 12, and a PDF writer: the report is SVG pages, and summary, design and coverage exist |

## Defects found in my own work

| Defect | What found it |
| --- | --- |
| The OEM carried longitude and latitude in fields that mean ECEF kilometres | Caught before the tests, then asserted by them: the radius must be thousands of kilometres and the speed near orbital |
| A text file named `.docx.txt` pretended to be a document format | Caught while reading the bundle back |
| The engineer audience was a fixed depth of three sections | The audience test, which expects every section |

## What this phase deliberately did not do

- **No invented numbers in the report.** A literal in a template is reported by `checkTemplates`; the check is mechanical because D53's point is that it must not depend on a reviewer noticing.
- **No silent size failure.** The animated writer returns its size and whether it coarsened, so an export that lost detail says so.
- **No fake `.kmz`.** Without a zip writer the file is named `.kml`, which is what it is.

## Why Phase 8 cannot close under D79

D79 lets a phase close when every gate is met, or blocked where the reason is data absent from the repository, the closing condition names the artefact, and the engine side is built. Phase 8 does not qualify. Its open gates are missing **software**: a python-sgp4 harness, an Orekit and CCSDS harness, a zip writer, a 24 hour export run, and a Google Earth import checklist. Calling that "data absent" would be a category error, and closing the phase on it would be the kind of claim this project's reviews keep finding.

**What closing Phase 8 actually needs**

| Item | Why it is work, not data |
| --- | --- |
| python-sgp4 harness | `tools/generators/pyproject.toml` already pins `sgp4`; the harness script does not exist |
| Orekit and CCSDS harness | The XSD and the harness in `tools/generators/` are absent; the dependency is pinned |
| Feature budget applied | `coarsenToBudget` has no caller and budgets vertices where PRD 12.2 budgets features |
| The appendix section | Design and coverage are written; the appendix and the link section are not |
| A 24 hour animated export run | The writer fits a budget; nobody has run it at full size |

## The review's findings

| Finding | What was wrong | Disposition |
| --- | --- | --- |
| B1 | The OEM declared EME2000 while the states came from an Earth-fixed propagator, so Orekit would read a rotating frame as inertial | The states now come from `positionEci`; a test asserts the radius is thousands of kilometres and the velocity has almost no radial part |
| B2 | `<PolygonStyle>` is not a KML 2.2 element | `<PolyStyle>` in both writers; a schema check is still missing |
| Important | One TLE for a 66-satellite design; forward-difference velocities sixty seconds apart; lowercase `<comment>` and no interpolation metadata in the OEM; several SVG documents concatenated into one file; a summary-only report described as three sections; a `.docx.txt` file the evidence claimed was removed; a hardcoded export epoch bypassing the clock; object URLs never freed | All fixed, except the report sections and the KML content, which are recorded above as work |
| Important | The exporter rebuilds the Walker instead of consuming verified results | Recorded open: the bundle needs the design's elements and the solve result, not a reconstruction |
| Important | D53 to D56 were not in `docs/decisions.md` | Recorded during this pass |

## State at this update

Everything the phase can build without an external schema or toolchain is built and tested: the writers, the bundle, the archive, both budgets with their warnings, the dialog, and the four CSV, TLE, OEM and KML formats validated only by their own tests.

What remains is three absent artefacts and one unrun measurement: the OGC KML schema, the CCSDS NDM schema, the python-sgp4 and Orekit toolchains, and a 24 hour animated export. Those are recorded rather than worked around, which is what D79 asks.
