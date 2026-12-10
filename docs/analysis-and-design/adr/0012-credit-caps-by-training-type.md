# ADR 0012: Credit caps by training type

- Status: accepted
- Amends: [ADR 0009](0009-term-encoding.md)
- Date: 2026-11-09
- Deciders: Lâm (Project Lead), through his delegate, 9 Nov 2026
- Reviewers: Triết (rule engine), Hoà (plans, screens), Dũng (advisor)

## Context

Vision §4 (Assumptions) took the credit caps to be 14–25 credits in a main term and 12 in summer, for every program. AGENTS.md hard rule 1, ADR 0009 and the B1 test cases repeated it, and the B1 test cases called the UI prototypes' 10–22 a bug. The regulation says otherwise. The HCMUS training regulation, Quy chế đào tạo trình độ đại học, issued with QĐ 1175/QĐ-KHTN of 24 September 2021 ([PDF](https://www.ctda.hcmus.edu.vn/wp-content/uploads/2023/03/Quy-che-dao-tao-2021.pdf)), sets the academic year and the caps by **training type**:

- **Điều 6.4.a, đại trà programs:** two main terms a year, each with 15 weeks of teaching. The school may add a summer term of at least 5 weeks for retaking, improving or getting ahead.
- **Điều 6.4.b, Tiên tiến, Liên kết and Chất lượng cao programs:** three main terms a year, with at least 30 weeks of classes in total. It names no summer term.
- **Điều 7.2.a, minimum per term:** 10 credits for Tiên tiến, Liên kết and Chất lượng cao; 14 for đại trà, not counting Giáo dục quốc phòng, Giáo dục thể chất or general foreign language.
- **Điều 7.2.b, maximum:** 22 credits per main term for Tiên tiến, Liên kết and Chất lượng cao; 25 per main term for đại trà; 12 in a summer term. In special cases a student may go above the maximum or below the minimum with a petition that the faculty supports and the Rector approves.
- **Điều 7.2.c:** a student in two programs at once may take at most 37 credits per main term and 15 per summer term.
- **Điều 7.1.b:** a term's load counts new courses, retaken courses and courses taken again to improve a grade. Exempt courses are not in the list, so they are not counted (decision R2, 29 November 2026, issues #240 and #309). A course is left out of a term's load only when every row of it in that term is exempt, the audit and the planner leave out the same courses, and the order of the rows no longer decides whether a course counts; the credits counted for a course can still differ between the two screens, and between two rows of it with different credits (answer R2.4, 30 November 2026, issues #240 and #309).

APCS is the Advanced Program (Chương trình Tiên tiến), and the seeded CLC 2025 programs are Chất lượng cao. The seeded APCS 2024 and 2025 teaching plans (`src/backend/src/curriculum/seeds/apcs-202{4,5}.teaching-plan.ts`) place courses in 12 terms over 4 years: three a year, as Điều 6.4.b says.

## Decisions

| Decision | Alternatives rejected | Evidence |
| --- | --- | --- |
| **The credit caps depend on the program's training type.** Tiên tiến, Liên kết and Chất lượng cao: 10–22 credits in every term. Đại trà: 14–25 in a main term and at most 12 in a summer term, with no minimum in summer. | One pair of caps for every program (14–25 and 12, Vision §4); caps typed per curriculum by hand | Điều 7.2.a–b. One pair is wrong for APCS and CLC, which are the programs OmniCourse supports first. The caps follow the training type in the regulation, so storing the type once per program is enough; typing caps per curriculum repeats the regulation and lets it drift. No đại trà minimum in summer is a reading: Điều 7.2.a sets the minimum per term, but a 14-credit minimum cannot hold with a 12-credit summer maximum. |
| **For Tiên tiến, Liên kết and Chất lượng cao, term number 3 is a third main term, not a summer term.** ADR 0009's encoding (`year`, `number` 1–3) stays. The kind of term is read from the program's training type together with `number`: number 3 is a summer term only in a đại trà program. | A fourth number for the summer term; a separate term-kind column on every term | Điều 6.4. The encoding already fits both calendars: each has at most three terms a year. A stored kind would duplicate what the training type already says and could contradict it. |
| **A load outside the caps is a violation the rule engine reports. It does not block saving a plan.** The violation cites Điều 7.2 and says that a petition approved by the faculty and the Rector allows it. | Refusing to save the plan; silently clamping the load | Điều 7.2.b allows going beyond either cap by petition, so a plan outside them can be legitimate. Reporting it keeps the rule visible (AGENTS.md hard rule 1) without forbidding what the regulation allows. |
| **Credits per term in onboarding is the student's preferred load, not a cap.** It stays a whole number of 1 or more with no cap by training type; the only upper bound is what the integer column stores, 2,147,483,647, and the API rejects anything above it as too large to store (B1 test cases §6 item 2). The rule engine checks the caps when it builds or validates a plan. | Bounding the onboarding field by the caps | A preference outside the caps is still useful input to the planner, and the engine reports the violation where the plan is shown. The field would otherwise need the training type before the student has picked a program. |
| **A student follows one program.** The two-program caps (37 per main term, 15 per summer term) are out of scope. | Modelling a second program per student | OmniCourse models one program and one curriculum per student (UC-01, ADR 0005). |

## Consequences

- Hard rule 1 in AGENTS.md, ADR 0009, GLOSSARY.md and the B1 test cases now state the caps per training type.
- The `programs` table has no training-type column yet (migration `1792912952302`). The rule engine's PR adds one, with APCS as Tiên tiến and the CLC programs as Chất lượng cao, and later đại trà programs when their data is entered (F12).
- The đại trà minimum leaves out Giáo dục quốc phòng, Giáo dục thể chất and general foreign language, so the engine needs to know which courses those are before it checks a đại trà minimum.
- `terms/term.ts`, `terms/term.dto.ts` and `openapi.json` still describe number 3 as the summer term. They change with the rule engine, not in this documentation change.
- Vision §4 and the PA1 Project Plan, under `report/`, keep the old caps: they are submitted assignments. This ADR supersedes that assumption.

## Note of 9 December 2026: the term minimum of letter 1856/KHTN-ĐT (#474)

Letter 1856/KHTN-ĐT of 4 December 2026 applies regulation QĐ 3087/QĐ-KHTN Điều 7.6.a to cohorts 2025 and earlier: the minimum per main term is 9 for Tiên tiến and 8 for Việt-Pháp, Chất lượng cao and TCTA; the maximum stays 22 ([#470](https://github.com/LLaammTTeerr/omnicourses/issues/470), row 3). Thắng, 9 December 2026: it applies from term 1 of 2026–2027 ([answer 1](https://github.com/LLaammTTeerr/omnicourses/issues/470#issuecomment-7554746041)).

| Decision | Alternatives rejected | Evidence |
| --- | --- | --- |
| **From term 1 of 2026–2027, a cohort of 2025 or earlier has a minimum of 9 for `advanced` and 8 for `high_quality`.** A term before it keeps 10. The maximum, `joint`, `standard` and cohorts after 2025 do not change. | 9 or 8 for every past term too; the same minimum for both training types | The letter, row 3; Thắng's answer 1. Whether Liên kết counts with Việt-Pháp, the đại trà figures and cohort 2026 are open on #470 and #427, so the engine does not decide them (AGENTS.md hard rule 1). |
| **A minimum lowered by the letter cites `CV 1856/KHTN-ĐT, QĐ 3087/QĐ-KHTN Điều 7.6.a`**, in a plan issue and in the generator's `credits_per_term_below_minimum`. The maximum and the minimum of 10 still cite Điều 7.2. | Changing the one `REGULATION` constant | Every other engine rule still comes from QĐ 1175; one more entry in `CITATIONS` is the smallest change that cites the rule's own source. |
| **The caps are read from the cohort and the term**, not from the training type alone (`creditCaps(scope, term)`, `checkTermLoad(scope, term, …)`). | A second table keyed by date | The scope is the curriculum's own training type and cohort, which every caller already holds. |
| **A load whose credits are partly unknown (`load_not_checked`) cites each open cap's own source**: the letter for a minimum it lowers, Điều 7.2 for the maximum, joined by "; " when both are open. | Citing Điều 7.2 for both | Review of #477: the minimum not checked is the letter's. |

Not modelled:

- **The exception in QĐ 3087 Điều 7.6.a for the final term and for year 5 of study**, which the SWE Bot named in its review of #477. QĐ 3087 itself is not in the repository, and no person has given the exception's terms, so the engine applies the letter's minimum to every main term in scope (AGENTS.md hard rule 1). A student in such a term may see a `load_below_minimum` the regulation would not raise.
- **The advisor (F8).** Its corpus holds QĐ 1175 and the student handbook only, so a general question about the minimum is answered from Điều 7.2.a (10), and the advisor's evaluation cases that quote it (`rt77-round2-cases.ts` f07, `rt77-cases.ts` L-19) check that the explanation guard lets through a claim faithful to that clause. They change when letter 1856 enters the corpus, which waits until after B3 (#470, section 5). A question about the student's own record is answered from the engine, which already applies 9 and 8.

## Note of 10 December 2026: a load below the minimum is a warning that written approval is needed (#496)

Thắng (advisor) answered the two questions left open in the review of #477, on Discord, 10 December 2026 11:12 ICT ([#496](https://github.com/LLaammTTeerr/omnicourses/issues/496)):

1. The final-term exception to the minimum, for cohorts 2025 and earlier: "Yes, since it now approves to all programs and it does not say on the 2025 instruction guidelines."
2. The petition note on the below-minimum message: "Below minimum REQUIRES written approval from the school, due to the fact that they might either have 1 classes left in their curriculum or no classes at all. So the note should WARN, not NOTE."

| Decision | Alternatives rejected | Evidence |
| --- | --- | --- |
| **A term below the minimum stays a `below_minimum` violation and a `load_below_minimum` flag in every main term in scope, the final term included.** Its sentence is a warning that registering below the minimum needs written approval from the school, through the petition of Điều 7.2.b: in the engine (`BELOW_MINIMUM_WARNING`, the audit's `petition` and the plan issue's message), the planner (vi, en) and the advisor's Vietnamese fact. The flag keeps its warning tone. | Exempting the final term from the check; keeping "Allowed by a petition…" | Answer 2: the load is not passed silently, and the note warns. Answer 1 extends the exception to cohorts 2025 and earlier, but no person has defined "final term" (the SWE Bot's reading, 10 December 2026, to be confirmed by Thắng on the PR), so the engine raises the warning there too rather than invent a definition (AGENTS.md hard rule 1). |
| **A load above the maximum keeps "Allowed by a petition…".** | The same warning for both caps | Thắng's answers are about the minimum only. |

Thắng confirmed this reading on 10 December 2026 (Discord, recorded on [#503](https://github.com/LLaammTTeerr/omnicourses/pull/503)): to "a term below the minimum is never passed silently, the final term included; the student sees a warning that written approval is needed", he answered "Yes." The audit screen words the route of each cap rule itself since #512 (`capRoutes`), so it carries the same warning in Vietnamese and English, and a spec ties its English sentence to the engine's.

## Note of 10 December 2026: courses in progress count in the current term's load (#509)

The end-to-end APCS 2026 pass on staging showed a current term whose row held three courses (11 credits: two in progress, one planned) while the plan check counted only the planned one and flagged 4 credits below the minimum. Coverage already counted the courses in progress. Thắng (academic questions) answered on Discord, 10 December 2026, to "do courses in progress count toward a term's minimum and maximum credits?": **"Count them."** (recorded on [#509](https://github.com/LLaammTTeerr/omnicourses/issues/509)).

| Decision | Alternatives rejected | Evidence |
| --- | --- | --- |
| **The plan check adds the transcript's courses in progress in the current term to that term's load, for the minimum and the maximum**, with the transcript's credits, as the audit counts the same term. A course in progress that the plan also places in the current term counts once. | Leaving them out (the row and the check disagreed); counting the curriculum's credits instead of the transcript's (the audit would give another number) | Thắng's answer; `plan-issues.spec.ts`: an empty current term gets the audit's load for that term. |
| **Only the current term.** A course the transcript still shows in progress in an earlier term stays out of every plan row; the plan generator already reports it as `in_progress_in_earlier_term`. | Counting it in its recorded term | The answer is about the current term; the planner shows courses in progress only in its row. |
