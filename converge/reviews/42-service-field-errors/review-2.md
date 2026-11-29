# Review round 2: 42-service-field-errors (cvb/42-service-field-errors, 0f87a088..b4391300)

Verdict: approve (0 blocking).

## Round 1 fixes
1. Changeset: .changeset/42-service-field-errors.md now has "@omnicourse/backend": minor, "@omnicourse/frontend": patch, and one sentence in the format of 37-field-error-codes.md. Exactly one new changeset file. FIXED.
2. ruleValues test: errors.spec.ts gains a readFailure case. One entry carries value/against/codes/academicYear plus a non-string inside codes. A second entry has every value badly typed (numbers, a string codes, a string academicYear). It asserts the exact parsed result with toEqual. Mutations checked by reading: dropping the codes or against line, the codes filter, or any typeof check changes the parsed object, so toEqual fails. FIXED.

## New commit b4391300
- Touches only the changeset and errors.spec.ts. No production code changed since round 1, so the round 1 behaviour, contract and site checks still hold. No test lost (it adds one it and two expects). Signed (G), Conventional subject.

## Non-blocking (carried from round 1, not taken; fine for a follow-up)
- course-links.ts: describeProblem with LINK_FIELDS and no labels shows the raw identifier "courseCode" or "programId" as the subject of the Vietnamese sentence.
- problem.spec.ts: the missing-values fallback test covers 4 of the 6 value-needing rules (prerequisiteOutsideCurriculum and toBeforeFrom are missing).
- English wording "start date" vs the field label "First day"; test fields in problem.spec are unrealistic; the rule name courseCode vs isX style.
- The report says "Part of #154", which matches my reading: what is left is the CSV row errors (excluded on purpose) and global-pipe query errors on GET /academic-calendar.

## What I checked
- git log: 4 commits, all G, Conventional subjects. git status is clean.
- vitest errors.spec + problem.spec: 100 passed.
- verify.sh typecheck lint unit-be unit-fe build e2e contract: RESULT: ALL PASS (unit-be 1303, unit-fe 1458, e2e 382).
- CV_OPENAPI_CHANGE=1 verify.sh openapi: RESULT: ALL PASS (ran again alone after the full run).
