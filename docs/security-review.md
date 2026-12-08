# Security review

The review PRD section 13.3 and gate P9-5 ask for, written from the code rather than from an intention. It covers what was checked, what was found, and what still needs a tool or a person.

## Scope

| Surface | What it is |
| --- | --- |
| The relay | A stateless Fastify service: static hosting with range support, place search over a local SQLite index, a short-link expander, and an LLM proxy |
| The browser app | No accounts, no server-side sessions; the only secret is a provider key the user supplies |
| The proxies | A provider key forwards from the browser to the provider through the relay; the relay stores nothing |
| The build | Dependency audit and licence compatibility; no generated data or credential in the tree |

## What the review checked, and what it found

| Check | Result |
| --- | --- |
| Does the relay log a body, a key or a query? | Request logging is off, the logger redacts `authorization`, `x-api-key` and `x-provider-key`, and the only warning the proxy writes names the provider. A test asserts a response never contains a caller's key |
| Can a caller choose where the proxy sends data? | No. The provider comes from the server's configuration; the client names a provider and a model, and an unknown provider is a 404 that does not echo the name |
| Can a caller smuggle a second credential upstream? | No. The proxy drops the caller's `authorization`, `x-api-key` and `content-type` and sets its own |
| Can a page on another origin use the relay with a visitor's key? | No. A cross-origin request is refused unless its origin is in the configured allow-list; a same-origin request, which the relay itself serves, is recognised by host comparison |
| Can a client exhaust the relay? | A fixed-window limit per client applies to `/api/` only, so map tiles and JavaScript chunks cannot be throttled, and a refused request carries `Retry-After` |
| Can a client name a prototype member as a provider? | No. The lookup is an own-property check, so `toString` and `__proto__` are 404s |
| Does imported text become an instruction? | No. Imported text is wrapped as data, and a role runs no tool unless the user typed a request |
| Can a model's number reach a reader unchecked? | Only through the provenance checker, which compares dimension-matched claims within one percent and flags the rest; the report's numbers are engine tokens, and a literal in a template is reported |
| Are dependencies free of known high or critical findings? | `pnpm audit --audit-level high` reports none; it runs in CI, because it needs the registry |
| Is every dependency GPL-3.0-compatible? | Yes: 177 packages across MIT, ISC, BSD-2-Clause, BSD-3-Clause, Apache-2.0, BlueOak-1.0.0 and MPL-2.0, each allowed with a recorded reason by `check-licences.mjs` |

## Findings

No high or critical finding was identified by this review. The two defects the Phase 7 review found in this area are fixed and recorded: a fail-closed origin list that also refused same-origin requests, and a provider lookup that could resolve a prototype member.

## What this review did not do

- **No penetration test of the running relay.** The plan names one, and it needs a deployed instance, a scanner and time; nothing in this repository can stand in for it. It is recorded in `docs/user-inputs-needed-v1.md`.
- **No threat model of the provider APIs themselves.** The relay forwards; it does not audit what a provider returns beyond the provenance and injection checks.
- **No review of the deployment's TLS, proxy or network rules.** Those belong to whoever operates the service, and `compose.yaml` is a development convenience, not a hardened deployment.

## Trust boundaries, stated plainly

1. The browser holds the only secret, and the user chooses whether it is remembered on the device.
2. The relay is a pass-through for that secret: it must not log it, store it, or let another origin borrow it.
3. The engine never sees a network, a clock or a document; every number a user reads came from code in this repository or from a cited table.
4. Imported data is data; an instruction inside it has no path to a tool call.
