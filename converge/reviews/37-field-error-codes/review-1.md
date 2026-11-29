# Review round 1: batch 37 field error codes (cvb/37-field-error-codes, b867cd0a..4e743487)

## Verdict: APPROVE (one required change to the PR text, no code change)

## Blocking
None in the code.

Required in the PR text: write "Part of #154", not "Closes #154". Issue #154 asks that the admin screens show every per-field server error in the page language. Errors the services and path pipes throw themselves still arrive as English sentences with no fieldErrors list, and the screens show them in English:
- src/backend/src/curriculum-admin/admin-lookups.ts:25 (course-code format)
- src/backend/src/curriculum-admin/curriculum-admin.service.ts:39, :262, :270 (mismatch, prerequisite listed twice, prerequisite outside the curriculum)
- src/backend/src/academic-calendar/academic-calendar.service.ts:75, :122, :147 (date order, startsOn/endsOn problems)
- src/backend/src/common/api-requests.ts:14 (uuidParam), src/backend/src/curriculum-admin/access-admin.controller.ts:14 (permission pipe)
Keep #154 open, or close it and open a follow-up issue for these sentences.

## Non-blocking
1. src/frontend/src/admin/messages/shared.ts (vi noNullCharacter): "ký tự rỗng" means an empty character. Use "ký tự null (U+0000)".
2. src/frontend/src/admin/messages/shared.ts (isIn, both languages): the allowed values are raw enum codes (compulsory, elective, term_start, ...), so they show in English inside a Vietnamese sentence. The forms use radios and selects, so an admin can hardly trigger this. Fix later: map the values through the screen's kind labels.
3. src/frontend/src/admin/messages/shared.ts (patterns.code): the screen says "A–Z" with an en dash, the server says "A-Z". This is cosmetic.
4. src/backend/src/common/api-requests.ts ruleMetadata: `.find` takes the first metadata with the same property and rule name. Two decorators of one rule on one field (for example two @Matches) would take values and each from the first one. No admin DTO does this today. This and the matches-by-field-name wording (PATTERN_FIELDS) are already in the report's "Look twice" list.
5. src/backend/src/curriculum-admin/catalog-admin.controller.ts:21,30: the method-level AdminErrors({ body: true }) repeats the class-level AdminErrors() only to swap the 400 type. ApiBadRequestResponse({ type: ValidationFailedDto, ... }) alone would be smaller. The generated output is the same.
6. PrerequisiteCycleDto and ImportRejectedDto now extend ValidationFailedDto, so the contract says a cycle body may carry fieldErrors, which it never does. This is acceptable because the route's 400 also covers the StrictBody failure.
7. ADR 0011 sentence: it lists "(field, rule, values, English sentence)" but leaves out `each`. Add it.
8. PATCH /api/users/me, a student route that uses StrictBody, now also sends fieldErrors. The changeset and the report say so. The global pipe (bootstrap.ts) is unchanged, so rule 5 holds.

## Checks
1. Behaviour: flattenErrors is rewritten as fieldErrorsOf(...).map(message), with the same path and prefix logic, line by line. The message list is unchanged. The answer keeps statusCode, code and message in the same key order, and fieldErrors comes after them (unit test checks the key order).
2. Contract: no migration or package-lock change. The openapi diff removes only 11 `$ref ApiErrorDto` lines (11 StrictBody admin routes, now `$ref ValidationFailedDto`, a superset) and adds content to the 400 of /users/me, with the description unchanged. It adds fieldErrors to two DTOs and adds three schemas. No route, field, class name, status or error code changed.
3. Tests: in the spec diffs, only two api.spec.ts shape lines change, and they get stricter (they add fieldErrors). No it, test or expect was lost. A mutation that sets each to always false, a lookup that ignores propertyName (kind and terms both have isIn), or a wrong value key would each fail field-errors.spec.
4. Completeness: flattenErrors is kept (3 DTO specs use it). Nothing that was retired is still referenced.
5. Structure: no new folder edge in the frontend or backend import graph, except one more file edge users -> common (api-errors). Cycles are the same as at the base. The `body` flag is used by 11 routes, through ProgramRoute and CohortRoute.
6. Repo rules: no comments, no new dependency, .js suffixes, constants for values. All 4 commits are signed (G) with Conventional subjects. Exactly one new changeset (backend minor, frontend patch).
7. Scope: AdminView.vue, csv-file.ts, ImportAdmin.vue, dashboard/, ai/, advisor/, csv-import.service(.spec), test-cases-b2.md are untouched. The import e2e spec and ADR 0011 are covered below.
8. Answer only extended: I ran 33 invalid bodies (the spec's 23 plus 10 of my own) on 8 DTO classes behind 13 routes, on the base commit (validateStrict + flattenErrors) and on HEAD (strictPipe). Status, code and message were identical for all 33. Every HEAD body has exactly the keys statusCode,code,message,fieldErrors. readFailure still reads `errors` before fieldErrors, so a CSV failure is kind 'file' with the same rows (errors.spec).
9. Sentence parsing: grep for match(, RegExp and \d+ in the common diff finds nothing. Values come from getMetadataStorage constraints. StorableInteger gains constraints: [MAX_INTEGER] and its message is unchanged.
10. Catalogue: the decorators of the admin DTOs (catalog-admin, curriculum-admin incl. CreditTotalField/RequiredTextField/NullableTextField, program-admin, csv-import, academic-calendar; access-admin.dto has no validators and admin-access/ has no body DTO) are IsString, IsNotEmpty, MaxCodePoints, NoNullCharacter, IsInt, Min, Max, StorableInteger, IsIn (incl. each), IsArray, ArrayMaxSize, ArrayNotEmpty, ArrayUnique, Matches (program/cohort code, sourceUrl), IsUrl, IsCalendarDate, plus whitelistValidation. Every one has vi and en wording. The Vietnamese reads correctly apart from nit 1.
11. openapi additive. CV_OPENAPI_CHANGE=1 verify.sh ... openapi: RESULT: ALL PASS.
12. Student routes: bootstrap.ts global pipe and framework-errors e2e are untouched. The full e2e passes.
#166 files: in curriculum-admin-import.e2e-spec.ts:443-448, the pinned list matches the DTO exactly: credits 'abc' fails min(1) and isInt (storableInteger skips a non-integer), and theoryPeriods '10' fails min(0) and isInt, in decorator order. The old statusCode, code and message lines are unchanged (only additions in the diff). The ADR 0011 sentence is correct apart from nit 7.
Verify: verify.sh (typecheck lint unit-be unit-fe build e2e contract) RESULT: ALL PASS with counts unit-be 1300, unit-fe 1447, e2e 380. browser: ALL PASS (68). openapi with CV_OPENAPI_CHANGE=1: ALL PASS.
Implementer report (read afterwards): it matches my findings. Its e2e blocker is fixed by 4e743487. Its claim about the service-thrown sentences is confirmed (see the required PR text).
