# ADR 0009: Term encoding

- Status: accepted (2026-11-27, Lâm)
- Amended by: [ADR 0012](0012-credit-caps-by-training-type.md); 10 December 2026, dated term starts (#426); 26 December 2026, start of the academic year (#596)
- Date: 2026-10-29
- Deciders: Lâm
- Reviewer: Hoà (plans), Triết (offering terms, #23), Dũng (advisor)

## Context

The transcript (ADR 0007), plans, offering terms (#23) and the planner (ADR 0006) all name terms, and the degree audit and the planner compare them across modules. GLOSSARY: a term is "a main term or a summer term", and Vision §4 (Assumptions) sets different credit caps for each (14–25 and 12; amended below), so the kind of term must be readable from the value. ADR 0007 first decided the encoding inside the transcript; it moves here so every module finds it.

**Amended 9 November 2026 ([ADR 0012](0012-credit-caps-by-training-type.md)).** The caps cited above were wrong for most programs. The training regulation, QĐ 1175/QĐ-KHTN Điều 6.4 and 7.2, gives Tiên tiến, Liên kết and Chất lượng cao programs, APCS among them, three main terms a year and 10–22 credits in every term. Only đại trà programs have two main terms (14–25 credits) and an optional summer term (at most 12). The kind of term is still readable, but from the program's training type together with the value, not from the value alone.

## Decisions

| Decision | Alternatives rejected | Evidence |
| --- | --- | --- |
| **A term is two numbers, `year` and `number`, in every module.** `year` is the first calendar year of the academic year (2026 = 2026–2027). ~~`number` is 1 or 2 for main terms and 3 for summer.~~ *Amended 9 November 2026:* `number` is 1, 2 or 3 in the order of the academic year. 3 is a summer term in a đại trà program and a third main term in a Tiên tiến, Liên kết or Chất lượng cao program (ADR 0012). | A string such as `"2026-1"`; a term index counted from the cohort's start; start and end dates | Two small integers sort correctly, as `(year, number)`, and can't be mistyped. A cohort-relative index breaks when a student changes cohort. Dates differ by year and say nothing about the kind of term. |
| **In SQL: `term_year smallint` and `term_number smallint CHECK (term_number IN (1, 2, 3))`. In JSON: `{ "year": 2026, "number": 1 }`.** In TypeScript, the `Term` interface in `terms/term.ts`, and `TermDto` in `terms/term.dto.ts` for validating a term in a request body; neither belongs to one feature module. | One packed column (`20261`) | Two columns keep each part queryable and checkable. `transcript_rows` uses them, with `term_year BETWEEN 2000 AND 2100` as an input bound. |

## Consequences

- Plans (Hoà), offering terms (#23) and the planner (ADR 0006) adopt this encoding, or change this ADR before they ship.
- Open: confirm on a real portal transcript, read locally, that the portal numbers the third term of the year 3: the summer term of a đại trà program, and the third main term of a Tiên tiến program such as APCS (amended 9 November 2026). *Since 15 and 27 November 2026 F2 reads no file and parses pasted portal grades tables into `(year, number)` with `number` 1–3 ([ADR 0007, amendments of 15 and 27 November 2026](0007-transcript.md#amendment-27-november-2026-deterministic-paste-parser-and-pre-save-diff)).*
- 2026-11-26: The screens find the current term from the date in Vietnam, not in the browser's time zone. Vietnam is UTC+7 all year, with no daylight saving time. The months that start each term are in the architecture document, section 6 (Term encoding); the screens copy that calendar only to offer the terms the API accepts. *Since 10 December 2026 the starts are dated (amendment below).*

## Amendment 10 December 2026: the current term from dated term starts (#426)

The current term no longer comes from fixed months (term 1 from September, term 2 from January, term 3 from June). Those months were an assumption from the UI prototype. In May they took the finished term 2 as the current term, because term 3 starts in May (#426).

| Decision | Alternatives rejected | Evidence |
| --- | --- | --- |
| **A term is current from its teaching week 1 until the next term's week 1.** The exam weeks and the break after a term still belong to that term. | Switch on the day registration opens; switch when the previous term's exams end | Thắng (advisor), 9 December 2026, #426: "A term becomes the current term at its teaching week 1." |
| **The week-1 Mondays are dated data, `DATED_TERM_STARTS` in `src/backend/src/terms/term.ts`, per academic year:** 2024–2025: 30/09/2024, 06/01/2025, 12/05/2025; 2025–2026: 06/10/2025, 12/01/2026, 18/05/2026; 2026–2027: 28/09/2026, 04/01/2027, 10/05/2027. | A month for each term (no month boundary fits May: term 3 starts on the 10th–18th); reading the `academic_calendar` table | The CTDA academic-year plans ("KẾ HOẠCH NĂM HỌC"), read on #426: [2024–2025](https://www.ctda.hcmus.edu.vn/vi/2024/08/ctda-ke-hoach-nam-hoc-2024-2025/), [2025–2026](https://www.ctda.hcmus.edu.vn/vi/2025/08/ctda-ke-hoach-nam-hoc-2025-2026/), [2026–2027, provisional](https://www.ctda.hcmus.edu.vn/vi/2026/07/ctda-ke-hoach-nam-hoc-2026-2027-du-kien/). Thắng: there is no final 2026–2027 plan, and he expects only the break for the national exam to change. [ADR 0017](0017-academic-calendar.md) keeps rules off `academic_calendar`. |
| **A year without a calendar is estimated:** each term starts on the same day and month as in the latest earlier academic year that has one, moved to the nearest Monday, because every plan starts a term on a Monday. A year before every calendar is estimated from the first one. So 2027–2028 starts on 27/09/2027, 03/01/2028 and 08/05/2028 until its plan is entered. | The old months; the earliest or latest date seen for each term; a weekday rule (the starts are the last Monday of September or the first of October, the first or second Monday of January, the second or third Monday of May, so no one rule fits); the Monday of the date's week, which moves a Sunday back six days (2031–2032's term 2 would start on 29/12/2031) | Across the three dated years each start moves by at most 8 days, against two to three weeks for the old June boundary in May. The nearest Monday moves an estimate by at most three days. |
| **The estimate is never used unnoticed.** A unit test on the real clock (`term.spec.ts`) fails 30 days before the estimated week 1 of an academic year that has no dated row (for 2027–2028: from 28/08/2027), naming the files to change. **Thắng adds the row** (both copies) as soon as the school posts the CTDA plan, a provisional plan included, and corrects it if the final plan moves a date. The school posted the 2024–2025 and 2025–2026 plans in August and the provisional 2026–2027 plan in July, so the row is usually in before the test fails. If no plan is posted by then, the row is entered from the dates the school has announced, cited here. | A warning logged when the estimate is used: it would fire only once the wrong dates are already live. A lead of 60 days before 1 September: from early July CI would be red on every pull request for weeks before the plan is usually posted | SWE Bot reviews of #484, 10 December 2026. Owner: Dũng, 10 December 2026, naming Thắng, who supplied the 2024–2027 plans. |
| **One calendar for every program.** The plans are the Chương trình đề án calendar, which covers APCS (Tiên tiến) and the CLC programs (Chất lượng cao): `TERM_CALENDAR_TRAINING_TYPES`. Every program the app holds is one of these, and a seed test fails on a program of another training type. | Key the calendar by training type now | The standard (đại trà) program has a summer term on its own schedule (Thắng, 7 and 9 December 2026), and no dated source for it has been read. A program of that type needs its own calendar and an amendment here before it is seeded. A program administrator can still create a `standard`, `joint` or untyped program through `POST /api/admin/programs` ([ADR 0011](0011-curriculum-administration.md)); it gets this calendar too, as it did with the old months. Whether `joint` (Liên kết) programs follow the CTDA calendar is not yet answered. |
| ~~**The academic year still starts on 1 September**~~ *(replaced on 26 December 2026, amendment below)* for the calendar page and the transcript's blank row (`academicYearOf` in `src/frontend/src/terms.ts`). | Start the academic year on term 1's week 1 | The academic year names the year (2026 = 2026–2027). Moving it with term 1 would show the old year for most of September on the calendar page. |

- The screens keep a copy of the dated starts (`src/frontend/src/terms.ts`). `terms.spec.ts` checks that the copy equals the server's, and that both find the same current term on every day from September 2023 to September 2028.
- A new academic year's plan is added by Thắng as one row of `DATED_TERM_STARTS` in both files, citing the plan here.
- The planner and the shared plan label each term row with its week-1 Monday (`weekOneOf`): "Tuần 1: 18/05/2026", with "khoảng" / "about" when the date is an estimate. They no longer print fixed month ranges, which put term 3 in June to August (staging pass of 10 December 2026).

## Amendment 26 December 2026: the academic year starts with term 1 (#596)

| Decision | Alternatives rejected | Evidence |
| --- | --- | --- |
| **The academic year starts on the first day of term 1.** `academicYearOf(day)` is the year of `currentTerm(day)`, so the two always agree. | Keep 1 September: for 27 to 35 days a year the two functions named different years | Thắng, 26 December 2026, on Discord, quoted on [#596](https://github.com/LLaammTTeerr/omnicourses/issues/596). |
| **A month belongs to the academic year of its last day** (`academicYearOfMonth`), in the label and in the month list of the calendar page. | The first day of the month: term 1 of 2025–2026 starts on 6 October 2025, so all of October would fall in 2024–2025 | `dates.spec.ts` checks that every month from 2023 to 2028 is listed once. |
