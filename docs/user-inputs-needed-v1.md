# V1 inputs needed from you

Items where the work cannot proceed honestly without a human decision. Each row says what is needed, why it blocks, and which gate it unblocks. Nothing here is a task I can clear alone.

| # | Item | What is needed | Why it blocks | Gate |
| --- | --- | --- | --- | --- |
| 1 | P2-5 comparison method, not the PRD | Nothing yet: I am re-testing my own oracle first. No decision is needed from you at this time | A reviewer pointed out that my numerical oracle starts from a **circular osculating** state while the engine treats `(a = R+h, e = 0)` as **mean** elements. That difference is of order J2·a and grows along-track at about 1.4e-3·n·t, which is precisely the 857.8 km I reported. The PRD 4.5 formula also matches standard secular theory, so **the fault is probably mine, not the PRD's** | P2-5 |

## Not blocking, recorded for completeness

| # | Item | What is needed | Why it is recorded |
| --- | --- | --- | --- |
| 2 | P1-2 has no four-browser result from CI yet | Nothing from you; noted so the record is accurate | Chromium passes on every push; WebKit and Edge pass in the nightly workflow; Firefox passes the whole suite serially and is now configured that way, but the CI job that would prove it has not completed a green run yet |
| 3 | Three manual gates arrive in later phases | Your sign-off when they arrive | P8-5 opens KMZ files in Google Earth, P9-6 needs keyboard and screen-reader passes, P9-4 needs issue triage |

## How this file is used

Every item is added the moment it is found, with what was tried first. Item 1 came from implementing W2.9's oracle, and it was escalated rather than patched because changing a PRD formula is not mine to decide.
