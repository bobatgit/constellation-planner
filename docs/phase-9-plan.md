# Phase 9 Implementation Plan — Hardening and V1 release

Version 1.0 · 6 December 2026 · Companion to `PRD.md` section 14, Phase 9.

The purpose of Phase 9 is a release candidate that meets every budget, serves all three user groups, and can be published as open source without embarrassment. No new feature is built here; everything is measurement, repair and proof.

Phase 9 starts when P8-1 to P8-7 pass (PRD section 14).

---

## 1. Scope

| In scope | Out of scope |
| --- | --- |
| Performance tuning against PRD 13.1 on the reference machines | Any new feature or any change to PRD scope |
| Accessibility pass to WCAG 2.2 AA (PRD 13.4) | V2 work, which D28 blocks until six months of field use and CEO approval |
| Security review, dependency audit, relay penetration test (PRD 13.3) | |
| Cross-browser QA: Chrome, Edge, Firefox, Safari (PRD 13.4) | |
| In-app help and documentation | |
| Feedback triage through the in-app button (PRD 9.4) | |
| Open-source release files (PRD 14, Phase 9) | |
| Deployment: container, compose, internal network binding (PRD 10.4) | |

## 2. What earlier phases leave us

| Asset | Use in Phase 9 |
| --- | --- |
| Every gate test from Phases 0 to 8, tagged and in CI | P9-1 is their combined run |
| Benchmark harnesses from Phases 2, 3, 4 and 6 | Extended into the P9-2 trace suite |
| Bundle checks and the 1.5 MB budget (P0, P6) | Included in the performance pass |
| Health endpoint and container files (Phase 0, D20) | Load test target and deployment unit |
| NOTICE and licence records (Phase 0 onward) | The release check in P9-9 |
| Feedback button wiring (Phase 1) | The triage source for P9-4 |

## 3. Decisions

Put to the `oracle` agent through the pi-subagents extension on 6 December 2026.

### 3.1 Oracle consultations

| # | Question | Answer summary | Decision |
| --- | --- | --- | --- |
| Q1 | How do we make P9-2 reproducible rather than flaky, across two reference machines? | Scripted Playwright traces on both machines, same build, fixed epoch, warm caches, recording p50, p95 and p99, gating only on p95. Frame-rate gates run on real GPUs, never a software renderer. Traces are published in the evidence file, and CI gates on relative regression rather than absolute milliseconds | D57 |
| Q2 | What load-test setup fits P9-7 for 50 users with no accounts? | Fifty browser-level sessions doing realistic mixes: map browsing with range requests, place type-ahead, short-link expansion, relay calls. Ten sustained minutes, failing on any p95 breach or any 5xx. Health and memory growth tracked. A synthetic HTTP loop would skip browser overhead and misrepresent the map | D58 |
| Q3 | How should dependency findings be triaged when a fix needs a breaking major? | Fix by bump first. If a breaking major is required, assess exploitability in our usage before upgrading, and if unavoidable, upgrade in Phase 9 with the full gate suite as the safety net. Every waiver needs written justification; silence is not a waiver. GPL-3.0 compatibility is checked at adoption, not at release | D59 |
| Q4 | What can WCAG 2.2 AA meaningfully cover for a WebGL map? | Canvas content is out of scope. The honest scope is everything around it: keyboard access to every input and the target table, visible focus, contrast of overlaid UI and attribution, ARIA on panels, screen-reader paths for results, plus the PRD's own alternative, full keyboard-only target editing. Axe per panel plus manual keyboard and screen-reader passes | D60 |

### 3.2 Decisions recorded

| ID | Decision | Consequence |
| --- | --- | --- |
| D57 | Performance gates are scripted traces on both reference machines, gated on p95; CI watches relative regression | P9-2 is comparable between runs and machines instead of a coin flip |
| D58 | The load test is fifty browser-level sessions for ten minutes with realistic mixes | P9-7 measures what users do, not what a loop does |
| D59 | Dependency triage: bump, then exploitability assessment, then justified waiver in writing | The two categories in PRD 13.3 are cleared or explicitly argued, never ignored |
| D60 | Accessibility scope is the interface around the canvas, with keyboard parity as the substantive test | P9-6 is auditable rather than a rubber stamp |

### 3.3 Dependency state, measured not remembered

`pnpm audit` on 6 December 2026 reports **1 high, 7 moderate, 0 critical** across the workspace. An earlier note in this repository said 2 high and 10 moderate; that figure was wrong and has been corrected in `docs/phase-0-evidence.md`.

| Fact | Value |
| --- | --- |
| Findings | 1 high, 7 moderate |
| Location | Toolchain and transitive dependencies, not application code |
| Example | A `glob` finding under `@fastify/static`, fixed by a version bump |
| Release rule | No high or critical at release (PRD 13.3) |

Because audit counts drift weekly, the release candidate re-runs the audit and records the output on the day.

## 4. PRD deliverable to artifact map

| PRD section 14, Phase 9 builds | Artifact | Proved by |
| --- | --- | --- |
| Performance tuning (PRD 13.1) | `tools/perf/` traces and budgets | P9-2 |
| Accessibility pass (PRD 13.4) | Panel-by-panel axe suite, keyboard paths | P9-6 |
| Security review and pen test (PRD 13.3) | `docs/security-review.md`, relay test log | P9-5 |
| Cross-browser QA (PRD 13.4) | Playwright browser matrix | P9-3 |
| In-app help and documentation | `docs/user-guide.md`, in-app help panel | P9-3, P9-8 |
| Feedback triage (PRD 9.4) | Issue log with severities | P9-4 |
| Release files (PRD 14) | `README.md`, `CONTRIBUTING.md`, `NOTICE`, `LICENSE`, `CHANGELOG.md` | P9-9 |
| Deployment (PRD 10.4) | `Dockerfile`, `compose.yaml`, health checks, bind rules | P9-7 |

## 5. Work packages

### W9.1 Performance (L)

| Task | Detail |
| --- | --- |
| Traces | First load, Tier 1 solve, edit latency, Tier 2, 2D frames, globe frames (D57) |
| Machines | Both reference machines (D19) |
| Reporting | p50, p95, p99 recorded per budget; only p95 gates |
| Tuning | Profile first, then fix the top three costs only |
| Gate | P9-2 |

### W9.2 Accessibility (M)

| Task | Detail |
| --- | --- |
| Panels | axe on every panel, no serious or critical finding (D60) |
| Keyboard | Every input reachable, target table fully editable without a mouse (PRD 9.4) |
| Focus | Visible focus everywhere, no keyboard trap |
| Contrast | Overlaid UI and attribution text meet AA |
| Screen reader | Results panels have names, headings and live-region updates |
| Gate | P9-6 |

### W9.3 Security (M)

| Task | Detail |
| --- | --- |
| Audit | `pnpm audit` and licence check, no high or critical, all GPL-3.0 compatible (D59) |
| Relay | Penetration test: rate limit, CORS, range serving, no body logging (PRD 13.3) |
| Short links | Allow-list, redirect cap, private address refusal, timeout (PRD 13.3) |
| Imports | 50 MB cap, XXE-safe parsing, schema validation (PRD 13.3) |
| Gate | P9-5 |

### W9.4 Cross-browser QA (M)

| Task | Detail |
| --- | --- |
| Browsers | Last two versions of Chrome, Edge, Firefox, Safari (PRD 13.4) |
| Journeys | The three key journeys in PRD 1, empty project to export |
| Determinism | Same inputs give bit-identical results (PRD 13.4) |
| Gate | P9-3 |

### W9.5 Help and feedback (S)

| Task | Detail |
| --- | --- |
| Help | In-app help panel and `docs/user-guide.md` |
| Feedback | Pre-filled GitHub issue with app version, browser and optional screenshot (PRD 9.4) |
| Triage | Every issue triaged before release; no open high-severity UI or UX issue (P9-4) |
| Gate | P9-4 |

### W9.6 Release files (S)

| Task | Detail |
| --- | --- |
| Files | README, CONTRIBUTING, NOTICE, GPL-3.0 licence, CHANGELOG (PRD 14) |
| NOTICE | Every data licence listed, including imagery added in Phase 6 |
| Clean clone | Rebuild of the map file and place index documented and checked (P9-9) |
| Gate | P9-9 |

### W9.7 Deployment and load (M)

| Task | Detail |
| --- | --- |
| Container | One image, compose file, health check (PRD 10.4) |
| Binding | Internal network only, never public (PRD 10.4) |
| Load | Fifty browser-level sessions for ten minutes (D58) |
| Server sizing | 50 GB disk, 4 cores, 8 GB RAM proposal confirmed or amended (PRD 17.2) |
| Gate | P9-7 |

### W9.8 Explain coverage (S)

| Task | Detail |
| --- | --- |
| Crawl | Every result panel reached and checked for an Explain view (P9-8) |
| Content | Formula, inputs, assumptions and reference, linked to the engine function and its golden test |
| Gate | P9-8 |

## 6. Gate matrix

| Gate | PRD pass criterion (PRD 14, Phase 9) | Implementation | Source |
| --- | --- | --- | --- |
| P9-1 | All gate tests from Phases 0 to 8 on the release candidate | One run of the tagged suite | PRD 14 |
| P9-2 | All PRD 13.1 budgets met on the reference machine | Scripted traces, p95 (D57) | PRD 13.1 |
| P9-3 | The three key journeys, empty project to export, pass in four browsers | Playwright matrix | PRD 1 |
| P9-4 | Every feedback issue triaged; no open high-severity UI or UX issue | Issue log | PRD 9.4 |
| P9-5 | No high or critical dependency finding; every dependency GPL-3.0 compatible | Audit and licence scan (D59) | PRD 13.3 |
| P9-6 | WCAG 2.2 AA audit with no serious issue | axe plus manual passes (D60) | PRD 13.4 |
| P9-7 | 50 users: place search ≤ 100 ms p95, map ≤ 200 ms p95, relay overhead ≤ 300 ms p95 | Browser-level load test (D58) | PRD 10.4 |
| P9-8 | Every result panel has an Explain view with formula, inputs and reference | Automated crawl | PRD 9.4 |
| P9-9 | NOTICE lists every data licence; no keys or generated data committed; a clean clone rebuilds the map file and place index | Release check script | PRD 13.3 |

## 7. Performance budgets to meet

| Metric | Target | Source |
| --- | --- | --- |
| First load, globe excluded | ≤ 3 s on 50 Mbps, initial JavaScript ≤ 1.5 MB gzip | PRD 13.1 |
| Tier 1 full solve | ≤ 200 ms p95 | PRD 13.1 |
| One input edit to results | ≤ 100 ms p95; link-only ≤ 50 ms p95 | PRD 13.1 |
| Tier 2 verification | ≤ 10 s at 500 satellites × 2,000 points × 24 h; ≤ 2 s at 100 satellites | PRD 13.1 |
| 3D globe | ≥ 30 fps with 2,000 satellites | PRD 13.1 |
| 2D map with heatmap | ≥ 50 fps while panning and zooming | PRD 13.1 |

## 8. Risks

| Risk | Effect | Control | Source |
| --- | --- | --- | --- |
| Low-end machines miss the Tier 2 budget | Slow verification for some users | Progressive grid, sampling, adaptive worker count | PRD 17.1 |
| Accessibility debt from the map | P9-6 fails late | Keyboard parity is tested from Phase 1, not discovered here | PRD 13.4 |
| Audit counts drift between measurement and release | Wrong claim in the release note | Re-run on the release candidate and record the output | PRD 13.3 |
| Server sizing guessed | Load test fails or the machine is oversized | P9-7 decides, with the PRD 17.2 proposal as the starting point | PRD 17.2 |
| Google Earth manual checklist unsigned | Animated KMZ ships unproven | Signed each release as part of P8-5 and repeated here | PRD 12.1 |
| Scope creep during hardening | Release slips indefinitely | No feature work in this phase; anything new returns to the PRD | PRD 14 |

## 9. Exit checklist

1. P9-1 to P9-9 pass with evidence in `docs/phase-9-evidence.md`.
2. Every earlier gate still passes on the release candidate.
3. The release tag is cut with a changelog entry.
4. NOTICE, README, CONTRIBUTING and CHANGELOG are complete.
5. The Google Earth manual checklist is signed.
6. The internal-network deployment is proven with the container and compose file.
7. D57 to D60 recorded in `docs/decisions.md`.
8. The six-month field-use clock for V2 (D28) starts at release.

## 10. Open questions

| Question | Proposal | Blocks |
| --- | --- | --- |
| Release versioning scheme | Semantic versioning from 1.0.0, tags `v1.0.0` | W9.6 |
| Support window after release | Six months of fixes, matching the V2 gate | W9.6 |
| Who signs the Google Earth manual checklist? | The lead developer, per release | W9.4 |
| Server sizing | Confirm 50 GB disk, 4 cores, 8 GB RAM after P9-7 | W9.7 |
| Are waivers allowed for a high finding? | Only with written justification and CEO approval | W9.3 |
