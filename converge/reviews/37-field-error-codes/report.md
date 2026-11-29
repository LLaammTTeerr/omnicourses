# Batch 37: field error codes (#154). Status: BLOCKED

Commits are on cvb/37-field-error-codes (base b867cd0a). Both are signed.

## Commits
1. 69dec258 feat(api): name the field and rule of each strict-body validation error
   - common/api-requests.ts: one builder, `fieldErrorsOf`, walks class-validator's ValidationError tree. For each failed constraint it gives the field path (nested fields and array items joined with dots), the rule (the constraint's name), `each` (from the metadata), the values the rule names, and the English sentence. The values come from class-validator's metadata (getMetadataStorage, matched by property and constraint name): min, max (for max, storableInteger, maxCodePoints, arrayMaxSize) and allowed (isIn). Nothing is parsed from a sentence. `flattenErrors` now maps the builder's output to its sentences, so the two cannot drift apart. The strict pipe's exceptionFactory answers `fieldValidationFailed(list)`. `strictPipe` is exported for its spec.
   - common/api-errors.ts: new FieldErrorValuesDto, FieldErrorDto, ValidationFailedDto (extends ApiErrorDto) and `fieldValidationFailed`. That helper keeps statusCode, code and message as they were and appends `fieldErrors` after message.
   - field-validators.ts: StorableInteger declares `constraints: [MAX_INTEGER]` so its maximum can be read from the metadata. Its message is unchanged. The repo's own validators already had stable names: maxCodePoints, noNullCharacter, noControlCharacter, isCalendarDate, storableInteger.
   - Contract: AdminErrors({ body: true }) documents the 400 with ValidationFailedDto, using the same description text, on the 11 admin StrictBody routes. PrerequisiteCycleDto and ImportRejectedDto now extend ValidationFailedDto. PATCH /users/me documents its 400 with ValidationFailedDto, and its description is unchanged. openapi.json was regenerated, not hand-edited.
   - Specs: common/field-errors.spec.ts tests each code and its values, including a nested field (item.name), an array item (items.1.name), each:true, whitelistValidation and storableInteger, plus the key order of the answer. It also runs 23 invalid admin bodies through the pipe and compares `message` (and the sentences in fieldErrors) with lists captured from the BASE commit before any change. A new e2e test in curriculum-admin.e2e-spec.ts checks that PATCH requirement-group answers the full body with fieldErrors.
   - docs/analysis-and-design/architecture.md: the "Error answers" row said "not one per field (#154)". It now describes fieldErrors.
2. 8e6c7cfc feat(admin): word field validation errors in the page language
   - admin/api.ts: FieldError, FieldErrorValues and ValidationFailedBody types. PrerequisiteCycleBody and ImportRejectedBody extend ValidationFailedBody.
   - admin/errors.ts: readFailure checks `errors` first, as before, so a CSV file failure is still kind 'file'. A validation_failed body with a readable `fieldErrors` list gives { kind: 'validation', details, fieldErrors }. Without the list the Failure is exactly what it was. FIELD_RULES lists every rule the admin DTOs can break; PATTERN_FIELDS lists code and sourceUrl.
   - admin/messages/shared.ts: Vietnamese and English wording for isString, isNotEmpty, maxCodePoints, noNullCharacter, isInt, min, max, storableInteger, isIn, isArray, arrayMaxSize, arrayNotEmpty, arrayUnique, isUrl, isCalendarDate and whitelistValidation. It also has `patterns` for the two @Matches fields (admin code, sourceUrl https scheme) and `eachValueOf` for each:true.
   - admin/problem.ts: describeProblem(problem, m, fields, labels). When the failure has fieldErrors, each entry is worded in the page language, with the field named by the label its form shows, and placed beside its form field (matched on the first path segment) or listed below the form. A rule with no wording, a @Matches on an unknown field, or a rule missing the value its wording needs falls back to the English sentence. Those sentences are collected in ProblemView.english.
   - Language tags: ProblemNote and FieldErrors put lang="en" only on English fallback sentences when `english` is present. With no list, they keep the old behaviour (all lang="en"). The dialogs pass `:english="problem?.english"` to FieldErrors, an attribute only, with no layout change. The call sites pass the labels: catalog.fields, calendar.fields, programs.fields, programs.cohortFields, and curriculum groupName/groupKind/groupNotes/prerequisiteCodes/termsLegend.
   - Specs: errors.spec (reads the list and drops entries it cannot read; a CSV file failure is still 'file'), problem.spec (every rule in both languages, labels, fallback, a missing value, a nested path), CurriculumAdmin.spec (Vietnamese wording beside the fields with no lang, an unknown rule shown in English with lang="en"), api.spec contract shapes for ValidationFailedDto, FieldErrorDto and FieldErrorValuesDto, plus the updated ImportRejectedDto and PrerequisiteCycleDto.
   - .changeset/37-field-error-codes.md: backend minor, frontend patch.

## Why the key is `fieldErrors`
`readFailure` treats any validation_failed body that has an array named `errors` as a CSV file failure. Reusing `errors` would turn every form error into a file error. `fieldErrors` is distinct, and it is appended after `message`, so the existing keys and their order are byte-identical.

## BLOCKER (why the status is blocked)
verify fails on exactly one e2e test, in a file this batch may not edit (owned by PR #166):
src/backend/test/curriculum-admin-import.e2e-spec.ts:436-446, "answers a non-numeric credit count in manual entry as before ...". At lines 439-443 it asserts the whole 400 body of POST /api/admin/catalog/courses with toEqual, so any new key fails it. That route is the very example in #154, so exempting it would break "one place builds the list". The fix makes the assertion stricter, not weaker. Replace lines 439-443 with:

```ts
    expect(text.body).toEqual({
      statusCode: 400,
      code: 'validation_failed',
      message: ['credits must not be less than 1', 'credits must be an integer number', 'theoryPeriods must not be less than 0', 'theoryPeriods must be an integer number'],
      fieldErrors: [
        { field: 'credits', rule: 'min', each: false, values: { min: 1 }, message: 'credits must not be less than 1' },
        { field: 'credits', rule: 'isInt', each: false, values: {}, message: 'credits must be an integer number' },
        { field: 'theoryPeriods', rule: 'min', each: false, values: { min: 0 }, message: 'theoryPeriods must not be less than 0' },
        { field: 'theoryPeriods', rule: 'isInt', each: false, values: {}, message: 'theoryPeriods must be an integer number' },
      ],
    });
```

With that change, the rest of verify passes (see below).

## Left out or narrowed
- **Errors thrown by the services keep English text and carry no list.** These come from `validationFailed(...)` in services and other pipes: course-code format (admin-lookups), prerequisites listed twice or outside the curriculum, calendar date order (`to` before `from`, startsOn/endsOn), the uuidParam and permission path pipes. The screens show them through the old byField path, in English. #154 is therefore narrowed to field-rule failures and not fully closed.
- **The student routes' global ValidationPipe (bootstrap.ts) is unchanged (rule 5).** PATCH /users/me uses StrictBody, so it now also answers fieldErrors (additive). No student screen reads the list.
- **admin-access/ has no request-body DTO** (only entities, grants and the error decorator), so it adds no rules. access-admin.dto.ts has no validators either.
- **ADR 0011 is off-limits.** If its validation section describes the 400 body, PR #166's owner should add a line about fieldErrors.

## Brief contradictions resolved
- The changeset: the objective asks for a real changeset (backend minor, frontend patch), while the Commits section says it should be empty. I followed the objective because it is the more specific instruction.
- openapi.json: Boundaries says byte for byte, but the objective changes it on purpose. The change is additive. A script checked every old path/response/schema against the new document: no property removed or changed. The textual diff swaps `$ref ApiErrorDto` for `$ref ValidationFailedDto` (a superset) on the 400 of 11 routes, adds content to PATCH /users/me's 400, adds `fieldErrors` to ImportRejectedDto and PrerequisiteCycleDto, and adds three schemas.

## Look twice
- The metadata lookup in `ruleMetadata` uses getTargetValidationMetadatas(target.constructor, '', true, false) and matches on propertyName plus name. It relies on error.target, which Nest's ValidationPipe keeps by default.
- `matches` is worded by field name (code, sourceUrl). A future @Matches on a field named `code` with another pattern would get the admin-code sentence.
- The frontend label maps are passed at the call sites, and group/prerequisite/terms labels come from single messages, not a `fields` record.
- In the list path, `serverText` is true only when an item below the form is an English fallback.

## Verify (final commit 8e6c7cfc)
```
PASS lint (6s)
PASS typecheck-be (23s)
PASS typecheck-fe (38s)
PASS unit-be (49s)
PASS unit-fe (76s)
PASS build-fe (4s)
PASS build-be (8s)
PASS contract (0s)
PASS browser (16s)
FAIL e2e (92s)   -> 1 failed | 379 passed: curriculum-admin-import.e2e-spec.ts (the blocker above)
COUNTS unit-be=1300 unit-fe=1447 e2e=379 browser=68   (baseline 3c4da22: 1132 1246 364 68)
RESULT: FAILED: e2e

CV_OPENAPI_CHANGE=1 ... openapi
PASS openapi (3s)
RESULT: ALL PASS (openapi)
```

