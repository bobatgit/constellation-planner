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
