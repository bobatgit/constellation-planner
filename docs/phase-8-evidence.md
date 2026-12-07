# Phase 8 evidence — Exports

Phase 8 writes the files a user takes away: the CSV bundle, the TLE, the OEM in both CCSDS formats, the static and animated KML, and the report built from engine tokens. Four gates are met at engine level, two are blocked on validation harnesses, and one is open because a KMZ is not yet a zip.

Last updated after `0a263a7`. `pnpm verify` green locally at 975 tests plus three expected failures.

## What is built

| Work package | Artifact | Tests |
| --- | --- | --- |
| W8.1 Report | `exporters/src/report.ts` (tokens bound to engine fields, literal check, audience depth), `report-render.ts` (SVG pages) | report 11, render 8 |
| W8.2 CSV bundle | `exporters/src/csv.ts`: RFC 4180 quoting, CRLF, byte-order mark, units in headers | 11 |
| W8.3 TLE | `exporters/src/tle.ts`: mean elements at epoch, checksums, mean anomaly as argument of latitude | 9 |
| W8.4 OEM | `exporters/src/oem.ts`: KVN and XML, ECEF states, J2 statement in the header | 13 |
| W8.5 Static KMZ | `exporters/src/kmz.ts`: KML with no time elements, D54 coarsening order | 11 |
| W8.6 Animated KMZ | `exporters/src/kmz-animated.ts`: gx:Track, size computed before writing, stride widened then footprints thinned | 8 |
| W8.7 Bundle and dialog | `exporters/src/bundle.ts` (one call, one design), `web/src/export/ExportPanel.tsx` | bundle 12, e2e 2 |

## Gate matrix

| Gate | Status | Evidence or missing artefact |
| --- | --- | --- |
| P8-1 | **Writer met, harness blocked** | The TLE has fixed-width lines with checksums computed over the first sixty-eight characters, and the elements are the design's mean elements with the mean anomaly carrying argument of latitude. The gate asks for validation by python-sgp4, which needs the harness and its dependency; the writer's own round trip and checksums are tested |
| P8-2 | **Writers met, validation blocked** | Both formats are written from the same states, the header states the J2 model, and the positions are ECEF kilometres with velocity by finite difference. CCSDS schema validation and the Orekit comparison need the harness |
| P8-3 | **Partial** | The KML carries no `TimeStamp` or `TimeSpan` anywhere, asserted by a test, and coarsening keeps rings closed in D54's order. A KMZ is a zip archive and no zip writer exists yet, so the bundle writes `design.kml` rather than pretending a text file is a `.kmz` |
| P8-4 | **Met at writer level** | The animated writer computes the byte size before returning and widens the stride, then thins footprints, until the file fits the budget; the result reports that it was coarsened. The 50 MB case on a real 24 hour span needs the full-size run |
| P8-5 | **Open** | The import contract is recorded in D54 and the coarsening that protects it is tested, but the limit itself is a fact about Google Earth's importer, which no test here can exercise |
| P8-6 | **Met** | One writer per table, RFC 4180 quoting, CRLF, a byte-order mark, units in headers, and a browser test that downloads the file and checks its own bytes |
| P8-7 | **Met at engine level** | Every report number is a token bound to an engine field, an unknown token is an error rather than a blank, and a template with a literal number is reported. The dialog renders the resolved report as SVG pages |

## What closes each open gate

| Gate | Closing condition |
| --- | --- |
| P8-1 | The python-sgp4 harness in CI, then the 10 km agreement across a set of designs |
| P8-2 | The CCSDS schema file and the Orekit harness, then the state comparison |
| P8-3 | A zip writer, so the bundle produces a real `.kmz` rather than a bare KML |
| P8-4 and P8-5 | The zip writer, then a 24 hour animated export measured against 50 MB with the coarsening path exercised |
| P8-7 (appendix) | The report's remaining sections from PRD 12; the summary, design and link sections exist, the appendix does not |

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
