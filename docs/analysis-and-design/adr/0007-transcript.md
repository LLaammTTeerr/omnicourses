# ADR 0007: Storing the transcript

- Status: accepted (2026-11-27, Lâm)
- Amended: 15 November 2026, F2 reads no file ([amendment](#amendment-15-november-2026-paste-or-type-no-file)); 27 November 2026, deterministic client-side paste parser and pre-save diff ([amendment](#amendment-27-november-2026-deterministic-paste-parser-and-pre-save-diff))
- Date: 2026-10-28
- Deciders: Lâm (owner of F2 and `transcript`)
- Reviewer: Triết (the degree audit reads it), Dũng (the advisor reads it)

## Context

F2 (Vision §5) brings the student's transcript into OmniCourse. The degree audit (Triết) and the advisor (Dũng) read it; the SDP v2 handoff for that is "student record, 22 Nov". UC-02 fixes the behaviour:
- the student reviews every row, then saves the whole set (step 7);
- a later save replaces the earlier one (A5);
- a course in progress has no grade (A3), and neither does an exempted or pass/fail course;
- an incomplete row can't be saved (A2);
- a retaken course keeps every row (A6).

The curriculum schema (#23) is still changing, and no table stores a term yet.

## Decisions

| Decision | Alternatives rejected | Evidence |
| --- | --- | --- |
| **One table, `transcript_rows`: one row per course taken in a term.** Each row has course code, course name, credits, result, grade and term, plus `user_id … ON DELETE CASCADE`. | A `transcripts` parent table with rows under it | Nothing yet needs anything stored about a transcript as a whole. The cascade puts the rows in ADR 0004's export and purge with no extra code; `transcript.e2e-spec.ts` checks both. |
| **Saving replaces the whole set in one transaction** (`PUT /api/users/me/transcript`), after locking the user's row with `FOR NO KEY UPDATE` so two saves at once run one after the other. There are no per-row endpoints. | Create, update and delete per row; no lock; `FOR UPDATE` | UC-02 saves a reviewed set (step 7) and re-import replaces it (A5). Manual entry (A4) edits the same review table. Without the lock, two concurrent saves under READ COMMITTED merge into one set. The e2e test "waits for a save in progress" fails without the lock and passes with it. `FOR NO KEY UPDATE` conflicts with itself but not with the `FOR KEY SHARE` lock every foreign-key check takes, so a sign-in inserting a session for the same user doesn't wait; `FOR UPDATE` would block it ([PostgreSQL 18, Row-Level Locks](https://www.postgresql.org/docs/18/explicit-locking.html#LOCKING-ROWS)). |
| **The row stores what the transcript says**: its own course name and credits, and no foreign key to the curriculum's courses. | Reference `courses(code)` and take credits from there | UC-02 step 5 keeps courses outside the student's curriculum. #23's course table is about to change shape. Matching rows to the curriculum is the degree audit's job (AGENTS.md hard rule 1). |
| **Every row states its result: `graded`, `in_progress`, `exempt`, `pass` or `fail`, and it must be sent.** A row without one is refused (400). `grade` is `numeric(3,1)` from 0 to 10, required when the result is `graded` and null (or left out) otherwise. The DTO and a CHECK (`("result" = 'graded') = ("grade" IS NOT NULL)`) both enforce it. `result` is a `varchar` with a CHECK, not a PostgreSQL enum type. | `null` grade meaning in progress, with no result column; letter grades; a PostgreSQL enum type | Thông tư 08/2021/TT-BGDĐT grades a course on a 10-point scale rounded to one decimal, but an exemption ("miễn") or a pass/fail course has no such grade. Without a result, an exempt course could only be refused or saved as `grade: null`, which every reader takes for "in progress" (UC-02 A3), so the audit would count it as not done. Adding the column later would change what `null` means under the degree audit and the advisor. A required result keeps "incomplete, can't be saved" (A2) apart from every real outcome. A CHECK list is changed by one migration that drops and adds it; an enum value can't be removed without re-creating the type ([PostgreSQL 18, §8.7 Enumerated Types](https://www.postgresql.org/docs/18/datatype-enum.html)), and a value added in a transaction can't be used until it commits ([ALTER TYPE](https://www.postgresql.org/docs/18/sql-altertype.html)). `transcript.dto.spec.ts` covers each result and each mismatch; `transcript.e2e-spec.ts` covers the CHECK. |
| **The transcript records results; it never decides what they are worth.** Which results pass, count toward a requirement or count toward graduation (a `pass`, an `exempt`, a grade of 4.5) is the rule engine's call (AGENTS.md hard rule 1). Nothing in `transcript` encodes it. | Store a `counts` or `passed` flag | That would be an academic rule outside the engine. |
| **Every row is kept, even the same course twice in one term.** | Refuse a course listed twice in one term | UC-02 A6 and §7: "the import records what the transcript says and nothing more". Which attempt counts is the engine's call. |
| **Course codes are stored in one canonical form: upper-case letters A–Z and digits 0–9, 2 to 20 characters.** Input is trimmed and upper-cased; anything else is refused. The DTO and `ck_transcript_rows_course_code` both enforce it. #23's course catalog should use the same format, with the same CHECK on `courses.code`. | Store codes as typed; `varchar(50)` with no format check, as ADR 0005 has it | The degree audit matches transcript rows to the catalog by course code as plain strings (GLOSSARY: Course code); an old code that a revised curriculum replaced is matched through an equivalence the rule engine holds, not by rewriting the row. Two formats would leave a catalog course unsaveable here, or let the audit miss a match. |
| **Bounds on input, not rules**: at most 300 rows, credits 0–30, term years 2000–2100. | No bounds | They stop malformed or oversized requests. They are far outside any real transcript (APCS is about 140 credits), so they never decide an academic question. |
| **The term is stored as ADR 0009 encodes it**: `term_year` and `term_number`. | Deciding the encoding in this ADR, where other modules won't look | [ADR 0009](0009-term-encoding.md) holds the encoding every module shares. |
| **`TranscriptService.rowsFor(userId)` is the read contract.** It returns `TranscriptEntry[]`, a plain interface in `transcript-entry.ts` (course code, name, credits, result, grade, term), oldest term first. It is exported from `TranscriptModule`. | Other modules query the table, receive the entity, or receive the HTTP DTO class | Triết and Dũng depend on one function and a plain type, so the table can change behind it (SDP v2 handoff list). `transcript.e2e-spec.ts` covers it. |

## Amendment, 15 November 2026: paste or type, no file

**Decided (Lâm, Project Lead, 15 November 2026):** the student pastes the grades table or types the rows in. OmniCourse reads no transcript file: no PDF, no image, no upload.

Why: on 15 November 2026 the team found that neither school portal offers a transcript PDF to download ([guides plan, G07](../../requirements/guides-plan.md#g07-view-your-grades-b1)). The file that ADR 0003 and UC-02 expected does not exist.

What changes and what stays:

- The storage decisions above stay as they are. The pasted or typed rows go to the same review table, and only the saved rows land in `transcript_rows`.
- A paste is read by a deterministic parser in OmniCourse. No language model reads it (ADR 0003, AGENTS.md hard rule 1).
- No file is uploaded, so nothing is stored or deleted after reading. The 5 MB limit and the file deletion of UC-02 no longer apply.
- **Not decided on 15 November 2026:** the paste format, that is, which columns the pasted table has and how the parser maps the portal's results to `exempt`, `pass` and `fail`. *Resolved on 27 November 2026: see the amendment below.*
- Superseded: the first Consequence below ("the F2 parser turns the PDF into rows") and the open question about a real portal transcript. ADR 0003's F2 row, its open question about the PDF text layer, and ADR 0009's open question point here.

## Amendment, 27 November 2026: deterministic paste parser and pre-save diff

**Decided (Lâm, Project Lead, 27 November 2026):** `TranscriptView.vue` and `src/frontend/src/transcript/paste.ts` parse a pasted TSV / HCMUS portal grades table deterministically in the browser, populate the editable student review table, and show a pre-save diff summary before replacing an existing saved transcript.

| Decision | Alternatives rejected | Evidence |
| --- | --- | --- |
| **Client-side deterministic TSV / portal grades-table parser (`paste.ts`).** Pasted text is parsed in the browser into `DraftRow` items (term, canonical course code, course name, credits, result and 0–10 grade): numeric grades map to `graded`, exemptions (`M` / `Miễn`) to `exempt`, pass/fail marks to `pass` / `fail`, and ungraded rows to `in_progress`. Incomplete or unrecognised cells surface inline field errors (`problems` in `rows.ts`) in the review table before save can run. | Server-side paste endpoint; language-model extraction (forbidden by [ADR 0003](0003-language-model-scope.md)); silently skipping malformed rows | Pasted raw text never leaves the browser, preserving [ADR 0003](0003-language-model-scope.md) and AGENTS.md hard rules 1 and 3. Inline review meets UC-02 steps 4–6 and A1–A3; `paste.spec.ts` and `TranscriptView.spec.ts` cover synthetic portal tables and malformed rows. |
| **Pre-save diff summary before overwriting a saved transcript (UC-02 A5).** When the student already has saved `transcript_rows`, `TranscriptView.vue` computes and displays the rows added, changed and removed against the saved baseline before sending `PUT /api/users/me/transcript`. | Immediate overwrite with no comparison; server-side diff preview endpoint | UC-02 A5 requires showing added, changed and removed rows when replacing an existing transcript. The client already holds both the loaded baseline and the draft rows, so the comparison needs no extra round trip and leaves the backend `PUT /api/users/me/transcript` contract unchanged. |

What is built today is in the [README feature table](../../../README.md#what-is-built).

## Consequences

- *(Superseded 15 November 2026: no file is uploaded; `paste.ts` parses pasted grades text in the browser into rows for the review table, and only the saved rows land in `transcript_rows`.)*
- Other modules adopt the term encoding of [ADR 0009](0009-term-encoding.md), and #23's catalog the course-code format above, or change them before they ship.
- *(Closed 27 November 2026 by `paste.ts` and the amendment above: portal exemptions, pass/fail marks, numeric grades and ungraded rows map deterministically into `TranscriptResult`.)*
- 2026-11-26: The pg driver returns a `numeric` column as a string. The entity turns `grade` back into a number when it reads a row.
- 2026-12-25 (copied from the planner's decision, [#531](https://github.com/LLaammTTeerr/omnicourses/issues/531) and [ADR 0014](0014-plan-model.md); written up by an agent, and the owner of `transcript` had not confirmed it when this was written): **rows edited from an older copy of the transcript are refused.** `PUT /users/me/transcript` takes `expectedUpdatedAt`, the `updatedAt` of the copy the rows were edited from (null for an empty copy), and answers 409 `transcript_changed` when another copy is saved by then; the check, the write and the answer share one transaction and the lock on the account row. `updatedAt` is the `created_at` of the rows: every save inserts all of them again, so it needs no column of its own. The review table then keeps the student's edits, counts them against the newest saved rows and says nothing was saved; saving again replaces those rows. Save rests for a second after the refusal, so that the second press of a double click does not answer a notice nobody has read. The planner drops the unsaved change instead: there it is one step that was about to be saved, here it can be a whole table typed by hand. The table saves again without a word when the newest rows are the ones the student edited from, or its own: rows it sent and got no answer for. It forgets those once the student takes that edit back, because from then on the same rows may come from another device. The field is optional: a request without it replaces whatever is saved, as before.
