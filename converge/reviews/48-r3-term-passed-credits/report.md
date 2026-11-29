# Batch 48: R3, a term's passed credits counted through the curriculum

Worktree: /home/lamter/omnicourses/.claude/worktrees/cv-build-bd, branch cvb/48-r3-term-passed-credits, base ab3a64c7.

## Commits
1. 0021ff14 feat(rules): count a term's passed credits through the curriculum
   - src/backend/src/rules/audit.ts: new countedTermCredits(rows, placed) beside termAttempts; termSummary sets passedCredits from it (passing rows after deduplicateTermRows, only codes in placed, each creditsOf(place.course, e.credits)). rowCredits stays for credits.
   - src/backend/src/rules/audit.spec.ts: new describe "passed credits of a term, counted as the accumulated credits are (decision R3, #240 and #310)" (unmatched adds 0; transcript 5 / curriculum 4 adds 4; exempt, pass and Thể dục count; (A) tự chọn above its minimum gives 12 with and without the overflow target; passed improvement [4, 4]; failed improvement [4, 0]), and in "each term, as it stood at its end" a test that the terms add to credits.accumulated for the three transcripts and pins [6, 8, 0] for the first one.
   - src/backend/test/audit.e2e-spec.ts: changed assertion (see below).
2. 236fc9e0 docs(api): TermSummaryDto.passedCredits description; openapi.json regenerated (only that description changed).
3. ed619d1f feat(audit): header hint on the Passed column (title attribute, data-test="term-passed-header"), passedHint in messages.ts vi and en, AuditView.spec.ts test for both languages.
4. c9e1dc6c docs(rules): ADR 0013 amendment of 29 November 2026 (R3, #240, #310); .changeset/48-r3-term-passed-credits.md.

## Assertions changed
- src/backend/test/audit.e2e-spec.ts, "summarises each term, with the APCS caps": 2024-1 passedCredits 19 -> 16. ZZ101 (3 credits) is outside the curriculum, so R3 (ii) counts it as 0. Other terms stay 14, 8, 12, 0.
No other assertion pinned the old answer.

## Tests that fail on the old code
The unmatched course, the transcript-more-than-curriculum case, and the sum test. The exempt/pass/Thể dục, overflow and both improvement tests also pass on the old code: they pin reading (ii) against reading (i) and against a cap, not against today's rule.

## Left out / deviations
- Changeset: the brief contradicts itself (objective: real changeset, backend minor, frontend patch; Commits section: empty two-line file). I followed the objective, which is specific to this batch and matches 47-r2-exempt-term-load.md.
- The header hint is a title attribute (no existing header-hint pattern in AuditView.vue; accumulatedHint in messages.ts is not rendered anywhere). It does not show on touch screens or in the mobile card layout (data-label).
- Coverage was not measured separately; both branches of the new function are tested.
- No open point found: every case in the code is settled by the decision and its answers.

## To be read by a person (hint wording)
- vi: "Tín chỉ đạt trong học kỳ, chỉ tính học phần thuộc chương trình đào tạo."
- en: "Credits passed this term that count toward your curriculum."

## Look twice
- The hint wording above, and whether a title attribute is enough.
- ADR 0013 amendment wording.

## Verify
PASS lint, typecheck-be, typecheck-fe, unit-be, unit-fe, build-fe, build-be, contract, browser, e2e
COUNTS unit-be=1333 unit-fe=1465 e2e=383 browser=76   (baseline 3c4da22: 1132 1246 364 68)
RESULT: ALL PASS (typecheck lint unit-be unit-fe build e2e contract browser)
CV_OPENAPI_CHANGE=1 openapi: PASS, RESULT: ALL PASS (openapi)


## Review round

Blocking finding (audit.spec.ts, the smaller of transcript and curriculum credits tested in one direction only): correct. The only case had transcript 5, curriculum 4, so replacing `creditsOf(place.course, e.credits)` with `place.course.credits` in `countedTermCredits` left all tests green. The earlier line "both branches of the new function are tested" was wrong on this point.

- dae01c98 test(rules): pin the smaller credit figure when the transcript gives fewer. New test in the R3 describe: `graded('ZZA1', 3, 8)` (curriculum 4) gives `credits: 3, passedCredits: 3, cumulativeAccumulatedCredits: 3`. Checked by mutation: with `place.course.credits` in `countedTermCredits` this test fails (1 failed, 51 passed); with the real code 52 pass. No production code changed.

Non-blocking findings: none taken. The improvement tests pin reading (ii) against (i) as the spec asks (already said above). The title-only header hint (no touch or mobile card display) and the short vi/en wording stay listed for a person to read.

Verify on dae01c98:
```
PASS lint (3s)
PASS typecheck-be (14s)
PASS typecheck-fe (21s)
PASS unit-be (31s)
PASS unit-fe (49s)
PASS build-fe (3s)
PASS build-be (6s)
PASS contract (0s)
PASS browser (12s)
PASS e2e (66s)
COUNTS unit-be=1334 unit-fe=1465 e2e=383 browser=76   (baseline 3c4da22: 1132 1246 364 68)
RESULT: ALL PASS (typecheck lint unit-be unit-fe build e2e contract browser)
PASS openapi (3s)
COUNTS unit-be=1334 unit-fe=1465 e2e=383 browser=76   (baseline 3c4da22: 1132 1246 364 68)
RESULT: ALL PASS (openapi)
```
