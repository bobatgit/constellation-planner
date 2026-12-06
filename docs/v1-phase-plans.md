# V1 phase plans

Version 1.0 · 6 December 2026 · Companion to `PRD.md` section 14.

Phase 0 is complete; its plan and evidence stay in `docs/phase-0-plan.md` and `docs/phase-0-evidence.md`. Phase 1 has a detailed plan in `docs/phase-1-plan.md`. This document gives every V1 phase a goal, work packages, gates, decisions and exit criteria, so the whole programme can be read in one place.

## Scope rule

V2 is **out of scope**. It may not start until V1 has run in field use for at least six months and the CEO approves it. No V2 code, crate, installer or Tauri scaffold is written before both conditions hold. See D28.

The only V2 obligations during V1 are architectural, and they are already enforced: pure engine, one `EngineClient` boundary, language-agnostic JSON fixtures, flat binary tables (PRD section 16.2).

## Phase overview

| # | Phase | Depends on | Gate count |
| --- | --- | --- | --- |
| 0 | Foundations | — | P0-1 to P0-7, done |
| 1 | Map and inputs | 0 | P1-1 to P1-14 |
| 2 | Geometry and coverage engine | 0, runs beside 1 | P2-1 to P2-11 |
| 3 | Solver and live results | 1, 2 | P3-1 to P3-9 |
| 4 | Communications | 3 | P4-1 to P4-9 |
| 5 | Payload, bus, ground, terminal | 4 | P5-1 to P5-8 |
| 6 | 3D globe and time | 3, runs beside 4 and 5 | P6-1 to P6-5 |
| 7 | AI assistant | 5 | P7-1 to P7-8 |
| 8 | Exports | 6, 7 | P8-1 to P8-7 |
| 9 | Hardening and V1 release | 8 | P9-1 to P9-9 |

A phase starts only when every phase it depends on has passed its gate.

## Standing rules for every phase

These come from Phase 0 and are not re-argued.

| Rule | Reason |
| --- | --- |
| CI jobs fetch with `git init --object-format=sha256`; never `actions/checkout` | The repository uses SHA-256 object ids (D9) |
| Read job logs, never the run badge | A cancelled duplicate run once looked like a success |
| Optional wiring fails loudly with the resolved path | A silent `existsSync` guard turned a path bug into a distant 404 |
| A work package ends with `pnpm verify`, not one test file | An unlinted file reached `main` |
| New numeric comparison ships a JSON fixture | V2 Rust must pass the same fixture |
| Schema change means version bump, migration and fixture | The chain is the only way old files keep working |
| Container proven in CI only | Docker is not installed here (D20) |
| Performance measured on the reference machines, not this host | This host has 12 cores and flatters results |

Each phase ends with `docs/phase-<n>-evidence.md`: gate results, job names, timings, hashes, and the exit checklist item by item.

---

## Phase 1 · Map and inputs

**Goal:** every input in PRD section 2 is enterable, validated, defaulted and persisted.

Detailed plan: `docs/phase-1-plan.md`. Ten work packages, W1.1 to W1.10.

| Area | Content |
| --- | --- |
| Map | MapLibre on a local PMTiles file, local style, fonts, attribution, labels in local and English |
| Drawing | Point with radius, polygon, region, corridor, with edit handles |
| Table | Target table, full keyboard entry |
| Imports | GeoJSON, KML and KMZ, CSV, XXE-safe |
| Search | Place type-ahead over the server index |
| Paste | Coordinates, map links, Plus Codes, MGRS and UTM, short-link expansion |
| Forms | Every input with units, ranges, defaults and "Assumed" badges |
| State | Zustand, undo and redo, IndexedDB autosave, `.cplan` |
| Readiness | Level only |

**Decisions open:** the map fixture (one small public extract committed, see the amendment in the Phase 1 plan), geodesic maths home, search index technology, four-browser cadence.

**Exit:** P1-1 to P1-14 pass; app works with the network blocked apart from the short-link route; keyboard entry passes; bundle budget holds after MapLibre.

---

## Phase 2 · Geometry and coverage engine

**Goal:** the engine sizes a constellation geometrically and proves its coverage.

**Work packages**

| ID | Deliverable |
| --- | --- |
| W2.1 | Constants, frames (ECI, ECEF, GMST), coverage geometry: nadir angle, central half-angle, slant range, footprint area, period |
| W2.2 | Sizing: streets of coverage, equatorial ring, GEO slots, latitude dwell density |
| W2.3 | Walker atlas: offline brute-force generator, runtime lookup, table manifest entry |
| W2.4 | J2 secular propagator, Time step = min(30 s, min contact ÷ 8) |
| W2.5 | Fibonacci evaluation grid, clipped to targets, capped at 5,000 points with a coarsening warning |
| W2.6 | Tier 2 visibility in a worker pool with spatial hashing, coverage statistics, windows-mode search |

**Gates**

| Gate | Pass criterion |
| --- | --- |
| P2-1 | Golden geometry within 10⁻⁶ relative of the oracle |
| P2-2 | Iridium-like case: 780 km, ε 8.2°, polar, N = 1 gives 6 planes × 11 = 66 |
| P2-3 | Equatorial ring 8,062 km, ε 10°, to ±45° gives 6 satellites |
| P2-4 | Three GEO slots 120° apart cover all longitudes to ±50.4° (±0.2°) |
| P2-5 | Propagator versus Orekit numerical J2 over 24 h: ≤ 20 km LEO, ≤ 5 km MEO and GEO |
| P2-6 | Coverage statistics versus reference simulation on 10 scenarios: max gap ±max(30 s, 2%), time covered ±0.5 pp |
| P2-7 | Galileo-like 24/3/1 at 23,222 km, 56° shows ≥ 4 in view everywhere at ε 10° |
| P2-8 | Walker atlas: 50 random entries within 0.1° of brute force |
| P2-9 | Property tests, 10,000 cases each, no failure |
| P2-10 | Tier 1 geometry ≤ 20 ms; Tier 2 inside the section 13.1 budget |
| P2-11 | Identical inputs give bit-identical outputs |

**Decisions needed:** atlas size limit and fallback above T = 300; grid spacing default; whether the oracle runs in CI nightly or per push.

**Risks:** atlas generation cost; Tier 2 worker pool behaviour on low-end machines; Orekit in CI needs a JVM and pinned versions.

**Exit:** P2-1 to P2-11 pass; the engine has no DOM reachability and still passes P0-7.

---

## Phase 3 · Solver and live results

**Goal:** a full geometric answer appears live, with conflicts and choices explained.

**Work packages**

| ID | Deliverable |
| --- | --- |
| W3.1 | Reactive graph: input change, 150 ms debounce, cancel of a running solve |
| W3.2 | Readiness gating and the next-best-input suggestion from Tier 1 sensitivities |
| W3.3 | Conflict engine: rules C01–C13, ranked defaults, user reordering, override log |
| W3.4 | Candidate generator, Pareto filter, trade-off set of 3–5, weighted recommendation |
| W3.5 | Tier 2 orchestration: progressive coarse then full, cancellable, "Estimated" to "Verified" or "Differs" |
| W3.6 | Advisor rules G01–G10, guidance cards with Apply |
| W3.7 | Layout locks, manual edits, re-solve and re-verify |
| W3.8 | Map layers: footprints, ground tracks, satellites-in-view and max-gap heatmaps, uncovered hatching, time scrubber |

**Gates**

| Gate | Pass criterion |
| --- | --- |
| P3-1 | Every conflict rule fires on its fixture with the expected override and alternative; reordering flips the outcome |
| P3-2 | Physics never relaxed; a number beats a category; the smallest relaxation is chosen |
| P3-3 | Pareto set has no dominated member, size 3–5, recommended has the top weighted score, on 1,000 random scenarios |
| P3-4 | Tier 1 versus Tier 2 within ±1 plane or ±15%, otherwise shown as "Differs" |
| P3-5 | Editing ε live: results ≤ 100 ms p95, no stale result after cancel |
| P3-6 | No Compute button: add a target and a coverage type, solution within 1 s of the last input |
| P3-7 | "Prefer my input" moves the ranking and re-solves |
| P3-8 | Every advisor rule fires on its fixture and on none of 30 clean fixtures |
| P3-9 | Map layer visual regression within 0.1% of pixels |

**Decisions needed:** default in-orbit spares (1 per plane LEO and MEO, 0 GEO per PRD 17.2); candidate budget and pruning order; whether "Differs" blocks export.

**Risks:** Tier 1 and Tier 2 disagreement rate; solver latency while dragging; visual regression flakiness across GPUs.

**Exit:** P3-1 to P3-9 pass; the first full answer exists end to end.

---

## Phase 4 · Communications

**Goal:** the design closes its links and sizes its capacity.

**Work packages**

| ID | Deliverable |
| --- | --- |
| W4.1 | Band table: allocations by ITU region, up/down pairs, channel presets, PFD and EPFD flags |
| W4.2 | ITU-R models with bundled maps: P.618, P.676, P.840, P.837 to P.839, P.453, P.836 |
| W4.3 | Link budgets forward and return, worst case and zenith, bent-pipe composition, direct-to-device |
| W4.4 | MODCOD selection and the Shannon check |
| W4.5 | Capacity graph: solve for any one unknown, fixed-point iteration ≤ 5, trade-off curves |
| W4.6 | Terminal and gateway presets, with overrides |
| W4.7 | Comms conflict and advisor rules |

**Gates**

| Gate | Pass criterion |
| --- | --- |
| P4-1 | ITU-R validation examples within 0.1 dB with full-resolution maps |
| P4-2 | Within 0.5 dB with the bundled 0.5° maps, deviation documented |
| P4-3 | 12 link budgets versus a verified spreadsheet within 0.1 dB per line item |
| P4-4 | Chosen MODCOD is the most efficient that meets the margin, on every table case |
| P4-5 | Capacity solve-for round trip within 10⁻⁹ relative, for every unknown |
| P4-6 | Inputs above the Shannon limit are flagged and never shown as feasible |
| P4-7 | Regulatory warnings correct for allocation cases in Regions 1, 2 and 3 |
| P4-8 | Rain loss never falls as availability rises; margin never rises as ε falls, 10,000 cases each |
| P4-9 | Link-only edit ≤ 50 ms p95 including ITU-R lookups |

**Decisions needed:** which ITU-R maps ship at full resolution; handbook defaults for polarisation and roll-off; whether the spreadsheet oracle is published.

**Risks:** map bundle size; ITU-R licence documentation; direct-to-device parameter uncertainty (PRD 17.1).

**Exit:** P4-1 to P4-9 pass; the link budget is complete for both directions at both elevations.

---

## Phase 5 · Payload, bus, ground segment, terminal

**Goal:** every output in PRD section 3 is produced.

**Work packages**

| ID | Deliverable |
| --- | --- |
| W5.1 | Beams and antennas: beam diameter, count with hexagonal packing, RF and DC power |
| W5.2 | Eclipse, solar array, battery, depth of discharge |
| W5.3 | Mass parametrics, bus fractions, propellant from the rocket equation with a ΔV budget |
| W5.4 | Gateway placement: greedy set cover over land candidates, capacity count, site-diversity pairs |
| W5.5 | Bent-pipe visibility check in Tier 2 |
| W5.6 | Store-and-forward latency and storage simulation, gateway contact schedule |
| W5.7 | End-user device requirements with Critical, Recommended and Warning tags |
| W5.8 | Remaining conflict and advisor rules |

**Gates**

| Gate | Pass criterion |
| --- | --- |
| P5-1 | Solar array, battery and propellant within 10% of SMAD worked examples |
| P5-2 | Eclipse duration versus Orekit shadow model within 30 s across a β sweep |
| P5-3 | Tier 2 confirms a satellite sees both the user point and a gateway for ≥ 99.9% of time steps, else flagged |
| P5-4 | Gateway count within 1.3× the integer-program optimum on 20 small fixtures |
| P5-5 | Store-and-forward latency within one time step and storage within ±1% of an independent simulation |
| P5-6 | Terminal outputs within 0.1%, angles within 0.05°, for 10 cities |
| P5-7 | Every requirement row carries the section 3.8 tag, snapshot match |
| P5-8 | An ocean corridor with bent-pipe triggers C06 and switches to store-and-forward |

**Decisions needed:** SMAD editions to cite; land-mask resolution for gateway candidates; whether propellant uses a fixed ΔV table per orbit class.

**Risks:** coarse parametrics mislead budgets (mitigated by the ±30% band); gateway set cover quality; store-and-forward simulation cost.

**Exit:** P5-1 to P5-8 pass; the design sheet is complete for all three link types.

---

## Phase 6 · 3D globe and time

**Goal:** users watch the constellation move in sync with the map. Runs beside Phases 4 and 5.

**Work packages**

| ID | Deliverable |
| --- | --- |
| W6.1 | Lazy-loaded CesiumJS with bundled imagery, no Cesium ion token |
| W6.2 | CZML from engine output: satellites, orbits, footprints, gateways |
| W6.3 | Shared time scrubber across 2D and 3D |
| W6.4 | Level of detail for large constellations |
| W6.5 | WebGL2 fallback to the 2D map with a clear message |

**Gates**

| Gate | Pass criterion |
| --- | --- |
| P6-1 | Globe is lazy-loaded; initial JavaScript stays ≤ 1.5 MB gzip |
| P6-2 | 2,000 satellites animate at ≥ 30 fps on the reference machine |
| P6-3 | Scrubber sync: positions on globe and map match the engine within 1 px at default zoom |
| P6-4 | Visual regression within 0.5% of pixels at fixed epochs |
| P6-5 | With WebGL2 disabled: clear message, 2D map fully works |

**Decisions needed:** imagery source and its licence; CZML update rate; whether the globe is default on capable machines.

**Risks:** bundle pressure on the initial load; frame rate on integrated graphics; imagery licensing.

**Exit:** P6-1 to P6-5 pass; the globe is optional and never blocks the first answer.

---

## Phase 7 · AI assistant

**Goal:** the four AI roles work with any configured provider and never invent numbers.

**Work packages**

| ID | Deliverable |
| --- | --- |
| W7.1 | Provider interface and adapters: Anthropic, OpenAI, Gemini, OpenAI-compatible |
| W7.2 | Relay routing, CORS, rate limits, no body or key logging |
| W7.3 | Key handling: memory for the session, optional device storage with a warning |
| W7.4 | Engine tool layer: get_project, run_solver, evaluate_layout, link_budget, geocode, propose_patch |
| W7.5 | Four roles: plain-language input, improvement, challenge, explanation |
| W7.6 | Number provenance: field tokens plus a checker for free-typed numbers |
| W7.7 | Consent, "What's shared" drawer, cost cap, cancel |
| W7.8 | Eval suites: 40 prompts per role, recorded mocks in CI, live nightly |

**Gates**

| Gate | Pass criterion |
| --- | --- |
| P7-1 | Every adapter passes the same contract suite: streaming, tools, errors, cancel |
| P7-2 | No bodies or keys in logs; rate limit enforced |
| P7-3 | 40 plain-language prompts: 100% schema-valid, ≥ 90% field-level exact |
| P7-4 | Every displayed suggestion re-run through the engine, deltas from the engine, 100% |
| P7-5 | Provenance checker flags 100% of 50 seeded wrong numbers |
| P7-6 | Challenge output covers ≥ 90% of checklist categories on 10 designs |
| P7-7 | Prompt-injection fixtures trigger no tool call and no patch |
| P7-8 | With no key or offline, AI is disabled with the reason and every core flow still passes |

**Decisions needed:** default model per role; whether transcripts are saved by default (opt-in per PRD 11); local provider presets to document.

**Risks:** provider API drift; prompt-injection through imported names; AI latency versus the 200 ms solve.

**Exit:** P7-1 to P7-8 pass; no AI feature is required to produce a design.

---

## Phase 8 · Exports

**Goal:** all six exports are valid in their target tools.

**Work packages**

| ID | Deliverable |
| --- | --- |
| W8.1 | PDF report in three audience depths, with the number-from-engine rule |
| W8.2 | CSV bundle, UTF-8 with BOM for Excel, units in every header |
| W8.3 | TLE writer with valid checksums |
| W8.4 | CCSDS OEM in KVN and XML from the Tier 2 propagator |
| W8.5 | Static KMZ with no time elements |
| W8.6 | Animated KMZ with gx:Track and a time slider |
| W8.7 | Export dialog with the mandates of PRD 12.1 on labels and file names |

**Gates**

| Gate | Pass criterion |
| --- | --- |
| P8-1 | TLE parses in python-sgp4; position at epoch within 10 km |
| P8-2 | OEM validates against the CCSDS schema, loads in Orekit, states within 1 m |
| P8-3 | Static KMZ is valid KML 2.2, zero TimeStamp, TimeSpan or gx:Track, under 10,000 features |
| P8-4 | Animated KMZ has one gx:Track per satellite with monotonic timestamps; labels, file name and document name match PRD 12.1 |
| P8-5 | Manual acceptance: static opens in Google Earth web and Pro, animated plays in Pro |
| P8-6 | CSV parses per RFC 4180, units in headers, numbers round-trip |
| P8-7 | PDF page snapshots per audience mode; every number matches its engine field |

**Decisions needed:** PDF layout engine; whether the PDF carries charts as SVG or raster; KMZ footprint coarsening rule.

**Risks:** Google Earth behaviour changes; PDF numbers drifting from engine fields; large constellations and the feature budget.

**Exit:** P8-1 to P8-7 pass; the six-month manual checklist for Google Earth is signed each release.

---

## Phase 9 · Hardening and V1 release

**Goal:** a release candidate that meets every budget and serves all three user groups.

**Work packages**

| ID | Deliverable |
| --- | --- |
| W9.1 | Performance tuning against section 13.1 on the reference machines |
| W9.2 | Accessibility pass to WCAG 2.2 AA |
| W9.3 | Security review, dependency audit, relay penetration test |
| W9.4 | Cross-browser QA across Chrome, Edge, Firefox, Safari |
| W9.5 | In-app help, documentation, feedback triage |
| W9.6 | Open-source release files: README, CONTRIBUTING, NOTICE, GPL-3.0, changelog |
| W9.7 | Deployment: container, compose, internal-network binding, health checks |

**Gates**

| Gate | Pass criterion |
| --- | --- |
| P9-1 | Every gate from Phases 0–8 green on the release candidate |
| P9-2 | All section 13.1 budgets met on the reference machines |
| P9-3 | The three key journeys pass end to end in four browsers |
| P9-4 | Every feedback issue triaged; no open high-severity UI/UX issue |
| P9-5 | No high or critical dependency finding; the two known highs cleared; every dependency GPL-3.0-compatible |
| P9-6 | WCAG 2.2 AA audit with no serious issue |
| P9-7 | Load test with 50 users: place search ≤ 100 ms p95, map responses ≤ 200 ms p95, relay overhead ≤ 300 ms p95 |
| P9-8 | Every result panel has an Explain view with formula, inputs and reference: 100% |
| P9-9 | NOTICE lists every data licence; no keys or generated data committed; a clean clone rebuilds the map file and place index |

**Decisions needed:** release versioning and tag scheme; support window; who signs the Google Earth manual checklist.

**Risks:** performance on low-end machines; accessibility debt from the map; Dependabot high findings; server sizing.

**Exit:** P9-1 to P9-9 pass, evidence recorded, and the release tag is cut.

---

## After release, before V2

| Step | Condition |
| --- | --- |
| Field use | V1 runs in real use for at least six months |
| CEO approval | Explicit approval to start V2 |
| Then, and only then | V2-A Rust engine, V2-B desktop shell, V2-C offline maps and search, V2-D offline AI, V2-E cut-over |

Anything learned in those six months that changes the engine contract is cheaper to fix in V1 than after the Rust port.
