# Phase 7 evidence — AI assistant

Phase 7 adds the provider layer, the relay's proxy, the tools the model may call, and the guardrails that keep it honest. Four gates are met at engine level, two are partial with named artefacts, and two are blocked on live model access.

Last updated after `4d37ad5`. `pnpm verify` green locally at 857 tests plus three expected failures.

## What is built

| Work package | Artifact | Tests |
| --- | --- | --- |
| W7.1 Providers | `ai/src/types.ts` (PRD 8.1 verbatim), `ai/src/sse.ts` (frame splitter), `ai/src/providers/{openai,anthropic,gemini}.ts` | sse 6, openai 11, anthropic 7, gemini 8 |
| W7.2 Relay | `relay/src/policy.ts` (fixed window, origin allow-list), `relay/src/llm-proxy.ts`, wiring in `server.ts` | policy 6, proxy 8, server 7 |
| W7.3 Keys | `ai/src/keys.ts`: memory by default, device only on request, erasure rules | 10 |
| W7.4 Tools | `ai/src/tools.ts`: the six PRD 8.3 tools, engine-backed, only a proposal has an effect | 10 |
| W7.5 Roles | `ai/src/roles.ts`: the ten-item challenge checklist and the patch gate | 9 |
| W7.6 Guardrails | `ai/src/provenance.ts` (dimension matching), `ai/src/injection.ts` (data blocks, and only the user may make a request actionable) | provenance 12, injection 11 |
| W7.7 Consent | `ai/src/consent.ts`: the share summary is generated from the request | 10 |
| W7.8 Evals and availability | `ai/src/evals.ts`, `web/src/ai/availability.ts`, `web/src/ai/AiPanel.tsx` | evals 13, availability 5, e2e 2 |

## Gate matrix

| Gate | Status | Evidence or missing artefact |
| --- | --- | --- |
| P7-1 | **Met, with a recorded deviation** | The contract matrix runs for three adapters over streaming, tool calls, errors, malformed arguments and cancel. The plan words it as "mock servers"; the matrix uses an injected fetch with real `ReadableStream` bodies, so it exercises the same parsing without listening sockets. The deviation is recorded rather than glossed |
| P7-2 | **Met** | A fixed window refuses past its limit with `Retry-After`, an unlisted cross-origin request is refused, same-origin is recognised without configuration, request logging is off, the logger redacts `authorization` and `x-api-key`, and a response never contains the caller's key |
| P7-3 | **Blocked** | The scoring machinery is built and tested. The 40-prompt suite needs a live model, which needs a key and a provider the repository does not have |
| P7-4 | **Partial** | Every tool that answers goes through the engine or the application, and `propose_patch` returns a proposal without touching anything. The role execution layer that would display a suggestion and re-run it is not wired, so no displayed suggestion exists to check yet |
| P7-5 | **Met** | Fifty seeded disagreements across five dimensions are all flagged with the field they disputed; fifty correct values in the same shape are flagged none |
| P7-6 | **Blocked** | The checklist and its coverage measure are built and tested. Ten designs assessed by a live model are needed for the gate itself |
| P7-7 | **Partial** | The scan, the data block and the "only the user's words make a request actionable" rule are built and tested. The end-to-end fixture set that drives a role with hostile imported text needs the role execution layer |
| P7-8 | **Met** | The panel reports itself off with a reason for each case, in the order that matters, and two browser tests show the sizing flow working with the assistant off |

## What closes each open gate

| Gate | Closing condition |
| --- | --- |
| P7-3 | A provider and key for the evaluation run, then a 40-prompt suite scored by `scoreSuite` at 100 percent schema-valid and at least 90 percent field-exact |
| P7-6 | The same access, then ten designs assessed for checklist coverage at 90 percent |
| P7-4 and P7-7 | The role execution layer: prompts, a tool loop, and the suggestion path that re-runs every proposal through the engine. This is work, not data, and it is the next phase-7 increment |

## Person-blockers

A live provider and key are recorded in `docs/user-inputs-needed-v1.md`: P7-3 and P7-6 cannot be measured without one, and nothing in the repository can stand in for it.

## Decisions

D49 to D52 were recorded in `docs/decisions.md` during this phase; they had lived only in the plan, which is the same gap Phase 6's review found.

## What this phase deliberately did not do

- **No key on the device by default.** Remembering is opt-in, the warning says what it exposes, and choosing not to remember erases a key that was remembered before.
- **No keys in logs or responses.** The proxy drops the caller's own credential headers, so a page cannot smuggle a second key upstream, and a failing upstream error is reported without the key in it.
- **No prose comparison in the evals.** A suite that compares sentences fails for rewording and passes for the wrong answer.
