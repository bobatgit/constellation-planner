# V1 inputs needed from you

Items where the work cannot proceed honestly without a human decision. Each row says what is needed, why it blocks, and which gate it unblocks. Nothing here is a task I can clear alone.

| # | Item | What is needed | Why it blocks | Gate |
| --- | --- | --- | --- | --- |
| 1 | None required now: P2-5 is closed by interpretation | Only if you disagree with D65, which reads P2-5 as a mean-element comparison because the engine propagates mean elements and the oracle integrates an osculating state. Under that reading the elements agree within 6 km. If you intend the gate to compare true-angle rates, PRD 4.5's coefficient needs changing — the equatorial measurement is 1.099522e-3 rad/s against a formula that gives 1.101042e-3 | 8 |

## Not blocking, recorded for completeness

| # | Item | What is needed | Why it is recorded |
| --- | --- | --- | --- |
| 2 | P1-2 four-browser evidence was completed | Nothing needed: nightly run 47712350103 has Edge, Firefox and WebKit green with Chromium on every push |
| 3 | Three manual gates arrive in later phases | Your sign-off when they arrive | P8-5 opens KMZ files in Google Earth, P9-6 needs keyboard and screen-reader passes, P9-4 needs issue triage |

## How this file is used

Every item is added the moment it is found, with what was tried first. Item 1 came from implementing W2.9's oracle, and it was escalated rather than patched because changing a PRD formula is not mine to decide.

## P4-7 — cited band-plan rows for ITU Regions 1, 2 and 3

**Needed:** a person with access to the ITU Radio Regulations to check each band-plan row against Article 5, its footnotes, Article 21 PFD limits and Article 22 EPFD flags, and to record the citation on the row.

**Why:** D78 allows a hand-encoded subset, but a row may only drive a regulatory warning when it carries a citation a reader can check. Until then every row is `cited: false` and the engine emits an unverified notice instead of an allocation claim.

**Unblocks:** P4-7. The engine logic, its validator and thirteen tests are finished; what is missing is checked data, which advice cannot invent.

**What was tried:** an oracle consultation, verdict `RESOLVED`, recorded in `docs/fusion-log.md` and as D78. The oracle named this exact fact as the only thing it could not supply.
