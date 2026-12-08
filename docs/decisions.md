# Decisions

One entry per decision that later work depends on. Numbered in the order taken. Each entry states the decision, why, and what it replaces or rules out.

---

## D1 — CI runs on GitHub Actions

**Decided:** 6 December 2026. **By:** lead developer.

Phase 0 gate P0-1 needs hosted CI with lint, typecheck, unit, E2E, bundle-size and fixture jobs. GitHub Actions is the host.

**Why:** The repository is public, and PRD section 1 sends in-app feedback to a pre-filled GitHub issue, so the project already depends on GitHub being reachable. One host for code, issues and CI is simpler than two.

**Status of this reason:** the PRD names "CI" without naming a host (PRD section 14, Phase 0; P0-1). The choice of GitHub Actions is a project decision, not a PRD requirement. Nothing in the PRD prevents a different host later, because every job is a plain `pnpm` command.

**Ruled out:** GitLab CI, Jenkins, local-only pre-commit checks.

---

## D2 — Heavy offline data jobs are scripted now, run later

**Decided:** 6 December 2026. **By:** lead developer.

The zoom 0–12 PMTiles map cut and the GeoNames place-name index ship as scripts plus a runbook in Phase 0. The multi-hour runs happen when time allows, before the feature that needs them.

**Why:** Phase 0 needs a working pipeline, not 10–20 GB of artifacts. Keeping the runs out of the gate keeps CI fast and the repository small.

**Consequence:** the PRD repository rule still holds — generated data is never committed. `docs/runbook-data-jobs.md` records how to reproduce each job and its checksum.

---

## D3 — Python generators run in a pinned uv environment on Python 3.12

**Decided:** 6 December 2026. **By:** lead developer.

`tools/generators` is a uv project with a committed `uv.lock` and a pinned Python 3.12 interpreter.

**Why:** Gate P0-4 requires two generator runs to produce identical hashes, which needs a reproducible interpreter and library set. Orekit, `itur` and `sgp4` have known-good distributions for 3.12.

**Consequence:** the host Python (3.14) is not used for generator work.

---

## D4 — Orekit is declared in Phase 0 and installed from Phase 2

**Decided:** 6 December 2026. **By:** AI assistant, for review.

`orekit`, `itur` and `sgp4` are pinned in an optional `oracles` dependency group. Phase 0 CI runs only the base group, which is closed-form geometry with no JVM.

**Why:** Every golden value in PRD section 15.3 is closed form, so Phase 0 needs no oracle. Pinning the versions now satisfies the Phase 0 deliverable while keeping a JVM download out of the fast CI path.

**Consequence:** P0-4 proves reproducibility on the geometry generator only. The `oracles` group is exercised first by P2-5 and P4-1.

---

## D5 — Table files use a JSON header over a flat little-endian payload

**Decided:** 6 December 2026. **By:** AI assistant, for review.

File layout:

```
offset 0    char[4]  magic "CBT1"
offset 4    u32 LE   header length N
offset 8    u32 LE   format version
offset 12   bytes    JSON header (id, version, source, generator commit, SHA-256, dtype, rows, layout)
offset 12+N bytes    flat little-endian payload
```

**Why:** PRD section 16.2 requires a flat binary layout with a JSON manifest that Rust can read directly. This layout needs no parser library in either language, and the checksum over the payload satisfies gate P0-5.

**Ruled out:** Parquet, Arrow IPC, FlatBuffers, and a gzip wrapper inside the file (compression stays at the HTTP layer).

---

## D6 — One Fastify process serves the app, the map directory and the API

**Decided:** 6 December 2026. **By:** AI assistant, for review.

**Why:** PRD section 10.4 asks for one container that serves the app, the map file, the place index and the Node service. Fastify 5 is MIT, has a small footprint, and its static plugin answers HTTP range requests, which PMTiles needs.

**Consequence:** no separate nginx or Caddy tier. Range support is checked in CI because PMTiles depends on it.

---

## D7 — Engine purity is enforced by dependency-cruiser and a source scan

**Decided:** 6 December 2026. **By:** AI assistant, for review.

**Why:** Gate P0-7 forbids DOM and React imports in `packages/engine`. An import lint rule alone misses transitive edges; a source scan alone misses package-level edges. Both run in CI.

**Consequence:** adding a dependency to the engine means adding an explicit allowance in `.dependency-cruiser.cjs`.

---

## D8 — Repository is public from the first commit

**Decided:** pending. **By:** lead developer.

PRD section 1 states the repository is public and the licence is GPL-3.0. The feedback button in PRD sections 1 and 9.4 needs public issues to work without a login.

**Consequence:** branch protection, secret scanning and dependency alerts are set up before the first push of real code. No credentials, keys or generated data may ever enter history.


---

## D9 — The repository uses the SHA-256 object format

**Decided:** 6 December 2026. **By:** lead developer, when creating the repository on GitHub.

The remote `bobatgit/constellation-planner` was created with SHA-256 object ids. `git ls-remote` returns 64-hex ids, and a fetch from a SHA-1 repository fails with `mismatched algorithms: client sha1; server sha256`. The local repository is therefore initialised with `git init --object-format=sha256`.

**Why:** it is the format the remote uses. Git cannot convert a repository between object formats in place, and a SHA-1 repository cannot push to a SHA-256 one.

**Consequences:**

| Area | Effect |
| --- | --- |
| Git version | Every clone needs Git 2.29 or later with SHA-256 support. This host has 2.55 |
| Scripts | Any script that assumes a 40-hex SHA, such as changelog badges or release notes, needs a check before adoption |
| GitHub Actions | Unaffected: `actions/checkout` runs a git binary that handles SHA-256 |
| Future tools | Confirm SHA-256 support before adding a tool that reads objects directly, for example a changelog generator or a mirror to another host |
| Reversing it | Switching to SHA-1 later means creating a new repository and pushing a fresh history |
| CI clones | Every job runs `git init --object-format=sha256` before fetching. `actions/checkout` cannot be used: it initialises a SHA-1 repository and fails with "mismatched algorithms" |
| Runner effect | The same error appeared three times before the cause was found, each time explained away as a platform limit rather than a local `git init` default |

---

## D10 — Baseline repository settings

**Decided:** 6 December 2026. **By:** lead developer (public repository), settings applied by AI assistant.

| Setting | State |
| --- | --- |
| Visibility | Public, per PRD section 1 |
| Issues | Enabled, so the in-app feedback button has a target |
| Secret scanning | Enabled, including push protection |
| Dependabot alerts | Enabled |
| Dependabot security updates | Not enabled. Automatic pull requests are left off until the workspace exists |
| Actions | Enabled, all actions allowed, default workflow token permissions are read-only |
| Branch protection on main | Deferred to W0.2, so required status checks can be added with the workflows that produce them |

---

## D11 — pnpm 12.26.0, activated by corepack

**Decided:** 6 December 2026. **By:** AI assistant, for review.

Plan section 2 named pnpm 10. Corepack activated pnpm 12.26.0, the current stable release, so `packageManager` pins 12.26.0 and the lockfile is v12.

**Why:** the plan fixed the mechanism (corepack plus a pinned `packageManager`), not the major version. Staying on whatever corepack resolves keeps one toolchain rather than two.

**Consequence:** `pnpm-workspace.yaml` carries `onlyBuiltDependencies: [esbuild]`, because pnpm 12 blocks dependency build scripts by default and esbuild needs its postinstall.

---

## D12 — TypeScript project references with declaration-only emit

**Decided:** 6 December 2026. **By:** AI assistant, for review.

Every package is a composite TypeScript project. `tsc -b` at the root typechecks the whole workspace in one command and emits only `.d.ts` files, which are gitignored.

**Why:** plan section 5 requires strict TypeScript with project references per package. One command gives CI a single typecheck job with incremental rebuilds, instead of a per-package loop.

**Consequence:** each package exposes `exports: "./src/index.ts"`, so Vite and Vitest read the TypeScript sources directly and no library build step is needed in Phase 0. The emitted `dist` folders exist only for incremental typecheck state. If a later phase needs a published or bundled library, that is a new decision.

---

## D13 — One command per package script, chained by a Node runner

**Decided:** 6 December 2026. **By:** AI assistant, for review.

No package script contains `&&`, `;` or a pipe. Multi-step tasks are listed in `tools/scripts/run.mjs` and run in order by spawning `pnpm run <script>`.

**Why:** plan section 5 requires cross-platform scripts with no shell operators, because the development host is Windows. `pnpm run` resolves `.bin` shims on every platform, so the runner needs no per-OS binary paths.

**Consequence:** adding a step to `verify` or `lint` means editing the task map in one file.

---

## D14 — TypeScript pinned to 6.x, not 7.x

**Decided:** 6 December 2026. **By:** AI assistant, for review.

The registry latest is TypeScript 7 (the native compiler), but typescript-eslint 8.74 refuses it: "typescript-eslint does not support TS 7.0". The workspace pins `typescript@^6` at the root, currently 6.0.3.

**Why:** type-aware linting is a Phase 0 requirement, and a lint stack that cannot load is worse than a slower compiler. Project references and every compiler option in `tsconfig.base.json` behave the same on 6.x.

**Revisit when:** typescript-eslint announces TypeScript 7 support. The change is one line in the root manifest plus a typecheck run.

---

## D15 — uv is invoked as a Python module when the binary is absent

On this host uv is installed with `pip install --user uv`, so only `python -m uv` resolves. `tools/scripts/check-fixtures.mjs` tries the `uv` binary first (CI uses astral-sh/setup-uv), then `python -m uv`, then bare `python`.

---

## D16 — SHA-256 is implemented in TypeScript, not taken from Web Crypto

The table loader runs in a worker, in Node and, from V2, in Rust. A 60-line FIPS 180-4 implementation keeps it synchronous, deterministic and free of ambient globals, and the Rust port uses its own standard implementation on the same bytes. Verified against the FIPS vectors and against the Python writer.

---

## D17 — The relay turns off request logging

**Decided:** 6 December 2026, in the Phase 0 plan; the body was lost when this file was edited and is restored on 7 December.

**Why:** PRD 10.4 forbids request bodies, keys and search queries in logs. A relay that logs what it forwards is a record of every user's questions and every user's key, which is the opposite of what a stateless relay is for.

**Consequence:** Fastify's `disableRequestLogging` is on, the logger redacts `authorization`, `x-api-key` and `x-provider-key`, and the only warning the proxy writes names the provider and nothing else. The gap the Phase 7 review found: no test or scan inspects log output, so the "no keys in logs" half rests on inspection rather than evidence.

---

## D18 — Generator extras are pinned, not installed, in Phase 0

`tools/generators/pyproject.toml` declares an `oracles` group with `orekit-jpype`, `itur` and `sgp4`, and `uv.lock` pins 14 packages. Phase 0 runs the base group only, because every PRD section 15.3 value is closed form. The first oracle run is gate P2-5.

---

## D19 — Reference machines for the performance budgets

**Decided:** 6 December 2026. **By:** lead developer, per PRD section 17.2 proposal.

| Machine | Use |
| --- | --- |
| Apple M1, 16 GB | Primary reference for section 13.1 budgets |
| Intel Core i5-1240P, 16 GB | Windows reference for the same budgets |

Gate P2-10 and P9-2 measure on these. Development happens on a 12-core Windows host, which is faster than the Windows reference and must not be used as the benchmark.

---

## D20 — Docker is not installed on the development host

**Decided:** 6 December 2026. **By:** AI assistant, per the lead developer decision not to install Docker Desktop.

The container files are proven only by the CI `container` job, which builds the image, starts it, checks `/healthz` and asserts a 206 to a range request. Locally the relay is run with `pnpm --filter @cp/relay start` in Node.

**Consequence:** a broken Dockerfile is visible only from CI, about two minutes after a push. Exit checklist item 1 therefore reads "clean clone runs install and verify" locally, with the container covered in CI.

---

## D28 — V2 is out of scope until six months of field use and CEO approval

**Decided:** 6 December 2026. **By:** lead developer.

No V2 work of any kind — crate, Tauri shell, installer, offline maps or data bundling — starts until both conditions hold:

| Condition | Meaning |
| --- | --- |
| Six months of field use | V1 is released and used in real work for at least six months |
| CEO approval | Explicit approval to begin V2 |

**Why:** V2 replaces the engine with a Rust port and the browser with a desktop app. Porting an engine whose contract is still moving would double the cost of every later change. Six months of field use is the cheapest possible test of the contract.

**Consequences:**

- Only the architectural obligations of PRD section 16.2 apply during V1: pure engine, one `EngineClient` boundary, language-agnostic JSON fixtures, flat binary tables.
- V1 remains the product for the whole of that period, so every Phase 9 gate is also a V2 prerequisite.
- A request to start V2 before both conditions is a change to this decision, not a schedule change.

---

## D21 — One small public map extract is committed

**Decided:** 6 December 2026. **By:** lead developer.

The repository commits one public PMTiles extract at `apps/web/public/maps/zurich.pmtiles`, 3.3 MB, covering a 0.3° × 0.2° area at zooms 0–12 and taken from the Protomaps daily build for 6 December 2026. The full planet cut stays a runbook job and is never committed. An earlier synthetic-archive proposal was dropped as disproportionate work.

**Why:** gate P1-13 needs a map that works with the network blocked, in CI and on a developer machine, without a download. ODbL data may be redistributed with attribution, which the map already shows. The extract is one download and one commit, and it exercises the same PMTiles code path the real map uses.

**Consequences:**

- `.gitignore` blocks `*.pmtiles` except under `apps/web/public/maps/`.
- The eight-script test moved to a font specimen page (P1-14), so the committed extract does not have to carry every script.
- Regenerating the extract is a documented command in `docs/runbook-data-jobs.md`; the style does not depend on which area it covers.

---

## D22 — Geodesic maths lives in the engine, turf is only a test oracle

**Decided:** 6 December 2026. **By:** lead developer.

Spherical area, distance, corridor and clipping helpers live in `packages/engine/src/geodesy` with no dependencies. Turf is a development dependency used to preview drawings in the UI and, where useful, as a second opinion in tests.

**Why:** PRD section 10.1 keeps the engine free of heavy maths dependencies, and Phase 2 needs the same helpers inside the worker. A dependency in the engine would also cross the purity gate.

**Consequences:**

- P1-1 compares closed-form results against independent numerical integration in `fixtures/geometry/areas.json`, not against turf.
- The fixture generator is `tools/generators/geometry/make_area_fixtures.py`, so the comparison can be reproduced without JavaScript.

---

## D23 — Natural Earth 1:50m boundaries, as a CBT1 table

**Decided:** 6 December 2026. **By:** lead developer.

The region picker reads Natural Earth 1:50m country and admin-1 polygons, converted to a CBT1 table by a generator and loaded on demand. 1:10m detail is deferred to Phase 3, where coverage cells are finer.

**Why:** 5–10 MB of lazy-loaded boundaries match PRD section 7, and the picker only needs to name an area, not to measure it.

**Consequences:**

- The boundary table uses the existing CBT1 reader and manifest; no second binary format appears.
- The table is generated data and stays out of the repository, with a checksum in the runbook.

---

## D24 — Place search is `node:sqlite` FTS5 inside the relay

**Decided:** 6 December 2026. **By:** lead developer.

The GeoNames index is a SQLite database built by the runbook script and queried through `node:sqlite` FTS5 inside the relay. There is no native module and no separate search service.

**Why:** No native build step inside the container, which keeps the image simple and the build reproducible on Windows, where Docker is absent (D20).

**Consequences:**

- The Node minor is pinned in CI; an API change in `node:sqlite` shows up as a failing route test rather than a surprise in production.
- The index never ships to the browser (PRD section 10.3).

---

## D25 — Chromium on every push, four browsers nightly

**Decided:** 6 December 2026. **By:** lead developer.

P1-2 runs in Chromium on every push. Firefox, WebKit and Edge-flagged Chromium run in a nightly matrix job that uses the same test tags.

**Why:** Four browsers per push would break the 10-minute workflow budget in PRD section 13.1.

**Consequences:**

- A browser-specific break can survive one working day; the nightly job is the safety net and its result is recorded in the evidence file.
- The four-browser claim in P1-2 is evidenced by the nightly run, never by the per-push run.

---

## D26 — One strict XML parser for KML, in a worker

**Decided:** 6 December 2026. **By:** lead developer.

KML parsing uses `fast-xml-parser` in a worker, configured with entity processing off, and proved by XXE fixtures. `DOMParser` is not used anywhere.

**Why:** Browsers make `DOMParser` XXE-safe, but the relay also reads KML in later phases; one parser everywhere means one behaviour to test (PRD section 13.3).

**Consequences:**

- XXE and external-entity fixtures live in `fixtures/imports/` and are part of P1-3.
- A malformed file names the file and the field, never a silent skip.

---

## D27 — Undo is Zustand plus Immer patches

**Decided:** 6 December 2026. **By:** lead developer.

The project document lives in a Zustand store; every change is an Immer patch pushed onto one undo stack per session, replayed with `invertPatches`.

**Why:** PRD section 10.1 names this stack, and patches give the autosave diff for free.

**Consequences:**

- The document is the single source of truth; UI state is derived, so undo and autosave cannot disagree after a reload.
- `.cplan` export and import go through `@cp/schema`, and round trips are compared by inputs hash (P1-5).

---

## D61 — MGRS and Plus Codes use their reference implementations

**Decided:** 6 December 2026. **By:** lead developer.

The paste parser decodes MGRS and Plus Codes through `mgrs` and `open-location-code`, both MIT, and decodes UTM through the in-house grid in `packages/engine`. The engine stays free of these dependencies.

**Why:** gate P1-10 requires agreement with the reference libraries to one metre and to the Plus Code cell. A hand-written MGRS letter table produced a 300 km row error during implementation, which the reference comparison caught; the same class of silent error is not worth carrying for a lookup table. UTM is closed-form series maths, is validated against the same libraries over 1,000 random points, and stays in the engine because Phase 2 needs it for grid cells.

**Ruled out:** a second hand-rolled MGRS implementation in the engine.

---

## D62 — The region picker indexes names now and loads geometry in Phase 2

**Decided:** 6 December 2026. **By:** lead developer.

The picker reads a 242-row country and territory index generated from Natural Earth 1:50m by `tools/generators/boundaries/make_country_index.mjs`, committed as `apps/web/src/region/countries.json` at 20 KB. A region target carries the three-letter code; the polygon that goes with that code is loaded from the CBT1 boundary table, which is the Phase 2 job that needs the geometry for coverage.

**Why:** D23 commits to 1:50m boundaries for the picker, and the runbook job that cuts them into CBT1 is a coverage input, not a picking input. Naming a region needs a code and a name; measuring it needs the polygon. Splitting the two keeps the repository small and puts the multi-megabyte table where it is actually used.

**Consequence:** gate P1-2 treats a region as editable through its code, and the geometry arrives with the Phase 2 boundary table. The index itself is regenerated by the recorded script, never typed by hand.

---

## D29 — The Walker atlas is an exact-match table

**Decided:** 6 December 2026. **By:** lead developer.

The atlas is a CBT1 table keyed by total satellites, plane split, inclination, latitude bin and N in view, storing the required half-angle quantised to 0.01°. Lookup is an exact match on that key: a miss returns undefined, and nothing is interpolated. Above the largest tabulated total, sizing falls back to capacity plus a Tier 2 search, as PRD section 17.1 requires.

**Why:** an interpolated footprint promise is a number nobody verified; an exact table plus a documented fallback is honest about what has been computed.

**Status:** the table format, the encoding and the lookup exist in `packages/engine/src/orbit/atlas.ts` and are tested. The full T 1–300 table is a data job that has **not** been run, so P2-8 remains open.

---

## D30 — The windows search walks a ladder of splits

**Decided:** 6 December 2026. **By:** lead developer.

The windows search grows the constellation from small to large and stops at the first split whose mean covered fraction reaches `t_contact / (t_contact + max_gap)`.

**Why:** the fraction bound is cheap and prunes the search before any propagation runs.

**Correction recorded after review:** the bound is necessary, not sufficient. A candidate accepted on the fraction can still violate the actual maximum gap, so every survivor must be re-verified against the gap and contact requirements at full settings before it is shown. That re-verification is not yet implemented and is listed as open work.

---

## D31 — Orekit is the named propagator oracle; the current oracles are independent Python implementations

**Decided:** 6 December 2026. **By:** lead developer.

Orekit was to run nightly and on generator changes, with per-push runs comparing committed fixtures. **That harness does not exist.** What exists is two independent Python implementations committed as fixtures: `make_oracle_j2.py` (RK4 on two-body plus J2) and `make_coverage_oracle.py` (the same closed-form model, written separately).

**Why it is recorded this way:** calling a Python reimplementation "Orekit" would be false. The fixtures are useful — the coverage oracle caught a WGS-84 ground-point difference — but they are not an independent physics engine, and P2-5's numeric leg still names Orekit.

---

## D32 — The coverage reference uses a fixed epoch and a fixed 30 s step

**Decided:** 6 December 2026. **By:** lead developer.

Both the engine test and the Python oracle use epoch `1_797_000_000`, a 30 s step and an 86,400 s span, so a difference between them is a difference in the evaluation, not in the sampling.

**Consequence:** the comparison is reproducible and its tolerances (`max(30 s, 2%)` for the gap, 0.5 pp for the covered fraction) are meaningful at that step.

---

## D63 — Coverage geometry uses the mean radius; ground points use WGS-84

**Decided:** 6 December 2026. **By:** lead developer.

Footprint geometry and the J2 rates use the mean radius `R = 6371.0088 km`, which is what PRD section 4.3 writes as `R_E`. Ground points are placed on the WGS-84 ellipsoid, as PRD section 4.5 requires, and elevation is measured from the **geocentric radial**, not from the ellipsoid normal.

**Why:** the two radii serve different purposes, and the difference is inside the gate tolerances: about 0.02° in the half-angle, 0.22% in `(R/a)²`, and up to 0.19° between the geocentric radial and the ellipsoid normal at 45° latitude.

**Status of this reason:** the PRD names `R_E` without fixing it to either value, so this is a project decision. A reviewer flagged it as unrecorded; it is recorded here rather than changed, because changing it would move every golden value for a difference inside the tolerance.

---

## D64 — The Walker atlas cannot be built by sampling

**Decided:** 6 December 2026. **By:** lead developer.

Three tables were built and all three were withdrawn after failing an independent coverage check:

| Attempt | Method | Outcome |
| --- | --- | --- |
| 1 | 12 points, four instants | 50 of 50 rows failed |
| 2 | 60 points, 31 instants over an hour | 5 of 50 rows failed, at the longitudes between the builder's samples |
| 3 | Streets-of-coverage inequality | Every row failed at bin 45; high-latitude bins passed |

**Why the third failure matters:** the inequality `(p−1)(λ+c) + 2c ≥ 180` guarantees the polar streets. At mid-latitudes adjacent planes converge in longitude and a gap opens between them that the inequality does not describe. The criterion was applied where it does not hold, which is a different error from sampling too coarsely.

**Decision:** no further atlas table is produced by sampling. A row promises coverage "everywhere in a bin", and sampling can never establish that; increasing density only moves the blind spot. The remaining paths are the full Adams–Rider derivation, which accounts for latitude-dependent plane convergence, or a simulation data job whose build cost accepts dense verification.

**Follow-up experiment (same day):** two things were tested against the criterion.

- **Phasing is not incidental.** 48 satellites in 6 planes reaches one in view at `F = 5` while `F = 0…4` reach zero on the same points and times. A criterion-derived row must therefore name the phasing it assumes, or it describes a constellation nobody flies.
- **The inequality is necessary, not sufficient.** 24 satellites in 4 planes and 36 in 4 planes reach zero in view at bin 45 for *every* phasing tested, so satisfying the bound does not by itself produce coverage at mid-latitudes.

**Fourth attempt (same day):** searching both the phasing and the half-angle against a five degree lattice produced twelve rows that passed that lattice, and three of them still failed a coarse lattice at intermediate latitudes. A lattice-verified promise that fails a different lattice is not a promise worth publishing.

**Fifth to seventh attempts (same day):** three more builds, each with a bigger margin or a stricter sampler.

- A fifth attempt put a five degree margin above the streets criterion, which closed the gaps at bin 45 for every row but one: 36 satellites in 4 planes still failed an offset lattice.
- A sixth attempt required each candidate to satisfy **three** offset lattices before it was accepted. The same row failed a **fourth** lattice, which the build had not sampled.
- A seventh attempt would have filtered that row out after the fact. It was abandoned mid-edit rather than shipped: a table whose rows have to be removed one at a time by an ever-finer scan is a demonstration that sampling cannot certify the promise, not a table.

The recurring culprit is one row with a coverage gap narrower than one degree of longitude. At some density a sampler certifies it, at another it does not, and no density proves "everywhere".

**Consequence:** P2-8 stays open, `atlas-verify.test.ts` refuses to let any table ship, and the builder arithmetic in `atlas-polar.ts` is kept because a correct derivation would reuse it. The verifier records all three failures so they cannot be quietly forgotten.

---

## D65 — P2-5 is read as a mean-element comparison

**Decided:** 6 December 2026. **By:** lead developer.

The engine propagates **mean** elements: `(a = R + h, e = 0, i)` with secular J2 drift. A numerical integration produces **osculating** state. Comparing them as raw positions compares two different things, and the difference grows along-track at first order in J2 — 857.8 km over 24 h at LEO, 27 km at MEO, nothing at GEO.

P2-5 is therefore read as a mean-element comparison, which is the only reading under which the gate is satisfiable by this model class:

| Comparison | Result |
| --- | --- |
| Osculating positions over 24 h | 857.8 km at LEO — not a model error, an element-type mismatch |
| Rates, fitted | agree within 0.13%, though the fit is node-sensitive |
| **Mean elements** | **6.0 km at LEO, 1.6 km at MEO, 0.01 km at GEO, inclination within 0.02°** |

**Why the equatorial rate does not contradict this:** at the equator the mean angular rate measures 1.099522e-3 rad/s, matching `n(1 + 3·J2·(R/a)²)` to six significant figures, while PRD 4.5 gives `n(1 + 4.5·J2·(R/a)²)`. The two describe different quantities: the first is the rate of the true angle, the second the rate of a mean element. Neither is wrong; the PRD simply does not say which, and the gate's position tolerance only works with the second.

**Consequence:** P2-5 passes on the mean-element reading, recorded here rather than assumed. If the PRD owner intends the true-angle rate, the coefficient in PRD 4.5 needs correcting and the gate needs a tolerance that a true-angle model can meet; that is a PRD change and is not made here.

---

## D66 — Phase 2 hands over with P2-8 and P2-10 open

**Decided:** 6 December 2026. **By:** lead developer, on the instruction of the product owner.

Phase 2 closes at **nine of eleven gates**. Two are deferred rather than met, and the reason differs for each.

| Gate | Why it is deferred | What closes it |
| --- | --- | --- |
| P2-8 | Seven atlas builds were withdrawn (D64). Sampling certified the promise at one density and broke it at another, so no build has been shown right. The remaining route is a mid-latitude derivation, which is research rather than an iteration | A covering derivation that does not depend on sample positions, then one table built from it and checked |
| P2-10 | Tier 2 projects to 35–45 s against a 10 s budget on one thread. Three loop shapes converge there, and the missing factor of three belongs to a worker in the web app, not to the pure engine | The Phase 3 worker, measured on the reference machines (D19) |

**Why proceed:** both gates depend on work that belongs elsewhere — a derivation, or a component Phase 3 builds. Holding Phase 3 until they land would stall the whole plan on the slowest item without simplifying it.

**Consequence:** Phase 3 starts with these two recorded as inherited, not forgotten. `atlas-verify.test.ts` keeps refusing to ship a table, and P2-10's benchmark keeps reporting the single-thread baseline so the worker has something to beat.

## D67 — Coverage type reaches sizing by measurement, not by a scaling law

**Decided:** 7 December 2026. **By:** oracle verdict `RESOLVED`, implemented as advised.

A continuous request for N satellites in view must change the design. It did not: `requiredHalfAngleDeg` read only the targets and the elevation mask, so 1-in-view and 3-in-view returned the same sized candidates, and gate P3-3's promise that the coverage type drives the layout was false.

**No analytic law is used.** No closed form maps N to a constellation size in the PRD, in the repo, or in a source we can cite, and the PRD's own method for N-fold Delta sizing is the Walker atlas, which P2-8 defers. A multiplicity factor would be an invented number.

**Decided instead:** the requirement is measured. `searchContinuous` grows a planes-then-per-plane ladder, exactly as `searchWindows` does, and accepts the first constellation whose run reports `worstInView >= N`. Continuous N = 1 keeps the existing streets, ring and GEO path, so the 100 ms p95 path is untouched. Windows mode is not yet wired to `requiredCoveredFraction` and `searchWindows`; that remains open.

**Consequences:**
- The measured path costs a coverage run per ladder trial. It runs at the D32 coarse settings (epoch `1_797_000_000`, 5,400 s, 60 s step) over the target points, and Tier 2 judges the survivor at full settings.
- Where the PRD prescribes the atlas for N-fold Delta sizing, this search is a substitute. The disagreement is recorded here and rides on P2-8: when the atlas ships, the Delta path switches to it.
- A test now asserts both halves: the recommended size changes between 1-in-view and 3-in-view, and the three-in-view design really reports `worstInView >= 3` at 30 s steps.

## D68 — Candidate enumeration follows the plan's ladders, thinned by a measured spread

**Decided:** 7 December 2026. **By:** lead developer, from plan W3.4 and PRD 5.5.

Enumeration was a hand-written six-row table. A typed altitude replaced every row's value, so a typed 700 km produced five candidates at 700 km, and MEO and GEO could not reach the gate's three designs. W3.4 specifies the ladders exactly, so no open decision was involved and no oracle was consulted.

**Decided:**
- LEO 300 to 2,000 km in 25 km steps, MEO 5,000 to 25,000 km in 500 km steps, GEO at 35,786 km.
- Inclinations per altitude: the targets' latitude extent, the 86 degree polar band, 90 degrees, and the sun-synchronous value, which is computed from `dOmega/dt = -1.5 n J2 (R/a)^2 cos i` with the engine's own constants rather than copied from a table.
- A typed altitude or inclination still replaces the ladders, and the atlas set stays absent until P2-8 ships a table.
- **A spread, not the first N.** The full ladder is 400 geometries and the frontier plus its scoring grow with it. Sizing measures at 13.66 us per geometry, inside the plan's 20 us budget, but the 1,000-scenario gate test cannot afford 400-candidate frontiers inside its budget. A solve keeps 40 geometries by even spread, or 8 when a measured in-view request runs a coverage trial per candidate.
- Scoring precomputes the frontier's normalisation once. Rebuilding it inside the sort comparator cost 0.5 ms per candidate.

**Consequences:**
- LEO and MEO now offer 3 to 5 designs; GEO offers one, because a GEO has a single geometry and nothing to trade off. The test says that plainly instead of asserting a range the class cannot reach.
- The full ladder and the full-price enumeration wait for the worker (P2-10, P3-6).

## D69 — The ranking decides what gives way in C05, C08 and C11

**Decided:** 7 December 2026. **By:** lead developer, from PRD 5.3.

PRD 5.3 says the user's ranking decides which preference gives way when two conflict. Only C07 consulted it; five other rules forced a particular change regardless. Three of them have two real preferences to trade, and they now ask `givesWay`:

| Rule | Options | Behaviour now |
| --- | --- | --- |
| C05 | Orbit class, or terminal class | The lower-ranked one changes; raising the terminal is now possible |
| C08 | Raise the altitude, or shorten the minimum contact | The lower-ranked one changes; the other path emits a warning |
| C11 | Fill per-target demand, or change the throughput basis | Demand is filled only when it is ranked lower; otherwise the rule warns, because the basis cannot be rewritten without a total the inputs do not carry |

**Two rules stay unranked, and the reason is recorded:** C09 (the sun-synchronous toggle fixes the inclination) and C10 (an altitude outside its class range) each have both options inside one ranking category, so no ordering can separate them. They are consistency rules, not trade-offs.

**A rule interaction found by the test:** C05 moving the class to LEO left a MEO altitude behind, and C10 immediately moved the class back, so the override achieved nothing. C05 now also brings the altitude into the LEO band, at the band edge, which is the smallest change that makes the pair feasible, and records that second override.

## D70 — Tier 2 runs a coarse pass, then a full pass

**Decided:** 7 December 2026. **By:** lead developer, from D35 and plan W3.5.

Tier 2 sampled 5,400 s at a 300 s step while the engine's own default is 30 s (D32). A 300 s step can skip a LEO pass entirely, which produced both spurious agreement and spurious disagreement, and P3-7 claims a full pass.

**Decided:** a coarse pass at four times the full step, then a full pass. Defaults follow D32: 86,400 s span and 30 s full step, so the coarse step is 120 s. The verdict is taken from the full pass in every case except one: a coarse pass that finds nothing in view settles it as a disagreement, because no plane count rescues an uncovered point, and that saves the expensive pass on the designs that fail worst.

**Consequences:**
- The full pass at D32 settings is the 35–45 s path that P2-10 records. On the main thread it would freeze the interface, so the badge must not run it there: the worker from P2-10 and P3-6 is now required, not optional, before Tier 2 can run at production settings in the app.
- Tests pass explicit small spans and steps, so the suite stays fast while the production default stays correct.

## D71 — The engine runs in a worker, one worker per consumer

**Decided:** 7 December 2026. **By:** lead developer, from the D70 consequence.

With the coarse-then-full schedule, a verification at production settings is the 35–45 s path P2-10 measured. Run on the main thread it freezes the page, so the engine moves off it.

**Decided:**
- `apps/web/src/engine/solve.worker.ts` hosts one `LocalEngineClient`. The engine stays pure; the worker is a web concern and nothing inside `packages/engine` knows about it.
- The page talks to it through `WorkerEngineClient`, which keeps the same surface the panels already used: `solve`, `verify`, `currentGeneration`.
- **One worker per client instance.** Two consumers sharing a worker would share its generation counter, and a solve from one would make the other's result look stale, which is the defect that a shared client caused on the main thread before it was split. The same reasoning holds across a thread boundary.
- Where `Worker` is undefined, as in unit tests, the client runs the engine inline. No test needs a browser, and no panel knows which path it is on.
- The message protocol is plain data in `protocol.ts`, so its guards are tested without a worker.

## D72 — Tier 2 measures its own plane count

**Decided:** 7 December 2026. **By:** lead developer, from PRD 13.2 and P3-4.

P3-4 asks whether Tier 2 confirms Tier 1's satellite count. It could not: `impliedPlanes` was `nInView / worstInView` scaled onto `candidate.planes`, and a `worstInView >= N` fast path returned `candidate.planes` as the Tier 2 figure. Both sides of the comparison carried the candidate's own number, so the check could not disagree with itself and its test could not fail.

**Decided:** Tier 2 runs the same measured ladder the sizing uses. It searches plane counts at the candidate's satellites per plane, at the full pass step, and reports the smallest design that keeps N in view. Independence is then a property a test can hold: doubling the plane count Tier 1 claims must not change the measured figure.

Tolerance stays as PRD 13.2 states: within one plane, or within 15 percent.

**Cost:** the ladder adds coverage runs to every verification. It runs in the worker (D71), and the figures reported for a hopeless geometry come from the search failing, not from doubling the candidate's planes.

**Consequence:** P3-4 can now fail, which is what makes passing it mean something. Windows mode still reports a gap-derived count, so that half of the finding stays open.

## D73 — Tier 2 is a separate step from Tier 1

**Decided:** 7 December 2026. **By:** lead developer, from D35 and D71.

`solve()` ran the Tier 2 verification inline. With D70's coarse-then-full schedule and D72's independent ladder, that meant thousands of coverage steps at D32 settings before a result could render: the page showed "No design" while the worker was still measuring, and an edit waited seconds.

**Decided:** `solve()` returns the Tier 1 result. It runs Tier 2 inline only when a caller passes an explicit sampling (`spanS` or `stepS`), which is what the engine tests and any future CLI need. The app's client verifies separately, in its own lane.

## D74 — Advice deltas are computed inside the solve

**Decided:** 7 December 2026. **By:** lead developer, revising how D36 is delivered.

D36 asks for a computed delta before the click. The panel computed it during render by calling `previewAdvice`, which ran two full solves per card on the main thread; with three cards that was six solves per paint, and it was the largest single cost in an edit.

The delta is now produced where the solve already runs and attached to the card as `deltaSatellites`. It is computed from a Tier 1 trade-off set rebuild, never from Tier 2, so D36's rule still holds.

## D75 — Two worker lanes: solve and verify

**Decided:** 7 December 2026. **By:** lead developer, from the D73 change.

One worker served both. A verification at D32 settings occupies it for tens of seconds, so an edit issued during a verification queued behind it: 5.4 s measured for one edit.

**Decided:** a solving lane and a verifying lane, one worker each, per client. Requests keep their lane, so an edit can never wait behind a verification.

## D76 — Verification waits one second after the last result

**Decided:** 7 December 2026. **By:** lead developer, as a recorded deviation from D35.

D35 says the full pass runs after 150 ms of silence. Measured instead: every edit started a 35–45 s verification, several competed for the same CPU, and the interactive path missed its one-second budget on the first edit of a batch.

**Decided:** 1,000 ms. The badge stays Estimated until the verdict arrives, which D35 already permits, and one verification runs per settled design instead of one per keystroke batch. If a measured design changes what D35 intended, this is the line to revisit.

## D77 — PRD 13.1's 100 ms and PRD 5.1's 150 ms debounce cannot both hold

**Decided:** 7 December 2026. **By:** lead developer, from measurement.

An edit is debounced by 150 ms (PRD 5.1), so no design can appear sooner than 150 ms after the keystroke. PRD 13.1 asks for a 100 ms p95 from edit to updated results. The two numbers are inconsistent by construction: whatever the engine does, the p95 cannot fall below the debounce.

Measured over ten browser edits after the grid fix: median 197 ms, p95 344 ms, slowest 344 ms. Before the fix that made the region grid cost 2 ms instead of 393 ms, the same measurement was median 612 ms and p95 749 ms.

**Decided:** PRD 5.1's debounce governs, because it is what stops a burst of typing from launching a burst of solves, and the 1,000 ms budget in P3-6 is met with room. PRD 13.1's 100 ms is recorded as unreachable while the debounce exists rather than quietly restated as a median.

**Closing condition:** a decision on which PRD number governs the interactive budget, taken with the product owner, or a debounce that is measured to be short enough to leave the 100 ms intact. Until then, P3-5's latency half is recorded as not met.

## D78 — A band row drives a regulatory warning only when it is cited

**Decided:** 7 December 2026. **By:** oracle verdict `RESOLVED`, implemented as advised.

The band plan's source is the ITU Radio Regulations, which is not in the repository, and inventing frequencies is the failure this project has already been punished by. The question was whether P4-7 needs the full Article 5 table or can be met honestly without it.

**Decided:** a hand-encoded, cited subset. P4-7's wording is "correct for allocation cases in Regions 1, 2 and 3", and the fixtures define those cases. Each row carries `source`, `cited` and, when cited, a `footnote`; `validateBandPlan` rejects a cited row with no footnote, because a simplified table that drops footnotes can be right about the band and wrong about the condition. Rows must be per-region, since Region 2's Ku and DBS segmentation differs from Regions 1 and 3.

**The rule that keeps it honest:** an uncited row may not drive a regulatory claim. `regulatoryWarnings` emits an unverified notice for such a row and returns, so nothing cites Article 21 or 22 on the strength of a remembered number.

**Consequence:** P4-7 stays open until cited rows exist. Its closing condition is a table whose rows carry checked citations, built by a person with access to the regulations; the engine side is finished and tested.

## D79 — How a phase closes when its gates are blocked on data

**Decided:** 7 December 2026. **By:** oracle verdict `RESOLVED`, adopted as the project rule.

Phase 4 reached a point where four gates are met on logic and five cannot be met because the data is not in this repository: the ITU-R tables, the P.618 path model, the ETSI MODCOD table, the twelve verified budgets with their presets, and cited band rows. The same wall stands in front of Phase 5, whose SMAD parametrics, density table and debris snapshot are equally absent. This is the operating mode for the remaining phases, so the criterion is stated once rather than re-argued per phase.

**The criterion.** A phase closes when every gate is either met, or recorded as blocked where all three hold: the reason is data absent from the repository, the closing condition names the exact artefact, and the engine side is built and tested to the point where data is the only missing input.

**Honest interims, in decreasing value.**
1. The ITU validation examples, encoded as fixtures with their citations, which build the P4-1 comparison harness without claiming full-map coverage.
2. A visible `atmosphere unavailable` status that suppresses feasibility claims, mirroring D38's non-convergence rule. The module already returns `table-missing`; this is a display state, not a new number.
3. Anything else is prohibited: a clear-sky default, or a path model written from memory, is the invented-number failure by another name.

**At a V1 release candidate with gates still blocked:** ship with the degraded state visible, suppress feasibility claims for any budget verified without atmosphere, and list the flagged gates as manual gates for the user. Do not hide the absence by disabling a panel, and do not block the release, which the goal's deferral allowance already covers.

**The invariant that outranks all of it:** no design may be presented as feasible on the strength of data that was not there.

**Ranked data effort**, so a person's time goes where it unblocks most: (1) the MODCOD table, which unblocks P4-4 and the MODCOD line of every budget; (2) the terminal and gateway presets, which unblock most of P4-3 and P4-9's cache targets; (3) the ITU-R bundle with a checked P.618, which unblocks P4-1, P4-2 and completes P4-3, P4-8 and P4-9; (4) cited band rows, P4-7 only, but the only item needing sustained human judgement rather than transcription.

## D45 — Cesium is dynamically imported on first globe open

**Decided:** 6 December 2026, in the Phase 6 plan, and recorded here on 7 December when a review found the entry missing from this file.

**Why:** PRD 13.1 puts a 1.5 MB gzip budget on the initial JavaScript, and the globe is not needed to answer a design question. Importing it on demand keeps the first answer fast.

**Consequence:** the globe is a separate chunk. Measured at `f61c6dd`: Cesium builds to 1.37 MB gzip, loaded only when the user opens the globe, and `check-bundle` passes with the initial bundle unchanged.

## D46 — The render path is a custom data source; CZML stays the export format

**Decided:** 6 December 2026, in the Phase 6 plan, recorded here on 7 December.

**Why:** PRD 10.1 names "CesiumJS with CZML for time-based data". CZML is a file format, and driving a live view through it couples frame rate to document size.

**State, after review:** the first implementation used one Cesium entity per satellite, which this decision explicitly rejected for this size. It is now a `PointPrimitiveCollection`: a batched primitive that draws the constellation without a scene-graph entry per satellite, refilled on each clock tick and thinned by the W6.4 budget. P6-2 is therefore blocked on reference hardware only, not on an unbuilt render path.

## D47 — One clock in the store; both views sample the engine at the scrubber instant

**Decided:** 6 December 2026, in the Phase 6 plan, recorded here on 7 December.

**Why:** two clocks drift, and a drift is indistinguishable from a propagation error when a user compares the views.

**State, corrected by review:** the store, the scrubber and the globe read this clock. The 2D map does **not**: `useResultLayers` depends on the inputs and the map, and draws a ground track at a fixed epoch. P6-3 is therefore not met, and the map side is the missing artefact.

## D48 — Pixel gates on a deterministic software renderer, frame rate on the reference hardware

**Decided:** 6 December 2026, in the Phase 6 plan, recorded here on 7 December.

**Why:** a pixel baseline made on a machine with a GPU encodes that GPU, and a frame rate measured on a laptop encodes that laptop. PRD 13.1 names reference machines (D19) for the second, and determinism for the first.

**Consequence:** P6-2 and P6-4 stay blocked until those machines exist; a baseline or a frame figure produced anywhere else would be a number about the wrong thing.

## D80 — PRD 13.4 asks the 2D map to work without WebGL2, and this map library cannot

**Decided:** 7 December 2026. **By:** lead developer, recording a specification conflict found by review.

PRD 13.4 says that with WebGL2 disabled the user gets a clear message and "the 2D map fully works". MapLibre GL JS v6 requires a WebGL2 context and throws without one, so the second half cannot hold with this library at this version.

**Decided:** the half that can hold, holds. The globe probes WebGL2 and explains itself, the map wraps its construction and says why it cannot draw, and a browser test removes WebGL2 before any script runs to prove the message appears and the page does not throw. Nothing is hidden behind an empty pane.

**Not decided here:** whether the product should ship a raster fallback map, pin an older library with a WebGL1 path, or amend PRD 13.4's wording. That is a product choice with a cost on each side, and it is recorded in `docs/user-inputs-needed-v1.md` rather than made unilaterally.

**Closing condition:** that product choice, after which either a fallback renderer is built or the PRD's sentence is corrected.

## D49 — The PRD 8.1 provider interface is used verbatim; adapters translate only

**Decided:** 6 December 2026, in the Phase 7 plan, recorded here on 7 December when the same gap was noticed as for D45 to D48.

**Why:** four providers with four dialects would otherwise leak their quirks into the application. One interface, one event union for text, tool calls, tool results, usage, errors and done, and one tool-call shape mean the contract suite and the app see the same thing whoever answered.

**Consequence:** three adapters (OpenAI-compatible, Anthropic, Gemini) emit one `ChatEvent` union. The contract matrix runs against an injected fetch rather than a listening mock server; that deviation from the plan's wording is recorded in the phase evidence rather than glossed.

## D50 — Provenance compares dimension-matched claims and flags, never deletes

**Decided:** 6 December 2026, in the Phase 7 plan, recorded here on 7 December.

**Why:** a pattern-based check flags every date, version and unit as a lie, and a checker that cries wolf is ignored. A number is a claim only when the engine has a field of the same dimension; then it must agree within one percent. Unmatched numbers are left alone.

**Consequence:** the checker flags fifty seeded disagreements and none of fifty correct values in the same shape. Flagged text is kept in the response and reported with the engine's own figure.

## D51 — The relay limits and allows origins in memory, and forwards keys without keeping them

**Decided:** 6 December 2026, in the Phase 7 plan, recorded here on 7 December.

**Why:** "stores nothing" is a property, not a sentiment. A fixed window needs one number per client rather than a list of timestamps; a static allow-list needs no database; a key is forwarded in a header and dropped with the response.

**Consequence:** the limiter and the allow-list are pure functions with their own tests, the proxy drops the caller's own credential headers, and a response never contains the key. A correction found by a browser test: a same-origin request sends `Origin` too, so same-origin must be recognised without configuration, or a fail-closed list breaks the app it serves.

## D52 — Evals score structured fields only

**Decided:** 6 December 2026, in the Phase 7 plan, recorded here on 7 December.

**Why:** comparing prose rewards phrasing and punishes harmless rewording, so a suite built that way fails for the wrong reason and passes for the wrong reason. Schema validity, exact field values, provenance flags and unapproved tool calls are the things a regression actually changes.

**Consequence:** `scoreSuite` reports schema-valid and field-exact rates and the failing cases with their reasons. A nightly live run is a signal, not a gate, because a model's variance must not fail a build.

## D53 — Report numbers are engine-field tokens; templates carry no literals

**Decided:** 6 December 2026, in the Phase 8 plan, recorded here on 7 December when the same gap was found as for D45–D48 and D49–D52.

**Why:** a report is the artefact that leaves the building, and a number typed into a template is an invented figure wearing a PDF. Binding every figure to an engine field means a wrong number in a report is a wrong number in the engine, where it can be found and fixed.

**Consequence:** `resolveTokens` refuses an unknown path instead of leaving a blank, and `checkTemplates` reports any template that carries a literal outside its tokens. One defect of my own was caught this way: a "document" file that was plain text with a `.docx.txt` name.

## D54 — Static KMZ coarsening order: footprint vertices, then distant footprints, then tracks

**Decided:** 6 December 2026, in the Phase 8 plan, recorded here on 7 December.

**Why:** the import limit is a hard stop, so something must be given up. Footprints are already coarse shapes; footprints outside the service region matter least; ground tracks are what a reader follows.

**Consequence:** `coarsenToBudget` follows that order and keeps rings closed. It is not yet applied to the shipped file, and it budgets vertices where PRD 12.2 budgets features; both are open.

## D55 — TLE mean elements at the design epoch, with mean anomaly carrying the argument of latitude

**Decided:** 6 December 2026, in the Phase 8 plan, recorded here on 7 December.

**Why:** a TLE assumes an ellipse with a perigee, and this application's designs are circular. Emitting the argument of latitude as the mean anomaly, with zero eccentricity and perigee, is what makes the agreement achievable rather than lucky.

**Consequence:** the writer emits one element set per satellite, each with checksums over the first sixty-eight characters, and a reader round-trips the elements.

## D56 — The animated KMZ widens its step and coarsens before writing, never after

**Decided:** 6 December 2026, in the Phase 8 plan, recorded here on 7 December.

**Why:** a file discovered to be over the limit after it is written fails in the user's hands. Computing the size from the text and thinning until it fits makes the limit a property of the writer.

**Consequence:** `fitAnimatedKml` returns the size, the stride and whether anything was given up. The warning has no path into the dialog yet, which is recorded as open.

## D81 — The committed base map is a world extract at zoom 0–5, and the style reads its deepest zoom from the archive

**Decided:** 6 December 2026, after a walkthrough showed the map covering one city.

**Why:** PRD 12 and 9.2 ask for one whole-world PMTiles file, zoom 0–12, cut from OpenFreeMap's planet download. That cut is a deferred job: 10–20 GB and several hours, which `tools/generators/map/cut_pmtiles.py` documents and never runs in CI. The D21 stand-in was a 3.2 MB Zurich extract, chosen so the app could draw something, and it left the product unable to place a target outside Switzerland. A constellation covers the world, so a city extract is not a smaller version of the feature; it is the absence of it.

**What was measured**, from the OpenFreeMap planet build dated 22 November 2026, cut with `pmtiles extract` over range requests:

| Cut | Size | Result |
| --- | --- | --- |
| Zoom 0–4 | 28 MB | Too coarse for region work |
| **Zoom 0–5** | **54 MB** | Coastlines, borders, cities and roads at region scale; overzoomed above 5 |
| Zoom 0–12 (PRD) | 10–20 GB | Still the deferred job |

**Consequence:** `apps/web/public/maps/world-z5.pmtiles` is committed, 54.1 MB, SHA-256 `f24f72e50839dbbc6b2f13464d1f8d332974a1dafda92bba2bd13a22004a9de1`, and `pnpm maps:world <zoom>` rebuilds it. The style no longer carries a zoom constant: `MapView` reads the archive header, so dropping in a deeper cut needs no code change and cannot leave a constant that disagrees with the data. The map opens on the world rather than on Zurich. The Zurich extract is deleted.

**Cost accepted:** 54 MB in the repository for a file that changes rarely. A deeper cut is a rebuild, not a code change, which is what keeps this reversible.

## D82 — Below 1,280 px the layout stacks with results above inputs, and editing stays enabled

**Decided:** 8 December 2026, after the stacked layout drew the input panel's text through the results panel.

**Why:** PRD 9.4 says tablets get a read-only layout, and the first implementation read that as "hide the input and result panels below 1,280 px". That left a zoomed window showing a map and no way to change anything, so the panels now stack instead. The order is map, results, inputs: the reader is looking at the map, the answer belongs beside it, and the controls come after. The map keeps 60 % of the window, because drawing a target needs room.

**Deviation:** editing stays enabled at every width, so this is more capable than the PRD's read-only tablet layout rather than equal to it. Making it read-only would need a disabled state on every field and on the store, and the browser cannot tell a tablet from a desktop window at 200 % zoom, which is the case that produced the report. Capability was preferred over a literal reading of the sentence.

**Consequence:** the e2e layout test asserts the stacked order, that each panel contains its own content, and that the two panels do not intersect — the three symptoms of the collapse that made the interface unreadable.

## D83 — The maximum gap sizes the fleet by measurement, and windows mode ranks by fewest satellites

**Decided:** 8 December 2026, after a user asked why changing the maximum gap changed nothing.

**Why:** `coverage.maxGapMin` was read in exactly one place, inside Tier 2's verdict, and only when the mode was windows. Sizing never saw it, so the field could not change the design; the app showed a verdict on a design that had been chosen without the requirement. The engine already carried `searchWindows`, built to do the size-by-gap search, and nothing called it. A gap is not a geometric property, so it can only be answered by running the coverage model.

**What was measured**, one point at 47°N and a 1,500 km radius region at 72°N, min contact 2 min:

| Maximum gap | Point target | Polar region |
| --- | --- | --- |
| 10 min | 1 GEO | 4 satellites |
| 30 min | 1 GEO | 3 satellites |
| 60 min | 1 GEO | 3 satellites |
| 240 min | 1 GEO | 2 satellites |
| 1440 min | 1 MEO | 1 satellite |

A single geostationary satellite sees a hemisphere, so it answers every gap for a small target and the ladder correctly stops at one. The polar region is where the gap prices the fleet, and it now does: 4 down to 1 as the requirement loosens.

**Cost:** the ladder is a coarse pass (240 s step, at most 8 points, at most 6 geometries) followed by a confirming pass at 120 s, and up to six upsizing attempts when the coarse verdict was too generous. Measured 62 ms to 1.9 s per solve in windows mode, against roughly 200 ms for continuous sizing. It runs in the solve worker (D71) rather than on the paint path.

**Consequence:** in windows mode the recommended design is the smallest fleet that meets the gap, with the weights ordering the alternatives behind it and deciding ties. Tier 2 remains the confirmation at 30 s, so a coarse sizing verdict that is too generous shows as Differs rather than passing silently. The regression test asserts a strictly larger fleet at a 10-minute gap than at 1440 minutes, which the old code could not produce.
