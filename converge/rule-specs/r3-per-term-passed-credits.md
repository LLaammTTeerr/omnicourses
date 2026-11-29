# R3: passed credits of one term, counted through the curriculum

## 1. Decision

Dũng, 29 November 2026 (delegated by the Project Lead), #240: "R3: B", with the note: "Tuân thủ theo các điều luật được nêu trong chương trình đào tạo, ví dụ APCS: Khi số tín chỉ Computer Science (A) vượt quá mức yêu cầu, nó có thể đẩy số tín chỉ thừa sang mục Computer Science (C)". Meaning: a term's passed credits are counted as the accumulated credits are, through the curriculum.

## 2. Today

- `src/backend/src/rules/audit.ts:204`: `passedCredits` = sum of `e.credits` over the term's passing rows (after `deduplicateTermRows`, line 152). Unmatched courses count, and transcript credits count even when the curriculum gives fewer.
- `audit.ts:61-82` `creditSummary`: `accumulated` = for each course (one record per code, last completed attempt official) that is passed and placed in a group, `creditsOf` (the smaller of curriculum and transcript credits, `coverage.ts:22`). Thể dục and GDQP are in `accumulated`, not in `towardTotal`. No group caps `accumulated`.
- Year level and classification at each term end (#218) use `creditSummary` on records as of the term (`audit.ts:189-212`: `cumulativeAccumulatedCredits`, `cumulativeYearLevel`). The as-of audit (#215, `audit.ts:28`) filters rows first. Neither reads `passedCredits`.

Example (`audit.e2e-spec.ts` transcript, term 2024-1): CS160 4, CM102 4, PH211 4 exempt, BAA00030 4 pass, ZZ101 3 (not in the curriculum), MTH251 failed. Today `passedCredits` = 19; `cumulativeAccumulatedCredits` = 16. Over five terms the rows add to 53; `accumulated` is 50.

## 3. Change

"The same way" has two readings:

- **(i) Increase**: `cumulativeAccumulatedCredits` of this term minus that of the previous transcript term (0 for the first).
- **(ii) This term's counted courses**: the term's passing rows whose code is in `placed`, each `creditsOf(place.course, e.credits)`.

They differ only when a course already passed is sat again later. Example: CS160 passed 8.0 in 2024-1, improvement in 2025-1.
- Improvement 9.0: (i) 2025-1 = 0; (ii) 2025-1 = 4.
- Improvement 4.0 (the last attempt is official, Điều 14, so CS160 is now failed): (i) 2025-1 = -4; (ii) 2025-1 = 0, and the terms add to 4 more than `accumulated`.

Neither reading changes a past term after a later one: both read only rows up to the term. Overflow cannot change either: it only moves credits between groups (`coverage.ts:68-80`) and `accumulated` ignores it. Choice: open point 1.

Code (about 5 lines in `audit.ts`):
- (i): `termSummaries` passes the previous summary's `cumulativeAccumulatedCredits`; `termSummary` sets `passedCredits: toDate.accumulated - previous`.
- (ii): a helper `countedTermCredits(entries, placed)` beside `termAttempts`.

`TermSummary.passedCredits` keeps its name and type. Unchanged: `credits` (load), `attempts` (transcript credits), averages, caps, every `cumulative*` field, groups, graduation.

## 4. Contract and screens

`openapi.json`: no new field or enum; the meaning changes. Add a description to `TermSummaryDto.passedCredits` (`src/backend/src/audit/audit.dto.ts:327`) and regenerate: "Passed credits of this term, counted as `credits.accumulated` is: curriculum courses only, the smaller of transcript and curriculum credits."

Screen: `src/frontend/src/audit/AuditView.vue:232`, column `m.passed` ("Đạt" / "Passed", `audit/messages.ts:196, 318`). The dashboard never shows this field; its "by term" strip draws `attempts` with transcript credits (`dashboard/dashboard.ts:217-220`), unchanged. Proposed header hint (**to be read by a person**):
- vi: "Tín chỉ đạt trong học kỳ, chỉ tính học phần thuộc chương trình đào tạo."
- en: "Credits passed this term that count toward your curriculum."

## 5. Tests

Must change: `src/backend/test/audit.e2e-spec.ts`, "summarises each term, with the APCS caps": 2024-1 `passedCredits` 19 becomes 16. Other terms stay 14, 8, 12, 0.

Unchanged under both readings (all matched, no course sat again after a pass): `audit.spec.ts` lines 50, 262, 270, 424, 435; `AuditView.spec.ts:249` (fixture).

New, in `src/backend/src/rules/audit.spec.ts`, "passed credits of a term":
- an unmatched passed course adds 0;
- transcript 4, curriculum 3: adds 3;
- exempt and `pass` count; Thể dục counts (open point 2);
- (A) tự chọn above its minimum: same figure with and without the overflow target;
- improvement passed, and failed, in a later term: pins the chosen reading;
- for the three transcripts of "gives the groups… at the end of each term": with (i), terms add to `credits.accumulated`; with (ii), they do when no course is sat again after a pass. Coverage stays above 80 %.

## 6. Docs

- ADR 0013: an amendment row (29 November 2026, #240 R3): what a term's `passedCredits` counts and the reading chosen.
- GLOSSARY, ADR 0014, `class-model.md` and `docs/test/test-cases-b1.md`: no affected line.
- #240: tick R3 with the PR link.

## 7. Open points for a person

1. **Reading (i) or (ii).** (i): terms add up to the total, but a term can show 0 for a passed improvement or a negative number after a failed one. (ii): always the term's own passed curriculum courses, never negative, but terms can add to more than the total. **Changes least: (ii).**
2. **`accumulated` or `towardTotal`.** `accumulated` includes Thể dục and GDQP (outside the 163). Group tallies skip them (`coverage.ts:47`), so "credits counted toward a group" literally means `towardTotal`. **Changes least: `accumulated`** (the decision's word).
3. **Does the note ask for a cap?** Credits above a group's minimum with no overflow target still count in `accumulated` today. If the note means they should not, that changes `accumulated`, the total and graduation: a separate decision. **Changes least: no cap.**

## 8. Size and risk

Files: `rules/audit.ts`, `rules/audit.spec.ts`, `audit/audit.dto.ts`, `openapi.json`, `test/audit.e2e-spec.ts`, `audit/messages.ts`, `AuditView.vue`, ADR 0013. About 80 lines. Risk: low. No rule reads this column. If wrong, a term shows a number that matches neither the transcript nor the total.
