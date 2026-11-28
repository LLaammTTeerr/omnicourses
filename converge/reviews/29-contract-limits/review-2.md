# Review round 2: 29-contract-limits (cvb/29-contract-limits, 731fdc8 + 67a2813 + 564571f)

Verdict: approve.

## Round 1 fix
- ADR 0012 line 29 (564571f): now says "1 or more with no cap by training type; the only upper bound is what the integer column stores, 2,147,483,647, and the API rejects anything above it as too large to store". Matches onboarding.dto.ts:99 (MAX_STORED_CREDITS, message 'creditsPerTerm is too large to store') and the contract maximum. Reworded in place rather than a dated amendment; the round 1 fix allowed either. Done.
- Round 1 non-blocking item also taken: answers.ts names MIN_CREDITS_PER_TERM = 1 and uses it in creditsProblem (same result). api.spec.ts drops the duplicate literal assertion (toMatchObject({minimum: 1})) and compares contractMinimum with the constant. This is not a weakening: the contract minimum is still pinned to the frontend copy. Proof run by me: MIN_CREDITS_PER_TERM 1->2 fails onboarding/api.spec.ts:37. Restored with git checkout; status clean.

## Blocking
None.

## Non-blocking
- docs/test/test-cases-b1.md:112 (USER-01g "onboarding has no upper limit"), :315 (§6 item 2 "there is no upper limit") and docs/requirements/use-cases/UC-01-sign-up-and-onboard.md:78 still say "no upper limit". ADR 0012 line 29 cites §6 item 2 as its source. These files are outside docs/analysis-and-design (brief step 6), and test-cases-b1 is a test record, so a follow-up should change them to "no cap by training type; bounded only by the column (2,147,483,647)".

## Checked
1. The diff of 564571f: ADR 0012 line 29, answers.ts (new constant, same comparison), api.spec.ts (one duplicate assertion merged into the constant check). No backend, openapi.json, migration or lockfile change in the new commit.
2. All three commits signed (G), Conventional subjects. Still exactly one changeset (.changeset/29-contract-limits.md). No comments, no magic number added (the new 1 is named). No off-limits file touched.
3. verify.sh with CV_OPENAPI_CHANGE=1 (typecheck lint unit-be unit-fe build openapi): RESULT: ALL PASS (unit-be 1234, unit-fe 1407).
4. No other docs/analysis-and-design sentence says "no upper limit" or states the creditsPerTerm bound differently.
5. Round 1 checks (behaviour, contract diff, validators and constants, readiness sentence, proofs) still hold: 731fdc8 and 67a2813 are unchanged since round 1.

## Implementer report cross-check
> ## Review round
> 
> - Blocking (ADR 0012 line 29 said "no upper limit"): correct. Reworded: no cap by training type; the only upper bound is the integer column, 2,147,483,647, and the API rejects more as too large to store. Commit 564571f.
> - Non-blocking taken: MIN_CREDITS_PER_TERM named in onboarding/answers.ts; api.spec.ts compares contractMinimum with it and the duplicate literal line is gone.
> - Left out: the two unstated validators (grade @Min(0), courseName @MinLength(1)); the frontend has no named constant for them.
> - Verify: unit-be=1234 unit-fe=1407 e2e=372 browser=68; RESULT: ALL PASS (full run) and RESULT: ALL PASS (openapi). git status clean.
