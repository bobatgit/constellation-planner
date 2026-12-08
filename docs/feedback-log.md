# Feedback log

The triage record for PRD 9.4 and gate P9-4. One row per report, with the severity the report was triaged at, the decision, and where the fix is recorded.

## Severity levels

| Level | Meaning | Handling |
| --- | --- | --- |
| S1 | A wrong result, a lost project, or a broken core flow | Blocks the release; fixed before V1 |
| S2 | A real defect with a workaround | Fixed in the release if the fix is small, otherwise recorded in `docs/user-inputs-needed-v1.md` |
| S3 | Friction: wording, layout, an unclear message | Recorded, scheduled after V1 |
| S4 | A preference, a cosmetic detail | Recorded, not scheduled |

A report is triaged within one working day of arriving, and the triage is a row here rather than a label in an external tracker, so the record survives whatever tool is in use.

## Open reports

A guided walkthrough of the release candidate on 6 December produced the reports below. They are the first real user reports in this log, and three of them are S1 or S2 against the release, so the earlier "none" is now closed as no longer true.

| Report | What was seen | Level | Disposition |
| --- | --- | --- | --- |
| 11 | Only Zurich and Switzerland are visible; the rest of the world is blank | **S1** | The committed extract is a single city cut (`apps/web/public/maps/zurich.pmtiles`, 3.2 MB, `MAP_PATH` default `/maps/zurich.pmtiles`). A constellation planner whose map covers one city cannot place a global target. A world basemap is now a release requirement, not a nicety |
| 12 | The inputs and the outputs are not understood: which are mandatory, what the result means, what "minimum inclination" and "constellation inclination" are for, and how to choose inputs from them | **S1** | The product's core output is unintelligible to its own user. Marking, naming and in-place explanation are required before V1 is called usable |
| 5 | The drawing toolbar sits at the top left of the whole page and covers the project title, instead of sitting on the map | **S2** | Cause found: `.draw-toolbar` is absolutely positioned and `.panel--centre` (its parent) has no positioning context, so it anchors to the page. Fix is a containing block on the map pane |
| 2 | At 200 % zoom, and in a narrow window, the boxes rearrange correctly but no scrollbar appears, so the rest cannot be reached | **S2** | The shell fills the viewport and the panels scroll internally; once the top bar wraps, the content that overflows the shell has nowhere to scroll. Needs the shell itself to scroll |
| 1, 4, 6 | Keyboard operation, a screen reader and the timing all pass | — | Recorded as passing. Accessibility beyond the automated check is not a V1 design priority by the user's decision, recorded here so the P9-6 manual gate is closed as a decision rather than as an unmet gate |
| 3, 7, 8, 10 | The assistant exchange, the clean-clone rebuild, an internal deployment and a penetration test are all deferred by the user | — | Recorded as deferred, not dropped. The app is internal-only, so the pen test is the least urgent of them |
| 9 | The data-sourcing question was not understood | — | The question was badly put. It is restated in plain terms below rather than repeated |

## Report 9 restated

Four data sets are missing, and each one is a number the app refuses to invent:

| Data set | What it would change | What the user would see |
| --- | --- | --- |
| ITU-R rain and attenuation models (P.618 and the regional tables) | The link budget for a rainy region | A loss figure instead of "table-missing" |
| ETSI MODCOD tables | Which modulation a link can actually close | A modulation recommendation instead of a degraded state |
| Twelve operator link budgets and presets | Sensible starting values for a new project | A preset instead of blank fields |
| Cited band-plan rows | Which bands are allowed where | A regulatory warning with a source instead of "unverified" |

The choice is only about order: which one is worth obtaining first. The reason the question matters is that the first three are purchasable documents and the fourth needs a person to read a regulator's table and cite the row.

## Reports closed during development

The defects found by review and by tests are recorded where they were found: the review tables in each `docs/phase-N-evidence.md`, and the commit messages that name what found each one. They are not repeated here, because a duplicate record drifts from the original.
