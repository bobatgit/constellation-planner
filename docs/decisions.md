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
