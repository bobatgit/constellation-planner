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

NaN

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
