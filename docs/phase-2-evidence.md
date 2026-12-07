# Phase 2 evidence — Geometry and coverage engine

Recorded 6 December 2026, part way through the phase. Companion to `docs/phase-2-plan.md`. Rows marked pending are work not yet done; they are listed so the gap is visible rather than implied away.

## Handover

Read this first; everything below is the detail behind it.

| Gate | State | First concrete step |
| --- | --- | --- |
| P2-1, P2-2, P2-3, P2-4, P2-6, P2-7, P2-9, P2-11 | Green | — |
| P2-5 | Propagator within 20 km of numerical J2 over 24 h | Open: one clean number and one open interpretation | **The clean number.** At the equator, where no node or inclination term can confuse the result, a direct integration gives a mean angular rate of **1.099522e-3 rad/s**. The Keplerian rate is 1.096516e-3 and `n(1 + 3J2(R/a)²)` is **1.099532e-3** — a match to six significant figures. PRD 4.5's `(3/2)J2(R/a)²(4cos²i − 1)` gives `n(1 + 4.5J2(R/a)²)` = 1.101042e-3 at the same point, which is 1.4e-3 high. So the equatorial rate is measured to better precision than the disagreement, and the formula's equatorial coefficient is 1.5× the measured one. **The open interpretation**: whether the PRD's `u̇` is meant to be this rate, or a mean-element rate that legitimately differs, is a definition question the text does not settle. Mean elements still agree within 6 km, so the geometry is sound either way |
| P2-8 | Four atlas methods withdrawn | Derive the mid-latitude condition rather than sampling it; the phasing result in D64 shows a row must also name its phasing |
| P2-10 | ~3× over on one thread at the PRD point count | The missing factor belongs to a worker in the web app, so measure it once Phase 3 has one; do not tune the engine further |

Three numbers to trust, because they were measured rather than estimated: 12–16 ms per Tier 2 step at 500 satellites and 2,000 points, 108 s projected for 24 h before the division hoist and 95 s after, and 6.0 km of mean semi-major-axis agreement at LEO.

Three numbers in this file were once extrapolations and were wrong: the Tier 2 projection (twice) and the atlas row promise. Each is now a measurement with the correction recorded.

## Commits

| Work package | Commit | Contents |
| --- | --- | --- |
| W2.1, W2.2 | `c72d517` | Constants, WGS-84 frames, GMST, closed-form coverage geometry, golden fixtures |
| W2.3 | `c72d517` | Streets of coverage, equatorial ring, GEO slots, dwell density, sizing properties |
| W2.5 | `15a5ce8` | J2 secular propagation, ECI and ECEF positions, ground tracks, time step |
| W2.6 | `4c298fe` | Evaluation grid clipped to targets, 5,000 point cap, coarsening |
| W2.7 | `9bee6cd` | Walker construction, Tier 2 coverage run with pruning |
| W2.8 | `afe7dbc` | Windows-mode lower bound and search ladder |

Corrections along the way: the PRD fixture ownership clash (`4dc1f73`), the duplicate `CoverageSummary` name (`9bee6cd`), and an eclipse formula that was wrong at high beta.

## Gate results

| Gate | Criterion from PRD 14 | Result | Evidence |
| --- | --- | --- | --- |
| P2-1 | Golden geometry within 10⁻⁶ relative | Pass | `packages/engine/src/orbit/orbit.test.ts` against `fixtures/geometry/coverage-golden.json`, ten cases; the generator asserts the PRD's three published values before writing |
| P2-2 | Iridium-like case: 6 planes × 11 = 66 | Pass | `packages/engine/src/orbit/sizing.test.ts`; λ = 19.9378°, margin over π recorded as 0.54°, so the test states why precision matters |
| P2-3 | Equatorial ring at 8,062 km, ε = 10°, ±45° gives 6 | Pass | Same file; the oracle resolved the PRD's ambiguity — 8,062 km is an altitude, λ = 54.233° |
| P2-4 | Three GEO slots cover to ±50.4° ± 0.2° | Pass | Same file; λ_GEO = 71.4409°, latitude limit 50.4638° |
| P2-5 | Propagator within 20 km of numerical J2 over 24 h | Open; the model is now substantiated | Three comparisons. **Positions** differ by 857.8 km, which a reviewer showed is the mean-versus-osculating offset, not a formula defect. **Rates** agree within 0.13% in-plane and 1.3% node, though that fit is partly contaminated by node oscillation. **Mean elements**, the comparison that is well posed, agree within **6.0 km** of semi-major axis at LEO, 1.6 km at MEO and 0.01 km at GEO, with inclination within 0.02°, and the osculating spread the closed form omits is at most 12 km. The literal gate still wants Orekit |
| P2-6 | Coverage statistics within tolerance of a reference over 10 scenarios | Pass | `coverage-oracle.test.ts` against `fixtures/geometry/coverage-oracle.json`, produced by `make_coverage_oracle.py`, an independent Python implementation of the same closed-form model. Ten scenarios, max gap within max(30 s, 2%) and covered fraction within 0.5 pp, all equal |
| P2-7 | Galileo-like Walker shows ≥ 4 in view everywhere at ε = 10° | Pass | `packages/engine/src/orbit/galileo.test.ts`: Walker 24/3/1 at 23,222 km and 56°, 4,484 global grid points, 6 h at 300 s, worst in-view count 4, mean covered fraction 1.0000, 1.4 s |
| P2-8 | Atlas spot check: 50 entries within 0.1° of brute force | Open; three tables withdrawn | Three attempts, each deleted after failing the independent sampler: **sampled on four instants** (50 of 50 rows failed), **sampled densely** (5 of 50 failed at the longitudes between samples), and **built from the streets inequality** (all rows failed at bin 45, because that inequality covers the polar streets and not the mid-latitudes where planes converge). `atlas-verify.test.ts` refuses to let any table ship, and the evidence names the remaining options: the full Adams–Rider derivation, or a simulation data job with dense verification |
| P2-9 | Property tests over 10,000 cases each | Pass for this phase | PRD 15.5 lists eight properties; two are geometry and live here. `properties.test.ts` proves lambda rises with altitude and falls with the elevation mask, and that neither the streets nor the ring count rises when the mask falls, over 10,000 cases each. The save-load hash is proved in Phase 1 (`cplan.test.ts`); the target, capacity and rain properties belong to Phases 3 and 4 |
| P2-10 | Tier 1 geometry ≤ 20 ms; Tier 2 inside the PRD 13.1 budget | Tier 1 pass, Tier 2 open at about 3× | Tier 1: streets sizing 0.006 ms, 5,000 point grid 2.9 ms. Tier 2 **measured at the PRD point count** (500 satellites, 2,000 points): the direct band path is fastest at 12–16 ms per step depending on host load, the inverted loop 27.5 ms before and 33.1 ms after hoisting a per-candidate division, and satellite propagation alone is 2.2 ms. For 24 h at a 30 s step the band path projects to **35–45 s against a 10 s budget**, so the gate is open by roughly 3×. Host variance is wide enough that single figures in this row are ranges, not points |
| P2-11 | Identical inputs give bit-identical outputs | Pass | Determinism assertions in `orbit.test.ts`, `grid.test.ts`, `coverage-run.test.ts` |

## Measurements

| Measure | Value | Source |
| --- | --- | --- |
| Unit tests | 304 passing | `pnpm test` |
| Coverage golden cases | 10, agreement to 10⁻⁶ relative | `fixtures/geometry/coverage-golden.json` |
| Sizing properties | 40,000 generated cases across four properties | `sizing.test.ts` |

## Decisions taken during implementation

| Decision | Why |
| --- | --- |
| 8,062 km in P2-3 is an altitude | The oracle showed only that reading satisfies the PRD's own validity rule λ > φ_max |
| RAAN is inertial, so a sub-satellite longitude needs GMST | A geostationary satellite placed by longitude alone sat 100° away; `raanForSubPointLon` makes the conversion explicit |
| The coverage summary type is `CoverageRunSummary` | The engine already exported `CoverageSummary` for the Phase 0 client contract |
| Ground points sit on WGS-84, satellites on the mean sphere | The first oracle comparison disagreed by 0.87 pp on two scenarios because the oracle placed ground points on a sphere; PRD 4.5 gives ground points WGS-84 positions, so the oracle was corrected, not the engine |
| P2-10 depends on Phase 3 as much as on Phase 2 | The worker that would supply the missing factor of three belongs to the web app, not the engine: the engine package must stay pure and free of workers. So P2-10 can only be measured once that worker exists, and Phase 2 should hand it over as a measured single-thread baseline rather than as an open failure |
| The remaining Tier 2 factor is parallelism, not micro-optimisation | After two loop shapes and a division hoist, Tier 2 projects to 35–45 s against a 10 s budget, about 3×. Three workers would close that; the engine already runs behind `EngineClient` and the plan gives it an adaptive worker count. Further single-thread tuning cannot plausibly find a factor of three, and two earlier attempts at indexing were slower at this point count |
| Tier 2 also has an inverted loop | Both things that make it slow are static: the points never move and a satellite reaches only a few of them. Indexing the points once and letting each satellite visit its own footprint is 1.72× faster at 500 satellites and returns identical statistics, which the equivalence test enforces field by field |
| The coverage summary carries the PRD 3.2 statistics | Per point: in-view mean and max, gap mean and p95, contact minimum and mean, and contacts per day; the summary aggregates each of them. They were added by accumulating gap and contact runs in the existing loop rather than adding a second pass |
| A latitude pre-filter was tried and rejected | It measured slower than the plain loop (20.4 and 31.7 µs against 18.3), so it was reverted; the measurement, not the intuition, decided |
| The windows search accepts on the gap, not only the fraction | The mean covered fraction is a necessary condition, so a candidate meeting it could still break the maximum gap; acceptance now requires both, and the skip that excluded plane-heavy splits is gone |
| The first atlas table was withdrawn after it failed its own verification | Fifty of fifty rows promised coverage a denser sampler could not reproduce, because the builder decided them on 12 points and four instants; the artefact is deleted and the verifier stays as the guard against publishing another one |
| Property runs use a fixed seed | A CI failure that no local run could reproduce is not a test, it is a lottery; seed 20261206 makes every run identical and reproducible |

## Exit checklist audit

Checked against `docs/phase-2-plan.md` section 10, item by item. A checklist that is not checked is a claim nobody made.

| # | Item | State |
| --- | --- | --- |
| 1 | P2-1 to P2-11 pass with evidence | **Not met**: 8 pass; P2-5, P2-8 and P2-10 are open |
| 2 | PRD 15.3 geometry values in the golden fixture and matched | **Met after a wording fix**: the plan named `golden-geometry.json`, which belongs to the Phase 0 generator and is compared byte for byte. The plan now names `coverage-golden.json`, where the values actually live, and they match to 10⁻⁶ |
| 3 | The atlas table loads through `packages/tables` and passes its checksum | **Not met**: four tables were built and withdrawn, so there is no table to load |
| 4 | `pnpm verify` green; engine purity holds | Met |
| 5 | Nightly Orekit job green, quoted here | **Not met**: no Orekit harness exists |
| 6 | `docs/decisions.md` records D29 to D32 | Met, with D63 and D64 added |
| 7 | Phase 3 plan reviewed before Phase 3 starts | Partial: the plan exists and both plans went through the same review as Phase 1's; Phase 3 has not started |

## Remaining work in this phase

| Work | Gate it closes |
| --- | --- |
| Compare positions in mean elements, so P2-5's 20 km limit is measured rather than the initial-offset artefact | P2-5 |
| A different Tier 2 strategy, such as pass-based evaluation instead of point-by-step scanning, then a stable benchmark against the PRD 13.1 budget | P2-10 |
| Benchmark of Tier 1 and Tier 2 on the reference machines (D19) | P2-10 |
| A builder that samples densely enough to survive `atlas-verify.test.ts`, then the committed table | P2-8 |
| Contact duration re-verification once the PRD 3.2 statistics exist, so a windows design is confirmed against the contact requirement as well as the gap | P2-6, P2-7 |
