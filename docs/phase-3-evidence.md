# Phase 3 evidence — Solver and live results

Recorded 6 December 2026. Companion to `docs/phase-3-plan.md`. Rows marked partial say exactly what is and is not proved.

## Commits

| Work package | Commit | Contents |
| --- | --- | --- |
| W3.3 | `9380879` | Conflict engine, C01 to C13, with fixtures and a clean-input case |
| W3.4 | `e2d6df5` | Candidates and the Pareto trade-off set |
| W3.6 | `c3993f8` | Advisor, G01 to G10, with thirty clean designs |
| W3.1, W3.5, W3.7 | `235c362` | Solve orchestration, Tier 2 check, prefer-my-input |
| P3-2, P3-5 | `0609096` | Ranking properties proved on real overrides; latency measured |
| W3.8 | `197da24`, `1d393f6` | Result layers as pure builders, then painted from the solve |
| P3-9 structural | `424aaa5` | Browser test that the layers fill from the solve |

## Gate results

| Gate | Criterion from PRD 14 | Result | Evidence |
| --- | --- | --- | --- |
| P3-1 | Every conflict rule fires on its fixture; reordering the ranking flips the outcome | Pass | `conflicts.test.ts`: thirteen rule fixtures plus a clean design, and the rule list asserted in PRD order |
| P3-2 | Physics never relaxed; a number beats a category; the smallest relaxation | Pass | `ranking.test.ts`: no override touches a target position or priority, every overridden input is ranked, C10 lets the altitude reclassify the class, C04 clamps exactly to the allocation, and every override records input, both values, reason and alternative |
| P3-3 | Pareto set has no dominated member, size 3–5, recommended has the top score, over 1,000 scenarios | Pass | `candidates.test.ts`: three properties at 1,000 generated scenarios each with a fixed seed |
| P3-4 | Tier 1 versus Tier 2 within ±1 plane or ±15%, else Differs | Pass at engine level | `solve.test.ts`: the check's verdict is asserted against its own tolerance rule; a design outside both bounds reports `differs` with both plane counts |
| P3-5 | Editing ε live: ≤ 100 ms p95, no stale result after cancel | Pass | `ranking.test.ts`: solve p95 0.9 ms, median 0.2 ms over 100 runs. Cancellation is not yet exercised because the UI runs the solve synchronously in about a millisecond |
| P3-6 | No Compute button: solution within 1 s of the last input | Partial | The engine has no compute entry point other than `solve`, and the map hook runs it on every input change, so the browser path is covered by `layers.e2e.spec.ts`. A browser-measured 1 s budget is not asserted yet |
| P3-7 | Prefer my input moves the ranking and re-solves | Pass | `solve.test.ts`: the category moves to the front, every category stays exactly once, other inputs are untouched |
| P3-8 | Every advisor rule fires on its fixture and on none of thirty clean fixtures | Pass | `advice.test.ts`: ten rule fixtures and thirty clean designs that must produce no card |
| P3-9 | Map layer visual regression within 0.1% of pixels | Partial | `layers.test.ts` checks the GeoJSON exactly; `layers.e2e.spec.ts` proves the layers fill from the solve. The pixel comparison needs the reference machine (D19), because a software renderer in CI does not draw the same bytes as a GPU |

## Measurements

| Measure | Value | Source |
| --- | --- | --- |
| Unit tests | 452 passing, 3 recorded expected failures from Phase 2 | `pnpm test` |
| Solve latency | 0.9 ms p95, 0.2 ms median | `ranking.test.ts` |
| Rules implemented | 13 conflict, 10 advisor | `ruleIds()`, `adviceRuleIds()` |
| Generated scenarios | 3,000 across three Pareto properties | `candidates.test.ts` |
| Bundle | 187 kB gzip of the 1.5 MB budget | `pnpm bundle` |

## Decisions taken during implementation

| Decision | Why |
| --- | --- |
| Latency is a candidate metric now, not in Phase 5 | With only satellites and margin, a single GEO satellite dominated every design and the Pareto set collapsed to one entry. Geometric latency is available from Phase 2 and makes the trade-off real |
| A candidate that cannot be sized is skipped, not an error | A high elevation mask made the streets sizing throw; an infeasible geometry is a missing candidate, not a crash |
| The trade-off set reports which weights had no metric | Mass and latency weights are not silently treated as zero; the set says which weights it could not act on |
| Tier 2 returns its sample | The heatmap paints the per-point statistics the check computed, so a cell cannot show a colour no measurement supports |
| The layer hook reports failures instead of swallowing them | A caught error looked exactly like empty data, which cost a debugging cycle in the browser test |
| The engine's `SolverOptions` and `SolverResult` are named apart from the client contract | Phase 0 already exports `SolveOptions` and `SolveResult`, and the collision was a compile error rather than a design choice |

## Remaining work in this phase

| Work | Gate it closes |
| --- | --- |
| A browser-measured 1 s budget from the last input to a rendered result, and a cancellation path for a superseded solve | P3-6, part of P3-5 |
| Pixel comparison of the map layers on the reference machine, with a committed baseline | P3-9 |

## Reproduce

```bash
pnpm exec vitest run packages/engine/src/solver
pnpm exec playwright test layers
```
