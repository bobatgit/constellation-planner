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

None. This release candidate has not been distributed, so there are no reports from users yet. P9-4's "every feedback issue triaged; no open high-severity issue" is therefore true by there being nothing to triage, which is recorded plainly rather than presented as a clean record earned under load.

## Reports closed during development

The defects found by review and by tests are recorded where they were found: the review tables in each `docs/phase-N-evidence.md`, and the commit messages that name what found each one. They are not repeated here, because a duplicate record drifts from the original.
