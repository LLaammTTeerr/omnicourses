# ADR 0022: Registration rules and graduation options as curriculum data

- Status: accepted for the data (PR 1 of #449); the engine checks follow in PRs 2–4 of #449
- Date: 2026-12-08
- Deciders: Dũng (owner of #449), from the SWE Bot's implementation description on [#449](https://github.com/LLaammTTeerr/omnicourses/issues/449#issuecomment-7504940083)
- Rules decided by: Thắng, 8 December 2026 ([#449](https://github.com/LLaammTTeerr/omnicourses/issues/449)), the explicit answer AGENTS.md hard rule 1 asks for
- Reviewers: Thắng (rules and sources), Triết (rule engine), Hoà (wording, F6 screen)

## Context

Thắng answered three APCS rules on 8 December 2026 (#449, the issue body and his answers to the implementation description's questions), for APCS 2024 and 2025:

1. **Graduation option.** The graduation knowledge (10 credits) is the thesis **CS468**, or the capstone **CS469 + CS470** (5 + 5). CS469 earns no credit without CS470 (rule (ii) of the curriculum note is in force). A student may take both; the extra credits count toward the totals.
2. **Earliest term**, in the cohort's calendar ("term X of year Y", not the student's own count of terms):
   - the internship **CS404**, an elective, no earlier than year 3 term 3;
   - the thesis **CS468** or capstone 1 **CS469**: registered during year 4 term 1 (October), and in a plan the course sits in its first work term, so no earlier than **year 4 term 2**; capstone 2 **CS470** follows CS469, its recorded prerequisite.
   - A placement before the earliest term is an **error**: the school's procedure does not recognise such a registration, and the student registers again.
3. **Accumulated credits at registration.** From term 1 of 2026–2027, a student registers the graduation project with at least **140** accumulated credits (APCS; **110** for CLC), not counting national defence and security education, physical education, and courses that do not count toward accumulated credits. Thắng's later answers on #449 ([correction to question 7](https://github.com/LLaammTTeerr/omnicourses/issues/449#issuecomment-7505465591), [questions 4–6](https://github.com/LLaammTTeerr/omnicourses/issues/449#issuecomment-7505624343)): for APCS the excluded courses are exactly **BAA00021**, **BAA00022** (physical education) and **BAA00030** (national defence education), the political theory courses not among them; only **finished** courses count, not courses in progress; and the same 140 applies to registering **CS470**. Not known yet: whether passed courses outside the curriculum count (Thắng: probably not, not yet confirmed as the decision), and what applied before term 1 of 2026–2027.

He added that the graduation project has two registration rounds a year, and the student picks one.

Before this ADR, the schema could hold none of it. The seed files print the options (`options` on the group "Kiến thức tốt nghiệp"), but `seed-curricula.ts` did not store them, and the engine read the group as "at least 10 credits" ([ADR 0013](0013-rule-engine-and-degree-audit.md), "Graduation alternatives"). Nothing recorded an earliest term, a credit minimum or the internship course, so the F6 planner could place CS468 in year 1 ([ADR 0006](0006-plan-generator.md), note of 7 December 2026, "Known limits").

## Sources

- **Thắng's answers**, 8 December 2026, written up on [#449](https://github.com/LLaammTTeerr/omnicourses/issues/449) (body and comments, including [his answers to the twelve questions](https://github.com/LLaammTTeerr/omnicourses/issues/449#issuecomment-7505309637)). He also cited the school's procedure for registering a graduation project (`7824_SV-CTDA_QT.DangKyThucHienDeTai-2025-1.pdf`, in his Discord thread) and the [registration notice for cohort 2022](https://www.ctda.hcmus.edu.vn/vi/2025/10/thong-bao-dang-ky-hoc-phan-khoa-luan-thuc-tap-va-thuc-tap-du-an-tot-nghiep-khoa-2022/).
- **The curriculum's term plan**: `CTDT_APCS_2025.pdf` ("Chương trình đào tạo", APCS 2025), attached by Thắng in his Discord thread; the source of the year and term numbers.
- **The CTDA notice of 19 November 2026**, "Thông báo điều kiện đăng ký thực hiện đề tài tốt nghiệp (Khóa luận tốt nghiệp, Thực tập tốt nghiệp, Thực tập dự án tốt nghiệp) từ HK1/2627", Khoa Công nghệ thông tin, <https://www.ctda.hcmus.edu.vn/vi/2026/11/thong-bao-v-v-dieu-kien-dang-ky-thuc-hien-de-tai-tot-nghiep-khoa-luan-tot-nghiep-thuc-tap-tot-nghiep-thuc-tap-du-an-tot-nghiep-tu-hk1-2627/>: the 140 (APCS) and 110 (CLC) minimums and the exclusions. It does not say at which moment the credits are counted.
- **The CTDA timeline for 2026–2027**, "CTĐA - Các mốc thời gian khóa luận tốt nghiệp, thực tập tốt nghiệp và thực tập dự án tốt nghiệp, đợt 2 khóa 2022 & đợt 1 khóa 2023" (`CTDA_Cac-moc-thoi-gian-KLTN--TTTN--TTDATN-2026-2027-1.pdf`, one page), published on <https://www.ctda.hcmus.edu.vn/vi/2026/06/ctda-cac-moc-thoi-gian-kltn-ttdatn-tttn-nam-hoc-2026-2027/> and attached to #449. For round 1 of cohort 2023 (its year 4): registering the graduation course 14–18/10/2026, the work 01/2027–07/2027, the defence 19–31/07/2027. For round 2 of cohort 2022: registering 01–05/07/2026, the work 09/2026–03/2027, the defence 08–20/03/2027.
- **The CTDA briefing slides** "Hướng dẫn hoàn thành khối kiến thức tốt nghiệp" (2024, `CTDA_SINH-HOAT-CHUNG-VV-HOAN-THANH-KHOI-KIEN-THUC-TOT-NGHIEP.pdf`, 18 slides), from the [registration notice for cohort 2022](https://www.ctda.hcmus.edu.vn/vi/2025/10/thong-bao-dang-ky-hoc-phan-khoa-luan-thuc-tap-va-thuc-tap-du-an-tot-nghiep-khoa-2022/) and attached to #449. Slide 4: an APCS student picks one of CS469 + CS470, or CS468. Slides 5 and 6 ("Kế hoạch tổ chức", "Quy trình thực hiện"): two rounds a year, starting in September and in May, with the work lasting six months. The slides give the defence as August and April; the 2026–2027 timeline above gives July and March, and it is the one to read for dates.

## Decisions

| Decision | Alternatives rejected | Evidence |
| --- | --- | --- |
| **The rules are curriculum data in two tables, read into `CurriculumRules`, and checked by pure engine functions.** No row means no rule. | Constants in the engine keyed by program and course code (`EARLIEST_TERMS = { CS404: … }`, `{ APCS: 140, CLC: 110 }`), as `credit-caps.ts` keys caps by training type | The caps come from the regulation and hold for every program of a training type. These facts come from one curriculum's term plan and from a notice per program and school year. As code they would put course codes and program names into the engine, need a deploy per notice, stay out of F12's reach, and put "from 2026–2027" into code as a date. As rows they follow [ADR 0005](0005-curriculum-cohort-and-course-catalog.md) and [ADR 0011](0011-curriculum-administration.md). |
| **`requirement_group_option_courses (requirement_group_id, option_number, course_code)`**: one row per course of one option of a group. The key to `requirement_group_courses (requirement_group_id, course_code)` means an option names only a course its group links. A group with no rows has no options and behaves as before. | Two requirement groups, one per option | The engine has no "either group" rule, so coverage would report the option not taken as an unmet group. |
| **`course_registration_rules (curriculum_id, course_code)`**: the earliest year of study and term, a minimum of accumulated credits with the term it applies from, and `is_internship`. CHECKs keep each pair or triple all set or all null, the term numbers in 1–3, the year of study ≥ 1, the minimum > 0, the start year in 2000–2100; a partial unique index allows one internship per curriculum. | A column on `requirement_group_courses`; a separate table per rule | The rules belong to a course of a curriculum, not to one group link (a course can sit in two groups). One table keeps the three facts of a course together, and most courses have no row. |
| **The earliest term is a year of study and a term number**, which the engine will turn into a calendar term from the cohort year. | A running term number (term 9, term 10); a stored calendar term per cohort | Thắng: "term X of year Y" of the cohort's calendar, not a running number. One row then serves every student of the cohort. The mapping "year Y of cohort C is the academic year C + Y − 1" is his belief, not yet checked: PR 3 checks it against the curriculum file's own table before relying on it. |
| **The earliest term of the thesis and capstone 1 is the first work term, year 4 term 2,** not the registration term. CS470's row carries only the 140, with no earliest term. | Year 4 term 1, the registration term; an earliest term for CS470 too | Thắng: the student registers in October, and the course counts in year 4 term 2. A plan places a course in the term it counts in. CS470 already waits for CS469 through the recorded prerequisite, and no answer gives it a term of its own. He did answer that the 140 applies to registering CS470. |
| **"From term 1 of 2026–2027" is data on the row** (`credits_min_from_year`, `credits_min_from_term_number`). | A date in the engine | The engine has no clock. A registration before that term is outside the rule. |
| **The engine models no registration round.** It checks only what holds in both rounds: the earliest registration term and the 140 credits at registration. The round dates go into `academic_calendar` ([ADR 0017](0017-academic-calendar.md)) as admin-entered events, which no rule reads. | A `graduationRound` goal field with per-round registration and work terms | Round 2 registers later than round 1, so both bounds hold either way. Modelling rounds needs a form field, a reading of months as terms, and work that runs past year 4. |
| **APCS only.** The seed stores the options of the two APCS groups "Kiến thức tốt nghiệp" (`options_are_rules` on the seed group) and the rule rows of APCS 2024 and 2025. CLC's printed options are not stored, and CLC's 110 credits is recorded here, not seeded. | Store every printed `options` | CLC's options use `at_least` and mean something else (ADR 0013), and Thắng scoped #449 to APCS: the other CLC rules are probably different. |
| **Seed-only for now; F12 counts the new rows.** Deleting a catalog course counts them (`registration-rule rows name it`, `group-option rows name it`); unlinking a course an option names is refused (`an option of the group names …`); the last link of a course with registration rules is refused (`registration rules of … are recorded`). | Edit routes now | Routes that edit the two tables are a follow-up, as offering terms were. Until then, the refusals keep F12 from leaving a rule that names a course the curriculum lost. |
| **Shared curriculum data, no `user_id`.** | — | The tables hold no data about a student, so account export and deletion ([ADR 0004](0004-account-export-and-deletion.md)) do not apply. |

### The seeded rows (APCS 2024 and 2025)

| Course | Earliest | Accumulated credits | Internship |
| --- | --- | --- | --- |
| CS404 | year 3 term 3 | — | yes |
| CS468 | year 4 term 2 | 140, from 2026–2027 term 1 | — |
| CS469 | year 4 term 2 | 140, from 2026–2027 term 1 | — |
| CS470 | — | 140, from 2026–2027 term 1 | — |

Options of "Kiến thức tốt nghiệp": 1 = CS468; 2 = CS469 + CS470.

The 140 is stored as the CTDA notice states it, and **no engine code reads it** until the open questions of rule 3 are answered (#449, PR 4).

## Note of 8 December 2026: how the engine applies the graduation options (PR 2 of #449)

Thắng's answers to the review of #451 ([#449](https://github.com/LLaammTTeerr/omnicourses/issues/449#issuecomment-7506407516)), from the academic office's announcement to APCS students: the grade of the capstone is compiled and recorded after CS470 ends, a student who registers only one of the two courses gets no result recognised, and CS469 counts toward no total and no average until CS470 is passed.

| Decision | Alternatives rejected | Evidence |
| --- | --- | --- |
| **A group with options is met when one option is fully passed** (and its credit minimum is reached). Each course of an option is **earned** (every course of an option holding it is passed), **pending** (every course of such an option is passed or in progress) or **withheld** (anything else). Only an earned course counts toward `passedCredits`, `accumulated`, `towardTotal` and the averages. A pending course counts as in progress (`inProgressCredits`, `inProgressTowardTotal`): CS469 passed while CS470 runs is progress toward the option, not earned credit. A withheld course counts nowhere. | CS469 counted while CS470 is in progress (the first version of #451); CS469's grade kept in the averages | Thắng's answers above. A failed course keeps its grade in `average` as any failed course does; only a passed course's grade waits for its option. |
| **When both options are passed, all their credits count.** | Counting one option only | Thắng, 8 December 2026 (#449). |
| **The term summaries of an audit read the options from that audit's own records.** Once CS470 is passed, CS469's grade and credits are in CS469's own term: its `average`, `accumulatedAverage`, `passedCredits` and the cumulative figures from that term on. Before CS470 is passed (in progress, failed or not taken), and in an audit as of a term before it passed (UC-03 A2), CS469 is in no term. | Leaving CS469 out of every term and counting it only in the cumulative figures from the term CS470 passes (the first version of #451) | Thắng, 8 December 2026 (#449): once CS470 is passed, CS469's grade and credits belong in CS469's own term. The term averages then add up to the overall average. |
| **The planner treats an option as one candidate**, all its remaining courses together, judged by the engine's projected audit, and never holds a slot for a group with options. It completes a started option first. | Judging course by course | CS469 alone earns nothing, so no single capstone course would ever lower the gap, and a goal that avoids the thesis would get the thesis anyway. A slot can never complete an option. |

## Consequences

- PR 1 of #449 adds the data and changes no behaviour: the engine reads the options and rules into `CurriculumRules`, and nothing checks them yet.
- PR 2 makes a group with options met when an option is fully passed, gives no credit to a started option that is not complete (CS469 without CS470), and has the planner complete a started capstone with CS470. PR 3 adds the earliest-term check (`before_earliest_term`, an error). PR 4 (the 140 credits at registration) waits for the open questions of rule 3. PR 5 places CS404 in the goal's internship term.
- The deploy runs the migration, then the insert-only seed, so an existing database gets the rows on its next deploy with no backfill.
- Open (#449): whether passed courses outside the curriculum count toward the 140, what applied before 2026–2027 (early registration exists), and a check of the year-of-study mapping against the curriculum file.
