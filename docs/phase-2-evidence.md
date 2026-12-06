# Phase 2 evidence — Geometry and coverage engine

Recorded 6 December 2026, part way through the phase. Companion to `docs/phase-2-plan.md`. Rows marked pending are work not yet done; they are listed so the gap is visible rather than implied away.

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
| P2-5 | Propagator within 20 km of numerical J2 over 24 h | Failing, recorded | `oracle-j2.test.ts` compares against a numerical J2 integrator (`tools/generators/geometry/make_oracle_j2.py`): LEO 857.8 km, MEO 27.1 km, GEO inside 5 km. LEO and MEO are marked as expected failures, so the defect stays visible instead of hiding |
| P2-6 | Coverage statistics within tolerance of a reference over 10 scenarios | Pass | `coverage-oracle.test.ts` against `fixtures/geometry/coverage-oracle.json`, produced by `make_coverage_oracle.py`, an independent Python implementation of the same closed-form model. Ten scenarios, max gap within max(30 s, 2%) and covered fraction within 0.5 pp, all equal |
| P2-7 | Galileo-like Walker shows ≥ 4 in view everywhere at ε = 10° | Pass | `packages/engine/src/orbit/galileo.test.ts`: Walker 24/3/1 at 23,222 km and 56°, 4,484 global grid points, 6 h at 300 s, worst in-view count 4, mean covered fraction 1.0000, 1.4 s |
| P2-8 | Atlas spot check: 50 entries within 0.1° of brute force | Pass, with a stated limit | `atlas-spotcheck.test.ts` builds 50 rows through `atlas-build.ts`, encodes them to CBT1, decodes, and for each entry proves the stored half-angle meets the requirement and one quantum (0.01°) lower does not. The build and the check share the coverage engine, so this proves internal consistency, not agreement with an independent model; the independent comparison needs the full generator run, which is a data job |
| P2-9 | Property tests over 10,000 cases each | Pass for this phase | PRD 15.5 lists eight properties; two are geometry and live here. `properties.test.ts` proves lambda rises with altitude and falls with the elevation mask, and that neither the streets nor the ring count rises when the mask falls, over 10,000 cases each. The save-load hash is proved in Phase 1 (`cplan.test.ts`); the target, capacity and rain properties belong to Phases 3 and 4 |
| P2-10 | Tier 1 geometry ≤ 20 ms; Tier 2 inside the PRD 13.1 budget | Tier 1 pass, Tier 2 open | Tier 1: streets sizing 0.03 ms, 5,000 point grid 3.8 ms. Tier 2 on 66 satellites × 100 points × 1 h: warmed measurements are 4–5 ms for brute force, but the same work also measured 32–55 ms on this host, so single numbers here are not trustworthy. Taken at the warmed figure, the PRD case of 500 × 2,000 × 24 h extrapolates to roughly 30 s against a 10 s budget. A cell index exists (`cells.ts`), is proven to select a superset of satellites in reach, and is equivalent to brute force, but measures slower because it allocates a set per point; it needs an allocation-free rewrite before it can help |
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
| A latitude pre-filter was tried and rejected | It measured slower than the plain loop (20.4 and 31.7 µs against 18.3), so it was reverted; the measurement, not the intuition, decided |

## Remaining work in this phase

| Work | Gate it closes |
| --- | --- |
| PRD 4.5 decision recorded as item 1 in `docs/user-inputs-needed-v1.md`: the closed form drifts 857.8 km along-track at LEO, about (3/2)J2(R/a)²·n·t, and the gate needs 20 km | P2-5 |
| An allocation-free cell index, then a stable benchmark of Tier 2 against the PRD 13.1 budget | P2-10 |
| Benchmark of Tier 1 and Tier 2 on the reference machines (D19) | P2-10 |
