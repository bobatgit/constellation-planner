# V1 inputs needed from you

Items where the work cannot proceed honestly without a human decision. Each row says what is needed, why it blocks, and which gate it unblocks. Nothing here is a task I can clear alone.

| # | Item | What is needed | Why it blocks | Gate |
| --- | --- | --- | --- | --- |
| 1 | PRD 4.5's `u̇` coefficient against the measured rate | A ruling on one of three options: correct the coefficient, restate the gate as a mean-element comparison, or accept a larger tolerance over a shorter window | PRD 4.5 uses `u(t)` to place satellites, and P2-5 measures positions, so `u̇` has to be the rate that aligns positions. At the equator, where no node or inclination term can confuse the result, a direct integration gives **1.099522e-3 rad/s**; `n(1 + 3·J2·(R/a)²)` gives **1.099532e-3**, a match to six significant figures, while PRD 4.5 gives `n(1 + 4.5·J2·(R/a)²)` = **1.101042e-3**. At LEO that difference accumulates to about **858 km per day**, against a 20 km gate. **History:** this was escalated, then retracted twice as I suspected my own oracle; the oracle has since been cleared (converged over steps from 0.25 s to 5 s, force verified against the gradient of the potential, apparent energy drift traced to an omitted potential term) and the equatorial measurement is now precise enough to check against the text by hand |

## Not blocking, recorded for completeness

| # | Item | What is needed | Why it is recorded |
| --- | --- | --- | --- |
| 2 | P1-2 four-browser evidence was completed | Nothing needed: nightly run 47712350103 has Edge, Firefox and WebKit green with Chromium on every push |
| 3 | Three manual gates arrive in later phases | Your sign-off when they arrive | P8-5 opens KMZ files in Google Earth, P9-6 needs keyboard and screen-reader passes, P9-4 needs issue triage |

## How this file is used

Every item is added the moment it is found, with what was tried first. Item 1 came from implementing W2.9's oracle, and it was escalated rather than patched because changing a PRD formula is not mine to decide.
