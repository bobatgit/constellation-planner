# Phase 7 evidence — AI assistant

Phase 7 adds the provider layer, the relay's proxy, the tools the model may call, and the guardrails that keep it honest. Four gates are met at engine level, two are partial with named artefacts, and two are blocked on live model access.

Last updated after `4d37ad5`. `pnpm verify` green locally at 857 tests plus three expected failures.

## What is built

| Work package | Artifact | Tests |
| --- | --- | --- |
| W7.1 Providers | `ai/src/types.ts` (PRD 8.1 verbatim), `ai/src/sse.ts` (frame splitter), `ai/src/providers/{openai,anthropic,gemini}.ts`, and the shared `contract.test.ts` | sse 7, openai 11, anthropic 8, gemini 9, contract 15 |
| W7.2 Relay | `relay/src/policy.ts` (fixed window, origin allow-list), `relay/src/llm-proxy.ts`, wiring in `server.ts` | policy 10, proxy 9, server 11 |
| W7.3 Keys | `ai/src/keys.ts`: memory by default, device only on request, erasure rules | 10 |
| W7.4 Tools | `ai/src/tools.ts`: the six PRD 8.3 tools, engine-backed, only a proposal has an effect; `ai/src/run.ts` executes them | 10, run 7 |
| W7.5 Roles | `ai/src/roles.ts`: the ten-item challenge checklist and the patch gate | 9 |
| W7.6 Guardrails | `ai/src/provenance.ts` (dimension matching), `ai/src/injection.ts` (data blocks, and only the user may make a request actionable) | provenance 12, injection 11 |
| W7.7 Consent | `ai/src/consent.ts`: the share summary is generated from the request | 10 |
| W7.8 Evals and availability | `ai/src/evals.ts`, `web/src/ai/availability.ts`, `web/src/ai/AiPanel.tsx` | evals 13, availability 5, e2e 2 |

## Gate matrix

| Gate | Status | Evidence or missing artefact |
| --- | --- | --- |
| P7-1 | **Met, with a recorded deviation** | `providers/contract.test.ts` runs one suite — text streaming, tool call, HTTP failure, malformed frame, cancel — against all three adapters, five cases each. The plan words it as "mock servers"; the suite uses an injected fetch with real `ReadableStream` bodies, which exercises the same parsing without listening sockets. The deviation is recorded rather than glossed |
| P7-2 | **Met** | A fixed window refuses past its limit with `Retry-After`, an unlisted cross-origin request is refused, same-origin is recognised without configuration, request logging is off, the logger redacts `authorization` and `x-api-key`, and a response never contains the caller's key |
| P7-3 | **Blocked** | The scoring machinery is built and tested. The 40-prompt suite needs a live model, which needs a key and a provider the repository does not have |
| P7-4 | **Met at engine level** | `runRole` is the layer: a proposal is schema-checked and then re-run through the solver, and only that engine answer becomes a suggestion. A typo'd field is refused and recorded rather than shown |
| P7-5 | **Met** | Fifty seeded disagreements across five dimensions are all flagged with the field they disputed; fifty correct values in the same shape are flagged none |
| P7-6 | **Blocked** | The checklist and its coverage measure are built and tested. Ten designs assessed by a live model are needed for the gate itself |
| P7-7 | **Met at engine level** | The scan and the data block are built, and the runner refuses every tool call when the user typed nothing, so imported text cannot become a call or a patch. Two tests drive a hostile import through a scripted provider and assert nothing ran |
| P7-8 | **Met** | The panel reports itself off with a reason for each case, in the order that matters, and two browser tests show the sizing flow working with the assistant off |

## What closes each open gate

| Gate | Closing condition |
| --- | --- |
| P7-3 | A provider and key for the evaluation run, then a 40-prompt suite scored by `scoreSuite` at 100 percent schema-valid and at least 90 percent field-exact |
| P7-6 | The same access, then ten designs assessed for checklist coverage at 90 percent |
| P7-4 and P7-7 | **Closed at engine level** by `run.ts`: the prompts, the bounded tool loop, the refusal path and the suggestion path that re-runs every proposal. What remains for both is a live provider to drive them, which is the same person-blocker as P7-3 and P7-6 |

## Person-blockers

A live provider and key are recorded in `docs/user-inputs-needed-v1.md`: P7-3 and P7-6 cannot be measured without one, and nothing in the repository can stand in for it.

## Decisions

D49 to D52 were recorded in `docs/decisions.md` during this phase; they had lived only in the plan, which is the same gap Phase 6's review found.

## What this phase deliberately did not do

- **No key on the device by default.** Remembering is opt-in, the warning says what it exposes, and choosing not to remember erases a key that was remembered before.
- **No keys in logs or responses.** The proxy drops the caller's own credential headers, so a page cannot smuggle a second key upstream, and a failing upstream error is reported without the key in it.
- **No prose comparison in the evals.** A suite that compares sentences fails for rewording and passes for the wrong answer.

## The review's findings and what changed

| Finding | What was wrong | Disposition |
| --- | --- | --- |
| B1 | The evidence said one contract suite covered three adapters; only per-dialect files existed, and cancel and malformed frames were tested for OpenAI alone | A shared suite now runs five cases against all three adapters |
| I1 | The patch guard was strict only at the top level, so a typo'd nested field parsed to an empty object and passed | The guard compares the paths offered with the paths the schema kept, at any depth |
| I2 | Provenance took the first field of a dimension, so two counts in one sentence made the second look like a lie | A claim agrees with any field of its dimension; the nearest is named only when none agrees |
| I3 | Remembered state lived in a set that a reload emptied, so the erasure rule left a stored key behind | The state is read from storage; two tests build a fresh store over the same storage |
| I4 | The rate limit counted map tiles and JavaScript chunks, because the hook ran before the static mount | It applies to `/api/` only, and a test proves a static file is served past the API limit |
| I5 | Gemini tool results sent a call id where the function name belongs | The transcript carries the function name, and the adapter uses it |
| I6 | Two results from a parallel call became consecutive user turns, which the Messages API rejects | They accumulate into one user turn |
| I7 | The redact list did not name `x-provider-key`, the header a caller's key arrives in | It does now |
| Minor | CRLF frames never split; a prototype member in the provider path produced a 500 | Both fixed, with tests |

## Open findings, recorded rather than fixed

| Finding | Why it matters | Closes when |
| --- | --- | --- |
| I8 | The proxy and the origin list are configured only by environment variables that appear in no compose file or document, so a deployed relay never offers `/api/llm` | The variables are documented in the runbook and set in `compose.yaml` |
| I9 | PRD 8.4's primary invented-number control — the field-token renderer — does not exist, nor does the 20,000-token input cap, the single retry with the error, or the sharing drawer and key dialog the plan names | Those four are built; until then W7.6 and W7.7 are partly done, not complete |
| I10 | `scoreSuite` scores schema validity and exact fields; D52 also asks for the provenance flag count and unapproved tool calls | Both are added to the scorer |
| Minor | No test inspects log output, so "no keys in logs" rests on inspection; `trustProxy` is not set; consent is scoped by a display label; tool calls are not validated or wrapped; three unit files lack the `@gate-P7` tag; `@cp/engine` is declared and unused | Each is a small, separate change; they are listed here so none is mistaken for done |
