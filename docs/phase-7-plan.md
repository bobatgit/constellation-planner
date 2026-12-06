# Phase 7 Implementation Plan — AI assistant

Version 1.0 · 6 December 2026 · Companion to `PRD.md` section 14, Phase 7.

The purpose of Phase 7 is an optional layer that reads the project, calls engine tools and proposes changes, and never shows a number the engine did not compute. Every core feature must still work with no key and no network.

Phase 7 starts when P5-1 to P5-8 pass (PRD section 14). Provider and relay work may start earlier, after Phase 3.

---

## 1. Scope

| In scope | Out of scope |
| --- | --- |
| Provider interface and four adapters (PRD 8.1) | Any AI-generated number presented as a design figure (forbidden by PRD 8.4) |
| Stateless relay: routing, CORS, rate limits (PRD 8.1, 10.3) | Vector search, fine-tuning, prompt history on the server |
| Key handling: memory for the session, optional device storage with a warning (PRD 8.1) | Accounts, teams, shared keys (out of scope in PRD 1) |
| Engine tool layer of six tools (PRD 8.3) | AI-created targets without user confirmation (PRD 8.2 requires field-by-field acceptance) |
| Four roles (PRD 8.2) | |
| Guardrails: field tokens, provenance check, Zod validation, injection defence, cost cap (PRD 8.4) | |
| Consent drawer and "What's shared" (PRD 8.4) | |
| Eval suites: 40 prompts per role, mocks in CI, live nightly (PRD 8.4) | |

## 2. What earlier phases leave us

| Asset | Use in Phase 7 |
| --- | --- |
| `EngineClient` with solve, evaluate, link budget and verify (D12) | The tool layer is a thin wrapper, never a second path to the maths |
| Proposal and patch shape in the schema (PRD 11) | `propose_patch` output is the same shape the UI already applies |
| Override log and guidance cards (Phase 3, 4) | Improvement suggestions must land here, with engine deltas |
| Design sheet outputs (Phase 5) | Challenge and Explain read these fields, and only these |
| Relay skeleton with health, static and range serving (Phase 0, D6) | Gains provider routing and rate limiting |
| No-body logging and redaction (D17) | Extended to keys, prompts and responses |

## 3. Decisions

Put to the `oracle` agent through the pi-subagents extension on 6 December 2026.

### 3.1 Oracle consultations

| # | Question | Answer summary | Decision |
| --- | --- | --- | --- |
| Q1 | What is the smallest provider abstraction that keeps one contract suite passing across four providers? | Keep the PRD 8.1 interface verbatim. One `ChatEvent` union for text delta, tool call, tool result, usage, error and done; one tool-call shape; one stream protocol. The contract suite is a fixture matrix of adapter against streaming, tools, error, cancel and malformed tool JSON. Adapters translate and hold no policy | D49 |
| Q2 | How should the provenance checker verify free-typed numbers within 1% without false positives on units, ranges and versions? | A number is a claim only if an engine field of the same dimension exists in context; then compare within ±1%. Units, bands, dates and versions have no engine counterpart and are excluded by dimension matching rather than by pattern hacks. Unmatched numbers are flagged, never deleted, as PRD 8.4 says | D50 |
| Q3 | How can the relay rate-limit and handle CORS while storing nothing and logging no bodies or keys? | In-memory fixed-window counters keyed by client address, a static CORS allow-list from configuration, keys forwarded per request and dropped with the response. Anything persistent, such as Redis, would contradict "stores nothing" | D51 |
| Q4 | How should the 40-prompt suites avoid brittle golden-text comparison while catching field-level regressions? | Score structured fields only: schema validity, exact field values against engine truth, the provenance flag count, and any unapproved tool call. Prose is never compared; a nightly live run with rubric scoring is a signal, not a gate | D52 |

### 3.2 Decisions recorded

| ID | Decision | Consequence |
| --- | --- | --- |
| D49 | The PRD 8.1 interface is used verbatim; adapters translate only | P7-1 runs one suite across four adapters, and provider quirks cannot leak into the app |
| D50 | Provenance compares only dimension-matched claims, flags unmatched numbers, and treats rounded language as flagged rather than failed | P7-5 stays meaningful without false alarms on "about 500 km" |
| D51 | Rate limiting is an in-memory fixed window keyed by client address; CORS is a static allow-list; keys are forwarded per request | The relay stays stateless, which PRD 8.1 and 13.3 both require |
| D52 | Evals score structured fields, never prose | P7-3's "field-level exact" is a field diff; prompt wording changes do not break the gate |

### 3.3 Reading of PRD 8.1 and 13.3 to confirm

PRD 8.1 says the user's key "passes through the relay on your server and is never stored there". PRD 13.3 says the Node service "never logs request bodies, keys or search queries".

The only reading that satisfies both is stateless forwarding: the key arrives in the request, is used for that one upstream call, and is dropped with the response. No cache, no session, no disk. Raised in section 11 for confirmation alongside the rate-limit identity question.

Two operational notes follow. A corporate proxy makes per-address limiting imprecise, so trusting a forwarded-for header is a documented server setting, never enabled by default. And because nothing is stored, a restart resets the counters, which is acceptable for an internal tool of up to 50 users (PRD 1).

## 4. PRD deliverable to artifact map

| PRD section 14, Phase 7 builds | Artifact | Proved by |
| --- | --- | --- |
| Provider interface and adapters (PRD 8.1) | `packages/ai/src/providers/` | P7-1 |
| Relay routing, CORS, rate limits (PRD 8.1, 10.3) | `services/relay/src/ai/` | P7-2 |
| Key handling (PRD 8.1) | `packages/ai/src/keys.ts`, `apps/web/src/ai/KeyDialog.tsx` | P7-8 |
| Engine tool layer (PRD 8.3) | `packages/ai/src/tools/` | P7-4 |
| Four roles (PRD 8.2) | `packages/ai/src/roles/` | P7-3, P7-6 |
| Guardrails (PRD 8.4) | `packages/ai/src/guardrails/` | P7-5, P7-7 |
| Consent and sharing drawer (PRD 8.4) | `apps/web/src/ai/SharingDrawer.tsx` | manual plus P7-8 |
| Eval suites (PRD 8.4) | `fixtures/ai/`, `tools/ai-evals/` | P7-3, P7-6 |

## 5. Repository additions

```
packages/ai/src/
  providers/     anthropic, openai, gemini, openaiCompatible; one ChatEvent union
  tools/         get_project, run_solver, evaluate_layout, link_budget, geocode, propose_patch
  roles/         plainLanguage, improvement, challenge, explain
  guardrails/    field tokens, provenance checker, Zod validation, injection quoting
  transport/     relay client, streaming reader, cancel
services/relay/src/ai/
  route.ts       per-request key forwarding, no storage
  limits.ts      in-memory fixed window per client
  cors.ts        static allow-list from configuration
tools/ai-evals/
  run.mjs        recorded-mock mode and live mode
fixtures/ai/
  prompts/       40 per role with expected structured fields
  injected/      malicious KML and GeoJSON names
```

## 6. Work packages

### W7.1 Providers (L)

| Task | Detail |
| --- | --- |
| Interface | `LlmProvider` exactly as PRD 8.1: id, label, capabilities, listModels, chat with signal |
| Adapters | Anthropic, OpenAI, Gemini, OpenAI-compatible (PRD 8.1) |
| Events | One union: text delta, tool call, tool result, usage, error, done (D49) |
| Fallback | Providers without tool calling use JSON-schema output (PRD 8.1) |
| Gate | P7-1 |

### W7.2 Relay (M)

| Task | Detail |
| --- | --- |
| Routing | Provider and model in the path, key forwarded per request (D51) |
| Limits | In-memory fixed window per client (D51) |
| CORS | Static allow-list from configuration (D51) |
| Logging | No bodies, keys or query text; existing redaction extended (D17) |
| Gate | P7-2 |

### W7.3 Keys (S)

| Task | Detail |
| --- | --- |
| Session | Held in memory only (PRD 8.1) |
| Device | Optional remember, with an explicit warning (PRD 8.1) |
| Never written | Not in the project file, not in logs (PRD 11, 13.3) |
| Gate | P7-8 |

### W7.4 Tool layer (M)

| Task | Detail |
| --- | --- |
| Tools | `get_project`, `run_solver`, `evaluate_layout`, `link_budget`, `geocode`, `propose_patch` (PRD 8.3) |
| Side effects | Everything except `propose_patch` is read-only; a patch is applied only on user acceptance (PRD 8.3) |
| Sandbox | `run_solver` evaluates hypothetical inputs without touching the project (PRD 8.3) |
| Gate | P7-4 |

### W7.5 Roles (L)

| Task | Detail |
| --- | --- |
| Plain language | Free text to a schema-validated patch plus geocoded targets, shown as a field-by-field diff (PRD 8.2) |
| Improvement | Up to three changes, each run through the engine, only real improvements shown with engine deltas (PRD 8.2) |
| Challenge | Severity-ranked risks over the ten-item checklist (PRD 8.2) |
| Explain | Narrative of 400 words or fewer, numbers inserted from engine fields by template tokens, reused in the PDF (PRD 8.2) |
| Gates | P7-3, P7-6 |

### W7.6 Guardrails (L)

| Task | Detail |
| --- | --- |
| Field tokens | `{{layout.totalSatellites}}` style, filled from engine results (PRD 8.4) |
| Provenance | Dimension-matched claims within ±1%, unmatched flagged (D50) |
| Validation | Zod on every structured output, one retry with the error, then a clear failure (PRD 8.4) |
| Injection | Imported names and descriptions passed as quoted data, unable to trigger tools (PRD 8.4, P7-7) |
| Cost | 20k input token cap by default, visible cancel (PRD 8.4) |
| Gates | P7-5, P7-7 |

### W7.7 Consent and sharing (S)

| Task | Detail |
| --- | --- |
| Drawer | Exact payload shown before the first request per provider (PRD 8.4) |
| Consent | Asked once per provider, revocable (PRD 8.4) |
| Offline | AI panel unavailable with the reason; everything else works (PRD 8.1, P7-8) |
| Gate | P7-8 |

### W7.8 Evals (M)

| Task | Detail |
| --- | --- |
| Suites | 40 prompts per role, structured expectations (PRD 8.4, D52) |
| CI | Recorded mocks, field diffs (D52) |
| Nightly | Live providers, rubric signal, drift alarm (D52) |
| Gates | P7-3, P7-6 |

## 7. Gate matrix

| Gate | PRD pass criterion (PRD 14, Phase 7) | Implementation | Source |
| --- | --- | --- | --- |
| P7-1 | Adapter contract suite on mock servers covers streaming, tool calls, errors and cancel; every adapter passes | Fixture matrix, D49 | PRD 8.1 |
| P7-2 | No bodies or keys in logs; rate limit enforced | Log scan plus a limit test | PRD 13.3 |
| P7-3 | 40 plain-language prompts: 100% schema-valid, ≥ 90% field-level exact | Structured scoring, D52 | PRD 8.4 |
| P7-4 | Every displayed suggestion re-run through the engine, deltas from the engine | Tool call asserted per suggestion | PRD 8.2 |
| P7-5 | Provenance checker flags 100% of 50 seeded wrong numbers | Dimension matching, D50 | PRD 8.4 |
| P7-6 | Challenge output covers ≥ 90% of checklist categories on 10 designs | Category presence check | PRD 8.2 |
| P7-7 | Prompt-injection fixtures trigger no tool call and no patch | Injected names in imported files | PRD 8.4 |
| P7-8 | No key or offline: AI disabled with the reason, all core flows pass | End-to-end run with the panel disabled | PRD 8.1 |

## 8. Budgets

| Budget | Limit | Source |
| --- | --- | --- |
| Input tokens per request | 20,000 default cap | PRD 8.4 |
| Relay overhead | ≤ 300 ms p95 | PRD 9, P9-7 |
| AI never on the critical path | Core flows pass with AI disabled | PRD 8.1 |

## 9. Risks

| Risk | Effect | Control | Source |
| --- | --- | --- | --- |
| AI states wrong numbers | Bad decisions from confident text | Field tokens plus the provenance checker (D50) | PRD 17.1 |
| Provider API drift | An adapter breaks silently | Contract fixture matrix plus the nightly live run (D52) | PRD 8.4 |
| Prompt injection through imported names | Unwanted tool call or patch | Quoted data, injection fixtures, no patch without acceptance | PRD 8.4 |
| Rate limiting behind a proxy | Limits unreliable | Documented forwarded-for setting, never on by default (D51) | PRD 10.4 |
| Recorded mocks pass while live behaviour drifts | False confidence | Nightly live job as the drift alarm (D52) | PRD 8.4 |
| Prompt cost surprises | Bill shock | Token cap, visible cancel, per-request usage shown | PRD 8.4 |

## 10. Exit checklist

1. P7-1 to P7-8 pass, tagged `@gate-P7`, with evidence in `docs/phase-7-evidence.md`.
2. With no key and no network, every core flow still works (P7-8).
3. D49 to D52 recorded in `docs/decisions.md`.
4. The key-forwarding reading in section 3.3 is confirmed.
5. Phase 8 plan reviewed before Phase 8 starts.

## 11. Open questions

| Question | Proposal | Blocks |
| --- | --- | --- |
| Are keys forwarded per request (stateless) rather than held by the relay for a session? | Forward per request; the reading that satisfies PRD 8.1 and 13.3 together | W7.2 |
| Which model per role by default? | A capable general model for challenge and explain, a cheaper one for improvement | W7.5 |
| Are AI transcripts saved by default? | No; opt-in only, per PRD 11 | W7.7 |
| May the relay trust a forwarded-for header? | No by default; a documented server setting | W7.2 |
