# Phase 9 evidence — Hardening and the V1 release candidate

Phase 9 is the hardening pass and the release candidate. Five gates are met from this machine, two are met for their automated half only, and two need hardware or tooling this environment does not have. Every flag is named with what closes it.

Last updated after `885deb2`. `pnpm verify` green at 999 tests plus three expected failures, and it now includes the gate, release and licence checks.

## What is built

| Work package | Artifact | Evidence |
| --- | --- | --- |
| W9.1 Performance | Not built: scripted traces need the two reference machines from D19 | Blocked, see P9-2 |
| W9.2 Accessibility | `e2e/a11y.e2e.spec.ts`: axe on the shell and the results panel, and a keyboard entry point | 3 browser tests, no serious or critical finding |
| W9.3 Security | `pnpm audit --audit-level high` in the CI unit job, `tools/scripts/check-licences.mjs` in `pnpm verify`, and `docs/security-review.md` | No known vulnerabilities; 177 packages across 7 licence families, all allowed; the review states what it did not test |
| W9.4 Cross-browser | `e2e/journey.e2e.spec.ts`: the key journey in whatever browser runs the suite; the nightly matrix runs all four | Journey passes in Chromium; nightly covers Firefox, WebKit and Edge |
| W9.5 Help and feedback | `docs/user-guide.md`; `web/src/help/HelpPanel.tsx` (seven topics and the feedback link, in the right column and expanding inline); `web/src/help/feedback.ts` (a pre-filled issue with version and browser); `docs/feedback-log.md` | feedback 6, e2e 2 |
| W9.6 Release files | `CONTRIBUTING.md`, `CHANGELOG.md`, `LICENSE`, `NOTICE`, `README.md`, `tools/scripts/check-release.mjs` | Release check passes; it scans 371 tracked files for credentials |
| W9.7 Deployment and load | Deployment files exist from Phase 0; the load test is not built | Blocked, see P9-7 |
| W9.8 Explain coverage | `web/src/results/explain.ts` and the panel's explain view | Registry tests plus a browser test |

## Gate matrix

| Gate | Status | Evidence or missing artefact |
| --- | --- | --- |
| P9-1 | **Met** | `check-gates.mjs` reads the gate ids from the plans and requires every phase from 0 to 8 to carry a tagged test; it runs inside `pnpm verify`. It found three phases with no tag at all, which are now tagged |
| P9-2 | **Blocked** | The PRD 13.1 budgets are measured on both D19 reference machines with scripted traces. Neither the machines nor the trace scripts exist here; the only figures recorded are the Phase 3 browser measurements, 194 ms median and 344 ms p95 for one edit |
| P9-3 | **Partial, second and third journeys blocked** | One journey passes end to end and the nightly matrix runs it in four browsers. The other two are the assistant's plain-language patch and its challenge path, and both need a live provider: they cannot be written as meaningful tests without one, so they are the same person-blocker as P7-3 and P7-6 rather than an unwritten test |
| P9-4 | **Met, with a source of reports but none yet** | The log has its severity levels and triage rule, and the in-app feedback button now opens a pre-filled issue carrying the version and the browser, so reports have a route. There are none yet because the candidate has not been distributed, which the log says rather than dressing as a clean record |
| P9-5 | **Met for audit and licences, pen test flagged** | `pnpm audit --audit-level high` runs in the CI unit job and reports no known vulnerabilities; `check-licences.mjs` allows the permissive licences and MPL-2.0 with a reason each, and fails on anything unknown; `docs/security-review.md` records the surface it examined. The relay penetration test the plan names needs a deployed instance and a scanner, and is recorded in `docs/user-inputs-needed-v1.md` |
| P9-6 | **Automated half met** | axe reports no serious or critical finding on the shell or on the results panel with its explain view open, and the first Tab reaches a real control. A screen reader pass and contrast by eye need a person |
| P9-7 | **Blocked** | Fifty browser-level sessions for ten minutes (D58) needs a load tool and a deployment to point it at. The relay's limit and origin policy are tested; the load numbers are not measured |
| P9-8 | **Met** | Every figure the panel shows has an entry with a formula, its inputs and a reference to the PRD or a decision, a test asserts the registry covers the displayed figures, and a browser test opens the view |
| P9-9 | **Met for its checkable half** | The release files exist, NOTICE names every data licence, and no credential or generated data set is tracked. The claim that a clean clone rebuilds the map extract and the place index is a manual check, and the script says so instead of passing it |

## What closes each open gate

| Gate | Closing condition |
| --- | --- |
| P9-2 | The two D19 reference machines, plus trace scripts for first load, a Tier 1 solve, an edit, Tier 2, 2D frames and globe frames, reporting p50/p95/p99 |
| P9-3 | A provider and key, then the assistant's patch and challenge journeys as tests, so the nightly matrix covers three rather than one |
| P9-6 | A screen reader pass over the panels and a contrast check of the overlaid UI and attribution text |
| P9-7 | A load tool and a deployed relay, then fifty sessions for ten minutes with place search, map and relay-overhead percentiles |
| P9-9 | A clean clone rebuild of the map extract and the place index, recorded with its timings |

## What a V1 release candidate can claim

The engine, the interface, the relay, the exports and the release checks are built and tested, with 999 unit tests and a browser suite that covers the shell, the inputs, the table, the results panel, the globe, the assistant, the exports and the key journey.

It cannot claim the performance budgets, the load numbers, the full browser matrix on every push, or the manual accessibility pass. Those are flagged here and in `docs/user-inputs-needed-v1.md`, and none of them is presented as done.

## The review's blocking findings

| Finding | What was wrong | Disposition |
| --- | --- | --- |
| The audit was claimed in verify and was not there | I ran `pnpm audit` by hand and wrote that it was part of the chain; the chain is lint, typecheck, test, build, bundle and release, and none of them audit | The audit runs in the CI unit job, where the registry is reachable, and the claim says so |
| No security review existed | PRD 13.3 names one and the plan names `docs/security-review.md`; the file did not exist | Written: what was examined, what passed, and the two things it did not do, a penetration test of a running relay and anything about the deployment |
| The README denied the release | It said "Phase 0 complete: no feature is usable yet" | Rewritten to describe V1: what a user can do, what is flagged, and the commands that check it |
| W9.5's deliverables were missing and unflagged | No help panel, no user guide, and no feedback button, so P9-4's "met, vacuously" had no source of issues at all | All three exist, with seven topics, a pre-filled feedback link, and two browser tests |

## A real defect the CI failure exposed

The help tests passed locally and failed on the runner, and the reason was not the test. Playwright reported that the drawing toolbar's Redo button, inside the map pane, intercepted every click on the Help button: the top bar wraps at a narrower viewport, and the centre pane painted over the wrapped overflow. A keyboard user at that width could not have reached Help either.

Help now lives in the right column and expands inline, which removes the overlap by construction. The lesson is recorded here rather than in a commit message alone: a control in a wrapping bar is a control that can be covered, and only the runner's viewport showed it.
