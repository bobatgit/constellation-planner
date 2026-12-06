# V1 inputs needed from you

Items where the work cannot proceed honestly without a human decision. Each row says what is needed, why it blocks, and which gate it unblocks. Nothing here is a task I can clear alone.

| # | Item | What is needed | Why it blocks | Gate |
| --- | --- | --- | --- | --- |
| 1 | PRD 4.5 closed form cannot meet the P2-5 bound | A ruling on one of three options: add the missing along-track term to PRD 4.5, subtract the secular along-track bias before comparing, or shorten the comparison window from 24 h | The PRD formula gives `u̇ = n[1 + 1.5·J2·(R/a)²·(4cos²i − 1)]`. Against a numerically integrated two-body plus J2 orbit it drifts along-track at about 35.7 km/h at 550 km and 53°, so after 24 h the separation is **857.8 km**, not the 20 km the gate allows. MEO is 27.1 km against 5 km. GEO passes. The oracle measured the drift as `≈ (3/2)·J2·(R/a)²·n·t`, confirmed the oracle integrator is sound (energy conserved, 10 km radius oscillation, 0.6 m agreement at the epoch), and ruled that the `u̇`-versus-`n` convention idea explains only 0.44 km | P2-5 |

## Not blocking, recorded for completeness

| # | Item | What is needed | Why it is recorded |
| --- | --- | --- | --- |
| 2 | P1-2 has no four-browser result from CI yet | Nothing from you; noted so the record is accurate | Chromium passes on every push; WebKit and Edge pass in the nightly workflow; Firefox passes the whole suite serially and is now configured that way, but the CI job that would prove it has not completed a green run yet |
| 3 | Three manual gates arrive in later phases | Your sign-off when they arrive | P8-5 opens KMZ files in Google Earth, P9-6 needs keyboard and screen-reader passes, P9-4 needs issue triage |

## How this file is used

Every item is added the moment it is found, with what was tried first. Item 1 came from implementing W2.9's oracle, and it was escalated rather than patched because changing a PRD formula is not mine to decide.
