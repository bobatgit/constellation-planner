# Contributing

## What this repository is

A satellite constellation planner: a browser application, a pure TypeScript engine, a stateless relay, and the offline generators that build the data tables. The specification is `PRD.md`; the phase plans in `docs/` say how it is being built.

## Setting up

```sh
corepack enable
pnpm install
pnpm verify
```

`pnpm verify` runs the linter, the dependency-boundary check, the engine purity gate, the type checker, the unit tests, the production build and the bundle budget. It must be green before a commit, and it is what CI runs.

The browser tests need the end-to-end server:

```sh
pnpm e2e
```

## The rules this project holds itself to

| Rule | Why |
| --- | --- |
| The PRD and the phase plans are the specification | Where code and plan disagree, the plan wins and the disagreement is recorded |
| No invented numbers | Every figure comes from the engine, a cited standard, or a measured run. A number nobody can source is a defect |
| The engine stays pure | No clock, no DOM, no network, no worker inside `packages/engine`. `check-purity.mjs` enforces it |
| One boundary to the engine | The interface exports talk to the engine only through `EngineClient` (D12) |
| Decisions are recorded | `docs/decisions.md`, numbered in sequence, with the reason |
| Nothing needs a person is guessed | Items that need a person go to `docs/user-inputs-needed-v1.md` |

## Commits

One change per commit, with a message that says what was wrong and what the change makes true. A commit that fixes a defect says what found it, because that is the part a future reader needs.

## Tests

A test that cannot fail is worse than no test: it buys confidence without providing any. If a test asserts a definition, or re-derives its expectation from the implementation, it is not a test. Prefer a case that fails on the old behaviour.

## Data

Reference data is generated offline by the scripts in `tools/generators/` and shipped as versioned, checksummed tables. Do not commit a generated table by hand, and do not add a dependency that the GPL-3.0 licence cannot carry; `docs/decisions.md` records each dependency decision.
