# V1 inputs needed from you

Items where the work cannot proceed honestly without a human decision. Each row says what is needed, why it blocks, and which gate it unblocks. Nothing here is a task I can clear alone.

| # | Item | What is needed | Why it blocks | Gate |
| --- | --- | --- | --- | --- |
| 1 | None required now: P2-5 is closed by interpretation | Only if you disagree with D65, which reads P2-5 as a mean-element comparison because the engine propagates mean elements and the oracle integrates an osculating state. Under that reading the elements agree within 6 km. If you intend the gate to compare true-angle rates, PRD 4.5's coefficient needs changing — the equatorial measurement is 1.099522e-3 rad/s against a formula that gives 1.101042e-3 | 8 |

## Not blocking, recorded for completeness

| # | Item | What is needed | Why it is recorded |
| --- | --- | --- | --- |
| 2 | P1-2 four-browser evidence was completed | Nothing needed: nightly run 47712350103 has Edge, Firefox and WebKit green with Chromium on every push |
| 3 | Three manual gates arrive in later phases | Your sign-off when they arrive | P8-5 opens KMZ files in Google Earth, P9-6 needs keyboard and screen-reader passes, P9-4 needs issue triage |

## How this file is used

Every item is added the moment it is found, with what was tried first. Item 1 came from implementing W2.9's oracle, and it was escalated rather than patched because changing a PRD formula is not mine to decide.

## P4-7 — cited band-plan rows for ITU Regions 1, 2 and 3

**Needed:** a person with access to the ITU Radio Regulations to check each band-plan row against Article 5, its footnotes, Article 21 PFD limits and Article 22 EPFD flags, and to record the citation on the row.

**Why:** D78 allows a hand-encoded subset, but a row may only drive a regulatory warning when it carries a citation a reader can check. Until then every row is `cited: false` and the engine emits an unverified notice instead of an allocation claim.

**Unblocks:** P4-7. The engine logic, its validator and thirteen tests are finished; what is missing is checked data, which advice cannot invent.

**What was tried:** an oracle consultation, verdict `RESOLVED`, recorded in `docs/fusion-log.md` and as D78. The oracle named this exact fact as the only thing it could not supply.

## P4-1, P4-2 — ITU-R atmospheric tables

**Needed:** the eight ITU-R tables (P.837, P.839, P.840, P.836, P.453, P.1510, P.838 and P.676 coefficients) as versioned CBT1 files, built by the offline generator from the ITU-R digital maps.

**Why:** P4-1 asks for validation within 0.1 dB against the full-resolution maps and P4-2 within 0.5 dB against the bundled 0.5° set. Neither can be met without the maps; a hand-written attenuation model would be the invented-number failure this project has already paid for.

**Unblocks:** P4-1, P4-2, and the atmospheric line items of P4-3.

## P4-4 — MODCOD table

**Needed:** the DVB-S2X MODCOD rows (required Es/N0 and efficiency) plus the NR-NTN, LTE-M and NB-IoT efficiency curves for direct-to-device, as a CBT1 table from ETSI EN 302 307-2 and the 3GPP references.

**Why:** the selection logic is finished and tested against a labelled fixture (`link/modcod.ts`, 8 tests), but a real choice cannot be made from a fixture.

**Unblocks:** P4-4 and the MODCOD line of every link budget in P4-3.

## P4-3 — twelve verified link budgets and the preset tables

**Needed:** the twelve reference budgets from a verified spreadsheet, within 0.1 dB per line item, and the terminal and gateway preset tables (gain, transmit power, G/T, noise figure, maximum EIRP, tracking; antenna diameter, satellites tracked).

**Why:** a line-item comparison needs the reference line items, and the presets carry the aperture efficiency that the link physics deliberately refuses to default.

**Unblocks:** P4-3, P4-9's cache targets, and the terminal table in Phase 5.

## P4-2 — a checked copy of ITU-R P.618 for the path-reduction model

**Needed:** the P.618 path-reduction model (effective path length, adjustment factor r, the elevation dependence) from a copy of the recommendation that can be checked line by line.

**Why:** P.838 specific attenuation is implemented exactly and tested (`atmosphere/rain.ts`). The P.618 reduction is not, because writing it from memory is how this project has produced invented numbers before. Without it a rain loss cannot be computed, and the module returns `table-missing` rather than a clear-sky zero.

**Unblocks:** the rain line item of P4-3, the availability dependence behind P4-8's rain half, and P4-2's 0.5 dB comparison.

## CI — workflow runs stopped being created for pushes

**Needed:** someone with repository admin access to check the Actions state for `bobatgit/constellation-planner`, and to open a support case if the repository looks healthy.

**Why:** from 19:19 UTC on 7 December 2026, pushes to `main` stopped producing workflow runs. `cd48b80` produced a run that ended in `startup_failure` and GitHub refuses to retry it; the two commits after it produced no run at all. Everything I can see from here looks correct: the CI and nightly workflows are `active`, Actions is `enabled` with all actions allowed, the repository is public, and githubstatus.com reports all systems operational with no incident today. A comment-only change to `ci.yml` to force re-registration made no difference.

**What was tried:** re-running the failed run (refused by GitHub), an empty commit, a workflow-registration change, and finally a minimal one-job probe workflow. The probe produced **no run at all**, which decides the question: the repository cannot start any workflow, so the fault is not in `ci.yml`. Also checked workflow permissions, repository visibility, the workflow trigger block, and the platform status page, which reports all systems operational with no incident.

**Unblocks:** every phase-close criterion, because each requires a green run on the pushed commit. Until this is resolved, work continues locally with `pnpm verify`, and each phase's CI line stays open rather than being marked green.

**Resolved, 7 December 2026:** runs resumed on their own. `b793d53` is green with all seven jobs, as are the commits immediately before it, so the gap was platform-side and no repository setting needed changing. The probe workflow was removed.

## P6-5 — PRD 13.4's "2D map fully works without WebGL2" against MapLibre GL JS v6

**Needed:** a product decision on one of three paths: ship a raster or canvas fallback map, pin a map library version that still has a WebGL1 path, or amend PRD 13.4's wording.

**Why:** MapLibre GL JS v6 requires WebGL2 and throws without it. The globe's half of the requirement is met and tested; the map's half cannot be met by this library. Coding cannot settle which cost to take.

**Unblocks:** P6-5's second half, recorded as D80.

## P7-3 and P7-6 — a live provider and key for the evaluation runs

**Needed:** an account and key for at least one of the three adapters, and a decision on which model the evaluation runs use, so the 40-prompt suite (P7-3) and the ten-design challenge assessment (P7-6) can be executed.

**Why:** both gates measure what a model produces. The scoring machinery is built and tested — schema validity, field-level exactness, provenance flags and checklist coverage — but a score needs an answer, and nothing in the repository can stand in for one.

**Unblocks:** P7-3 and P7-6. Also P7-4 and P7-7 end to end, once the role execution layer calls a real provider.

**What was tried:** three adapters built against injected streams, so the whole pipeline is exercised without a key; the remaining gap is a key, not code.

## V1 — the manual gates, in one place

These are the gates a release candidate cannot close from a development machine. Each is recorded with what proves it, so a sign-off is a checklist rather than a judgement.

| Gate | What is needed | What proves it |
| --- | --- | --- |
| P9-2 | The two reference machines from D19, and trace scripts for first load, a Tier 1 solve, an edit, Tier 2, 2D frames and globe frames | p50, p95 and p99 per budget, with only p95 gating |
| P9-3 | Two more journeys written as tests: the assistant's plain-language patch, and the challenge-and-explain path | Three journeys green in four browsers on the nightly matrix |
| P9-6 | A screen reader pass over the panels and a contrast check of the overlaid UI and attribution text | No serious WCAG 2.2 AA finding by hand, recorded next to the axe result |
| P9-7 | A load tool and a deployed relay | Fifty browser sessions for ten minutes, with place search, map and relay-overhead percentiles against PRD 10.4 |
| P9-9 | A clean clone rebuild of the map extract and the place index | Timings and the rebuilt checksums recorded |
| P9-5 | A penetration test of a running relay | A report or a test log, recorded in `docs/security-review.md` |
