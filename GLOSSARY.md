# OmniCourse

Academic planning for HCMUS undergraduates on the credit system, APCS first: what a student has met, what remains, and a valid plan of courses through to graduation.

## Language

### Curriculum

**Faculty**:
The HCMUS unit that owns one or more programs.
_Avoid_: department, school

**Program**:
An undergraduate degree, such as APCS, with its own curriculum per cohort.
_Avoid_: major, degree

**Training type**:
The kind of program the training regulation names: Tiên tiến (Advanced Program, such as APCS), Liên kết (joint program), Chất lượng cao (high-quality program) or đại trà (standard program). It sets a program's terms and its credit caps (QĐ 1175/QĐ-KHTN Điều 6.4 and 7.2).
_Avoid_: program type, hệ, hệ đào tạo

**Specialization**:
A path inside a program with its own requirement groups, chosen by the student.
_Avoid_: concentration, track, major

**Cohort**:
The students who entered a program in the same year; each cohort follows its own version of the curriculum.
_Avoid_: batch, intake, class, khóa

**Curriculum**:
The courses and requirement groups a cohort of a program must satisfy to graduate.
_Avoid_: syllabus, degree plan, program structure, CTĐT

**Course**:
A unit of study identified by a course code and worth a fixed number of credits.
_Avoid_: subject, class, module

**Course code**:
The identifier HCMUS gives a course, such as CSC10001; a transcript and a curriculum name the same course exactly when they give the same code. When a revised curriculum replaces a course with an equivalent one under a new code, that equivalence is a separate rule the rule engine applies in the degree audit; the code itself does not say it.
_Avoid_: course ID, subject code, mã học phần

**Credit**:
The unit of a course's weight under the national credit regulation (Thông tư 08/2021/TT-BGDĐT).
_Avoid_: unit, hour

**Requirement group**:
A named set of courses in a curriculum with a rule for how much of it counts toward graduation.
_Avoid_: category, block, knowledge block, khối kiến thức

**Combined minimum**:
A number of credits several requirement groups of a curriculum must reach together, such as APCS's 43 credits over Toán học (B) - Kiến thức tự chọn and Khoa học máy tính (C) - Kiến thức tự chọn ([ADR 0013](docs/analysis-and-design/adr/0013-rule-engine-and-degree-audit.md)).
_Avoid_: block, pool, khối kiến thức

**Overflow**:
Credits a student passes in a requirement group beyond its own minimum that the curriculum lets count toward another group, such as APCS's (A) tự chọn toward (C).
_Avoid_: excess transfer, spill-over, tín chỉ dư (in English text)

**Compulsory course**:
A course every student of the cohort must pass. The curriculum PDFs mark a compulsory course BB (bắt buộc) and an elective course TC (tự chọn) (added 2026-11-26).
_Avoid_: required course, mandatory course, core course

**Elective group**:
A requirement group the student fills by choosing among its courses up to a credit minimum.
_Avoid_: electives pool, optional courses

**Prerequisite**:
A course that must be passed before another course may be taken.
_Avoid_: requirement, dependency, pre-req

**Offering term**:
A kind of term in which a course is taught.
_Avoid_: availability, schedule

**Graduation option**:
One set of courses that completes the graduation knowledge group on its own; the student passes one option, and the credits of a second passed option still count. For APCS 2024 and 2025: CS468, or CS469 and CS470 together, CS469 earning no credit until CS470 is passed ([ADR 0022](docs/analysis-and-design/adr/0022-registration-rules-and-graduation-options.md)).
_Avoid_: thesis track, path, alternative

**Earliest term**:
The first term in which a course may be taken, stated relative to the cohort as a year of study and a term: year Y of cohort C is the academic year C + Y − 1. For APCS 2024 and 2025: CS404 year 3 term 3, CS468 and CS469 year 4 term 2 (ADR 0022).
_Avoid_: unlock term, minimum year

**Registration credit minimum**:
The credits a student must have finished, in courses that count toward the cohort total, by the term before registering a course. For APCS 2024 and 2025: 140 for CS468, CS469 and CS470, from term 1 of 2026–2027, so BAA00021, BAA00022 and BAA00030 do not count (ADR 0022).
_Avoid_: credit gate, credit threshold, accumulated credits (which counts every passed course)

**Internship course**:
The course a curriculum marks as its internship, at most one per curriculum: CS404 (*Thực tập thực tế*) for APCS 2024 and 2025. A planning goal's internship term places it (ADR 0022).
_Avoid_: work term, placement

**Regulation**:
An official HCMUS or national document that states academic rules, cited clause by clause.
_Avoid_: policy, rules, quy chế (in English text)

**Clause**:
The finest numbered unit of a regulation: a Điều, a khoản of it, or a điểm of that, cited by its label ("Điều 7, khoản 2, điểm b") and stored with its exact text (`src/backend/src/advisor/regulations/`).
_Avoid_: section, paragraph, rule

### Student record

**Transcript**:
A student's record of the courses they have taken, with credits, term and result (a grade, in progress, exempt, pass or fail) for each.
_Avoid_: grade report, results, bảng điểm

**Transcript import**:
Turning a pasted grades table, or rows the student types in, into transcript rows that the student reviews before they count. OmniCourse reads no file ([ADR 0007, amendment of 15 November 2026](docs/analysis-and-design/adr/0007-transcript.md#amendment-15-november-2026-paste-or-type-no-file)).
_Avoid_: OCR, scan, upload

**Graduation status**:
Which requirements of the curriculum a student has met and which remain.
_Avoid_: progress, eligibility

**Official attempt**:
The attempt of a course that counts: its last completed one, even when an earlier attempt scored higher (QĐ 1175/QĐ-KHTN Điều 14).
_Avoid_: best attempt, final grade

**Unmatched course**:
A transcript course that no requirement group of the student's curriculum lists; the degree audit counts it toward nothing.
_Avoid_: unknown course, extra course

**Degree audit**:
The computation of a student's graduation status from their transcript against their curriculum.
_Avoid_: audit check, graduation check, degree check

### Planning

**Term**:
An academic period in which courses are taken: a main term or a summer term. A Tiên tiến, Liên kết or Chất lượng cao program has three main terms a year; a đại trà program has two main terms and may add a summer term.
_Avoid_: semester, session, học kỳ

**Main term**:
A regular term of the academic year: one of three in a Tiên tiến, Liên kết or Chất lượng cao program, one of two in a đại trà program.
_Avoid_: regular semester, học kỳ chính (in English text)

**Summer term**:
A short optional term after the two main terms of a đại trà program, for retaking a course, improving a grade or getting ahead. Tiên tiến, Liên kết and Chất lượng cao programs have none: their third term is a main term.
_Avoid_: third term, học kỳ hè (in English text)

**Credit cap**:
The minimum and maximum credits a student may take in one term, set by the program's training type: 10–22 in every term for Tiên tiến, Liên kết and Chất lượng cao, with a minimum of 9 for Tiên tiến and 8 for Chất lượng cao for cohorts 2025 and earlier from term 1 of 2026–2027 (letter 1856/KHTN-ĐT, ADR 0012 note of 9 December 2026); 14–25 in a main term and at most 12 in a summer term for đại trà (QĐ 1175/QĐ-KHTN Điều 7.2). A student may go beyond either by a petition the faculty and the Rector approve. The load counts new, retaken and improvement courses, not exempt ones: a course is left out of a term's load only when every row of it in that term is exempt (Điều 7.1.b; decision R2, 29 November 2026, and answer R2.4, 30 November 2026, issues #240 and #309).
_Avoid_: credit limit, load limit, max credits

**Plan**:
A student's placement of courses into terms from now until graduation; a student may keep several.
_Avoid_: roadmap, schedule, timetable

**Planning goal**:
What a student wants a plan to achieve (target graduation term, load per term, internship term, courses to take or avoid), given in a form or in their own words. The internship term is the term for the internship course, or none.
_Avoid_: prompt, preferences, wish

**Target graduation term**:
The term in which the student intends to graduate, set by the student.
_Avoid_: expected graduation, deadline

**Estimated graduation term**:
The earliest term in which a plan meets the whole curriculum, as computed by the rule engine.
_Avoid_: projected graduation, ETA

**Violation**:
An academic rule a plan breaks: a prerequisite not met, a credit cap exceeded, a course placed outside its offering terms, or a requirement left uncovered.
_Avoid_: error, conflict, warning

**What-if scenario**:
A hypothetical change (a failed course, another specialization, an added term, a heavier load) applied to a copy of a plan to see its effect on the estimated graduation term.
_Avoid_: simulation, sandbox

**Rule engine**:
The deterministic authority on every academic rule; AI features call it and explain its results, never replace them.
_Avoid_: validator, checker, solver

### People

**User**:
A person with an OmniCourse account; student, program administrator, catalog maintainer and access manager are the roles a user plays.
_Avoid_: member, account holder

**Student**:
A user who owns a transcript and plans their own terms.
_Avoid_: learner

**Program administrator**:
A user who maintains the curriculum data of one or more programs.
_Avoid_: admin, staff, editor

**Catalog maintainer**:
A user who maintains the shared course records that the curricula of every program link to.
_Avoid_: course editor, catalog admin

**Access manager**:
A user who creates programs and grants or revokes the program administrator, catalog maintainer and access manager roles. The role does not itself grant program or catalog editing rights. [ADR 0011](docs/analysis-and-design/adr/0011-curriculum-administration.md) defines bootstrap and protection against revoking the last active access manager.
_Avoid_: superuser, permission admin

**Advisor**:
A person: a lecturer or academic advisor who reads a student's shared plan; needs no OmniCourse account. Never the F8 chat.
_Avoid_: mentor, counsellor, reviewer

**Advisor chat**:
The F8 feature: an AI chat that answers a student's questions about the regulations, cites the clause, and explains the rule engine's answers without overriding them ([ADR 0003](docs/analysis-and-design/adr/0003-language-model-scope.md)). The backend folder `advisor/` and the `advisor` usage tag belong to it.
_Avoid_: the advisor, chatbot, AI advisor

**Shared plan**:
A read-only link to one plan that a student gives to someone else.
_Avoid_: public plan, export

### School integration

**Portal**:
An HCMUS website where a student performs a school task (registration, grades, tuition); OmniCourse only links to it.
_Avoid_: school system, student portal account

**Guide**:
The direct link, steps, required account and notes for one school task OmniCourse does not perform; versioned.
_Avoid_: quicklink, tutorial, how-to

**Withdrawn guide**:
A guide taken off the guide pages but kept, so problem reports about it stay valid ([ADR 0010](docs/analysis-and-design/adr/0010-public-pages-and-guide-content.md)).
_Avoid_: deleted guide, archived guide

**Out-of-date guide**:
A published guide not checked on the portal for more than 6 months (UC-10 A5; decided by Lâm on 9 November 2026, computed in `src/backend/src/guides/out-of-date.ts`); it stays readable, with a warning.
_Avoid_: expired guide, stale guide
