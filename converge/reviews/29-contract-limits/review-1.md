# Review round 1: 29-contract-limits (cvb/29-contract-limits, 731fdc8 + 67a2813)

Verdict: changes requested (one docs item; the code is correct).

## Blocking

1. docs/analysis-and-design/adr/0012-credit-caps-by-training-type.md:29 still says creditsPerTerm "stays a whole number of 1 or more with no upper limit". After this batch the contract states `maximum: 2147483647` for OnboardingDto.creditsPerTerm (the validator has enforced MAX_STORED_CREDITS all along), and the batch renamed the onboarding spec from "1 or more, no upper limit" to "up to what the column stores" for exactly this reason. Brief step 6 asks to correct any sentence in docs/analysis-and-design that states one of these limits differently. Fix: add a dated amendment line to ADR 0012 (or reword the sentence) to say: no cap by training type; the only upper bound is what the integer column stores, 2,147,483,647, which the API rejects as "too large to store".

## Non-blocking

- src/frontend/src/onboarding/api.spec.ts:37-38: the minimum 1 is asserted twice (`toMatchObject({ minimum: 1 })` and `contractMinimum(...).toBe(1)`), both against a literal. The frontend copy is the bare `1` in `creditsProblem` (answers.ts:32). Name it (for example MIN_CREDITS_PER_TERM), compare it with contractMinimum, and drop the duplicate line.
- The removed `not.toHaveProperty('maximum')` assertion is not a weakening: the contract gained the maximum on purpose and the new assertion pins its exact value against the frontend copy.
- TranscriptRowDto.grade has @Min(0) and TranscriptRowDto.courseName @MinLength(1), not stated in the contract. The frontend copies neither as a constant (regex and `length === 0`), so leaving them out is within the brief; optional for symmetry with credits (minimum 0).

## Checked

1. Behaviour: no runtime code changed. rows.ts parseGrade `<= 10` became `<= MAX_GRADE` (10): same result. answers.ts only exports an existing constant. DTO changes touch only @ApiProperty options.
2. Contract: openapi.json diff = readiness description, OnboardingDto.creditsPerTerm maximum, TermDto.year minimum/maximum, TranscriptDto.rows maxItems, TranscriptRowDto.courseName maxLength, TranscriptRowDto.grade maximum. No removed key, type, required list or enum change. No migration or package-lock change.
3. Tests: transcript/api.spec.ts and onboarding/api.spec.ts gained assertions; one onboarding assertion inverted with the intended contract change (see above). No it/expect lost.
4. Validators: diff of *.dto.ts shows no changed @Max/@Min/@MaxLength/@ArrayMaxSize/@Is line. Each new key uses the validator's constant: NAME_MAX_LENGTH (@MaxCodePoints, JSON Schema maxLength counts code points too), MAX_GRADE (@Max), MAX_TRANSCRIPT_ROWS (@ArrayMaxSize), MIN/MAX_ACADEMIC_YEAR (@Min/@Max on TermDto), MAX_STORED_CREDITS (the isCreditsPerTerm ValidateBy). No second literal.
5. Readiness sentence vs rules/standing.ts and ADR 0013 (27 Nov amendment), case by case: prerequisites not recorded -> null; passed -> null; prerequisite in progress or failed -> locked with missing (passedOnly counts record.passed only), also when the course itself is in progress or failed; course in progress with prerequisites met or none -> null; not taken or failed with prerequisites met or none -> available. The new description matches every case; design-differences.md now matches too.
6. Frontend limits listed: transcript MAX_ROWS, MAX_CREDITS, MAX_NAME_LENGTH, MIN/MAX_YEAR, MAX_GRADE (all now asserted); onboarding CREDITS_COLUMN_INT32_MAX (asserted); plans PLAN_NAME_MAX_CODE_POINTS and MAX_PLAN_TERMS (already asserted in plans/api.spec.ts); account CLASS_NAME_MAX_LENGTH (already asserted); auth password/display-name lengths (already asserted).
7. Proofs run by me, restored with git checkout (status clean afterwards): MAX_NAME_LENGTH 255->256 fails transcript/api.spec.ts "limits a row where the contract does"; backend MAX_GRADE 10->11 fails src/openapi-document.spec.ts (2 tests); CREDITS_COLUMN_INT32_MAX -1 fails onboarding/api.spec.ts.
8. verify.sh (CV_OPENAPI_CHANGE=1) typecheck lint unit-be unit-fe build openapi contract: RESULT: ALL PASS (unit-be 1234, unit-fe 1407).
9. Repo rules: both commits signed (G), Conventional subjects, exactly one new changeset (empty, same form as others), no comments, no dependency, .js imports unchanged. No off-limits file touched (ai/, advisor/, curriculum-admin/, csv-import, ADR 0011, test-cases-b2).
10. Structure: no new cross-folder import; contractMinimum mirrors contractMaximum.

Note: the implementer's report.md was not present in /tmp/claude-1000/-home-lamter-omnicourses/ee2891ec-152a-4592-ad64-6ac8f4460668/scratchpad/batches/29-contract-limits when this review was written, so its stated omissions could not be cross-checked.
