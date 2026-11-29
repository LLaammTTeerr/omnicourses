# Review round 1: 42-service-field-errors (cvb/42-service-field-errors, 0f87a088..a5a3cdf7)

Verdict: changes requested (2 blocking).

## Blocking

1. .changeset/42-service-field-errors.md:1 - the changeset is empty (`---\n---\n`, no package, no bump, no text). The brief requires a real changeset: backend minor, frontend patch, in the format of .changeset/37-field-error-codes.md. As it stands the release ships the new response field with no version bump and no changelog line.
   Fix: write
   ---
   "@omnicourse/backend": minor
   "@omnicourse/frontend": patch
   ---
   plus one sentence: the 400 validation_failed answers that services and path pipes build on the admin, calendar and access routes (course code, repeated or outside prerequisite, credit total vs group kind, calendar dates, UUID and permission path parameters) now also list fieldErrors, and the admin screens word them in the page language.

2. src/frontend/src/admin/errors.ts:78-86 (ruleValues) - the new parsing of `value`, `against`, `codes`, `academicYear` from the answer has no test. errors.spec.ts is unchanged; problem.spec.ts builds FieldError objects directly and so skips ruleValues. I checked the mutation: deleting the `codes` and `against` lines from ruleValues leaves all 409 admin frontend tests green, while in production every prerequisite and date rule would silently fall back to English.
   Fix: add a readFailure case in errors.spec.ts with a fieldErrors body carrying value/against/codes/academicYear, and badly typed ones (a number as value, a non-string inside codes) that get filtered out, and assert the parsed values.

## Non-blocking

- No implementer report exists at /tmp/claude-1000/-home-lamter-omnicourses/ee2891ec-152a-4592-ad64-6ac8f4460668/scratchpad/batches/42-service-field-errors/report.md. So I could not check what the implementer says it left out, or what it says remains of #154 (rule 6). My own reading: the PR should say "Part of #154", not "Closes". What is still English on a Vietnamese admin page: (a) the CSV import row errors (importRowError shows the server's English message; left out on purpose by the brief); (b) global-pipe 400s on GET /academic-calendar query values (message list with no fieldErrors). The admin calendar calls it only with program=..., so (b) is hard to reach. Every validationFailed( call in the admin, calendar and access modules is converted; the only ones left in the backend are in plans/ and sharing/ (student routes, outside #154).
- src/frontend/src/admin/course-links.ts:62,81 - describeProblem(..., LINK_FIELDS) passes no labels. A bad course code in the link dialog now shows a Vietnamese sentence with the raw identifier "courseCode" as its subject (before, it showed the English sentence). The same happens with "programId" (isUuid), and with creditsTotal/creditsTotalMin outside GROUP_FIELDS. Pass a label for courseCode.
- src/frontend/src/admin/problem.spec.ts:107 - the fallback test for missing values covers 4 of the 6 value-needing rules. Add prerequisiteOutsideCurriculum and toBeforeFrom so that losing their VALUES_OF_RULE entry fails a test.
- src/frontend/src/admin/messages/shared.ts endsBeforeStart (en): "must not be before the start date" while the English field label is "First day". Consider "the first day".
- src/frontend/src/admin/problem.spec.ts:71-83 - the new cases put the date and UUID rules on the 'credits' and 'terms' fields, which makes the expected Vietnamese read oddly ("Tín chỉ (2026-09-06) không được sớm hơn ngày bắt đầu"). The test is correct, but realistic fields would make it document the screens.
- src/backend/src/curriculum-admin/admin-lookups.ts:23 - courseCodeOr400 gains a third parameter `path` that only prerequisiteCodes uses (the message label 'prerequisites[i]' differs from the field path 'prerequisites.i'). Acceptable. A small alternative: pass the path and derive the bracket label.
- Rule name `courseCode` breaks with the existing class-validator style (isX). `isCourseCode` would read more consistently. Optional.
- Frontend component specs (CurriculumAdmin.spec.ts:386, 1005) still mock the link-course 400 without fieldErrors, so no screen-level test shows a service rule worded in a real dialog. Optional.

## What I checked
1. Behaviour: compared every rewritten function line by line (datesProblem, AcademicCalendarService.list/create/update, creditTotalMismatch/assertTotalsFitKind, courseCodeOr400, prerequisiteCodes, assertCurriculumCourses, uuidParam, permissionParam, fieldError in api-requests.ts). The message strings are byte-identical. I extracted base and HEAD with git archive and ran 11 invalid inputs through both trees: calendar create with end before start, start before and after the academic year, list with to before from, both credit mismatches, path course code, body course code, a bad prerequisite at index 1, repeated prerequisites (dedup order), and the UUID pipe. Status, statusCode, code and message are identical in all 11. HEAD adds only fieldErrors. Permission and outside-curriculum were checked by code reading and the HEAD e2e.
2. Contract: the openapi diff swaps ApiErrorDto for ValidationFailedDto (a subclass with one optional field) in the 400 of AdminErrors routes. It adds a schema to the GET academic-calendar 400, adds four optional FieldErrorValuesDto properties, and changes descriptions. Effectively additive. No migration or lockfile change. AdminErrors lost its `body` option; all callers were updated.
3. Tests: the changed specs keep every it/expect. Three expectations moved from the returned string to `?.message` because the return type changed: same strength. New tests: api-requests.spec (uuid), the service specs, the two e2e blocks, problem.spec wording and fallback. Gap: ruleValues (blocking 2).
4. Completeness: no remaining validationFailed( in admin, calendar or access. validationFailed stays exported for plans/sharing. The docs (ADR 0011, architecture.md) were updated.
5. Structure: fieldProblem is the single entry builder. The strict pipe's fieldError now uses it too. fieldProblemFailed sits beside fieldValidationFailed. No new cross-folder import (only common/ helpers that already existed).
6. Repo rules: no comments, no new dependency, .js suffixes, signed commits (G x3), Conventional subjects, exactly one new changeset file (empty: blocking 1).
7. Scope: nothing in ai/, advisor/, rules/, dashboard/, AdminView.vue, csv-file.ts or ImportAdmin.vue. The CSV row errors are untouched.
8-9. All sites are listed above. No hand-built entries.
10. Vietnamese and English wording exist for all 9 new rules and read correctly. Unknown rules and missing values fall back to English (tested).
11. verify.sh typecheck lint unit-be unit-fe build e2e contract: ALL PASS (unit-be 1303, unit-fe 1457, e2e 382). CV_OPENAPI_CHANGE=1 verify.sh openapi: ALL PASS.
12. #154 remainder: see non-blocking 1.
