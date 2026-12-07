# Fusion log

Every `oracle` consultation and every `fusion_reason` use is recorded here, per the goal's traceability requirement. One entry per blocker: the question, each oracle attempt with its verdict, why the oracle was insufficient when it was, what the fusion answer changed, and the decision it produced.

## Entries

### 2026-12-07 — Phase 3, finding 1: does the coverage type reach sizing?

**Blocker.** The reviewer showed that `requiredHalfAngleDeg` reads only the target extent and the elevation mask, so a 1-in-view and a 3-in-view request returned the same sized design. Gate P3-3 promises that the coverage type drives the layout, so the claim was false.

**Oracle attempts.** One. Verdict on the first reply: `RESOLVED`. The reply ruled that no analytic N-scaling law exists in the PRD, in the repository or in a citable source, and that a multiplicity factor would be an invented number. It prescribed the PRD's own path: measure the requirement with the engine's existing coverage run, exactly as the windows search already does.

**`fusion_reason`.** Not needed. The oracle resolved the item on the first attempt, so the loop did not escalate.

**Answer, in summary.** Add a continuous analogue of `searchWindows` that accepts a candidate when `worstInView >= N` measured over the target points; keep the existing streets, ring and GEO path for N = 1 so the fast path is untouched; wire windows mode through `requiredCoveredFraction` and `searchWindows`; and note that N changes per-candidate sizing, not the enumeration.

**Decision.** D67 in `docs/decisions.md`.

**Change made.** New `packages/engine/src/orbit/continuous.ts`, wired into the sizing path in `packages/engine/src/solver/candidates.ts`.

**Outcome.** Two tests, both failing before the change in the sense the reviewer described: the recommended size differs between 1-in-view and 3-in-view, and the three-in-view design really reports `worstInView >= 3` at 30 s steps. Resolution is proved by the green CI run on the pushed commit, per the goal's rule.

**Still open.** Windows mode is not yet wired to the fraction bound and the windows search, and the PRD's Walker atlas remains the prescribed method for N-fold Delta sizing; the measured ladder is a substitute that rides on P2-8.

### 2026-12-07 — Phase 3, findings 2 and 3: enumeration and the gate's 3-to-5

**Blocker.** The reviewer showed that enumeration was a six-row table: a typed altitude replaced every row's value, MEO and GEO could not reach the gate's three designs, and the P3-3 test asserted 1 to 5 rather than 3 to 5.

**Escalated?** No. Plan W3.4 specifies the ladders, the inclination sources and the budget exactly, so there was no open decision to put to the oracle. Recorded here because the goal requires a blocker that was not escalated to carry its reason.

**What was measured rather than assumed.** Sizing one geometry costs 13.66 us, inside the plan's 20 us budget, so the ladders were not the cost. Selection was: `scoreCandidate` rebuilt the frontier's normalisation on every comparison, which at 400 candidates cost 0.5 ms each. The scorer now precomputes it once, and a solve keeps 40 geometries by even spread, or 8 when each candidate needs a coverage trial.

**Decision.** D68.

**Outcome.** LEO and MEO offer 3 to 5 designs; GEO offers one and the test says why. The 10,000-run schema property test also failed twice for a budget reason, not a flake; it now carries an explicit 180 s budget.

### 2026-12-07 — Phase 4: where the band plan comes from

**Blocker.** The band plan table must carry Article 5 allocations, Article 21 PFD limits and Article 22 EPFD flags per region, but the ITU Radio Regulations are not in the repository, and inventing rows is the exact failure this project has already paid for twice.

**Oracle attempts.** One. Verdict on the first reply: `RESOLVED`. The answer ruled that P4-7 tests allocation *cases*, so a cited hand-encoded subset is acceptable, and that honesty does not depend on licensed access but on citation discipline: a row drives a warning if and only if it carries a checkable citation, with a mandatory footnote, per region.

**`fusion_reason`.** Not needed.

**Decision.** D78.

**Change made.** `packages/engine/src/bands/index.ts`: `cited` and `footnote` fields, `validateBandPlan`, and an unverified notice instead of an Article claim for an uncited row. Thirteen tests cover the lookups, the warnings and the citation rules.

**Person-blocker.** The oracle asked one fact the repository cannot answer: can a person consult the Radio Regulations to check the rows? Recorded in `docs/user-inputs-needed-v1.md`. P4-7 stays open until those cited rows exist; the engine side is finished.
