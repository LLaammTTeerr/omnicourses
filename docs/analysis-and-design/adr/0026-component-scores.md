# ADR 0026: Component scores entered by the student

- Status: proposed
- Date: 2026-12-29
- Deciders: Lâm (owner of `transcript`)

## Context

The transcript screen opens a course row on its component scores: midterm, final, lab, project, each with a weight and a score. [ADR 0007](0007-transcript.md) stores one final grade per row and nothing below it, so the student enters the components.

## Decisions

| Decision | Alternatives rejected | Evidence |
| --- | --- | --- |
| **A table of their own, `transcript_component_scores`, keyed by course attempt**: student, course code, term year and term number, then position. | A foreign key to `transcript_rows`; a JSON column on the row | Every transcript save deletes all rows and inserts them again under new ids (ADR 0007), so a key to the row or a column on it would lose the components at each save. The term is in the key because a retake has components of its own. |
| **They never reach the rule engine**, the degree audit, an average, the transcript grade or the advisor. `TranscriptModule` does not export the service that reads them. | Working out the course grade from them; showing them to the advisor | They are the student's own notes, not a school record, and a grade worked out from them could contradict the transcript (AGENTS.md hard rule 1). The final grade stays the transcript row's. A unit test checks the module's exports, and an e2e test that saving them changes neither the transcript nor the audit. |
| **A transcript save deletes the components of every attempt it no longer holds**, in the same transaction, through the save listener of `TranscriptService`. | Keeping them in case the row comes back; a periodic clean-up | A student who removes a course expects its scores to go too. Saving components takes the same account lock as a transcript save, so neither can leave components without a row. |

## Consequences

- Correcting the course code or the term of a saved row makes it another attempt, so its components are deleted.
- The same course twice in one term shares one list, because both rows have the same key.
- `user_id` cascades, so the account export and deletion of [ADR 0004](0004-account-export-and-deletion.md) cover the table.
