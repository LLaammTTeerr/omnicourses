# Review round 1: batch 48-r3-term-passed-credits

Verdict: changes requested (one blocking finding: a test gap).

Worktree /home/lamter/omnicourses/.claude/worktrees/cv-build-bd, branch cvb/48-r3-term-passed-credits, ab3a64c7..c9e1dc6c (4 commits, all signed G, Conventional subjects). The worktree was left clean.

## Blocking

1. **src/backend/src/rules/audit.spec.ts, describe "passed credits of a term, counted as the accumulated credits are" (about line 522)**: the "smaller of transcript and curriculum credits" part of answer 1 is tested in one direction only. The only case is transcript 5, curriculum 4. With that case, `min` and `place.course.credits` give the same answer. I changed `countedTermCredits` in a copy outside the worktree from `sum + creditsOf(place.course, e.credits)` to `sum + place.course.credits`, and all 51 tests in audit.spec.ts still passed. (The `e.credits`, `countsTowardTotal`-filter and no-`placed`-filter mutations each fail at least one test.) The report says "both branches of the new function are tested", which misses this.
   **Fix**: add a case where the transcript gives fewer credits than the curriculum, e.g. `expect(firstTerm([graded('ZZA1', 3, 8)])).toMatchObject({ credits: 3, passedCredits: 3, cumulativeAccumulatedCredits: 3 })`, or extend the existing "transcript gives more" test with it.

## Non-blocking

- The two improvement tests (passed: [4, 4]; failed: [4, 0]) give the same figures at the base and at HEAD. They pin reading (ii) against reading (i), which is what the spec asks. The report says so correctly.
- The header hint is only a `title` attribute, so it does not show on touch screens or in the mobile card layout (`data-label`). The report already lists this for a person.
- The hint wording (vi/en) says "curriculum courses only". It does not mention the smaller of the two credit figures. That is acceptable as the spec's short proposal, and it is listed as "to be read by a person".

## What I checked

1. **Behaviour (base against HEAD, run)**: I extracted `src/backend/src` at the base and at HEAD into the scratchpad and ran `degreeAudit` from both on 27 named cases and 400 seeded random transcripts. Three curricula (default, no overflow, standard training type) and some as-of terms were included. Result: 291 cases differ, and every difference is at `.terms[i].passedCredits` only. No other field of the audit differs in any case. An independent check (sum over the term's deduplicated attempts that pass and have a requirement group of min(curriculum, transcript credits)) matched HEAD's `passedCredits` in all terms. No figure was negative.
   - Named cases (base -> HEAD passedCredits): spec "each term" transcript [9,8,0] -> [6,8,0] (ZZX1 unmatched, decision: curriculum courses only); unmatched ZZ999 [7] -> [4]; transcript 5 > curriculum 4 [5] -> [4]; transcript 3 + 5 vs curriculum 4 + 4 [8] -> [7] (smaller of); unchanged: graduating transcript [12,10,8,10], same-term retake [0,4], passed improvement [4,4], failed improvement [4,0] (never negative), exempt + pass + Thể dục [10], Thể dục graded [6], (A) tự chọn overflow [16] with and without the overflow target, course in two groups [12], failures, in progress, đại trà summer, graded+exempt same term, pass then in_progress, fail then pass, pass then exempt, no caps, empty.
2. **Contract**: the openapi.json diff adds one `description` to `TermSummary.passedCredits` and nothing else. There is no diff in migrations or package-lock.json, and no route, DTO field, class, status or error code changed. `CV_OPENAPI_CHANGE=1 verify.sh ... openapi`: RESULT: ALL PASS.
3. **Tests**: the diff removes one line, the e2e 2024-1 row: passedCredits 19 -> 16 (ZZ101, 3 credits, is outside the curriculum), which the spec names. No `it`/`expect` was lost or loosened. audit.spec.ts gains 7 tests and AuditView.spec.ts gains 1. Mutation testing found the gap in Blocking 1.
4. **Completeness**: nothing was retired. `rowCredits` is still used for `credits`. There is no second implementation.
5. **Structure**: one 6-line helper, `countedTermCredits`, sits beside `termAttempts`, as the spec suggests. depgraph folder dependencies are the same at the base and at HEAD.
6. **Repo rules**: no comments were added, no new dependency, .js suffixes kept, no magic numbers. There is exactly one new file under .changeset/ (backend minor, frontend patch, two plain sentences).
7. **Scope**: nothing changed under ai/, advisor/ or dashboard/, and AdminView.vue and csv-file.ts are untouched.
8. **The three answers**: (a) reading (ii) is confirmed by running the passed improvement, the failed improvement, an unmatched course, transcript > curriculum and < curriculum, exempt, and Thể dục. (b) The figure is counted against `accumulated`: Thể dục counts (10 against towardTotal 8). (c) No cap: (A) tự chọn above its minimum gives 12 with and without overflow, and nothing in coverage.ts changed.
9. **Unchanged fields**: in every case, all audit fields except `terms[].passedCredits` are deep-equal between base and HEAD. That covers credits, loadCredits, attempts, averages, caps, capViolations, every cumulative* field, groups, combined minimums, graduation, warnings, unmatched courses, and the as-of audits. For the e2e transcript: e2e passes at HEAD (verify.sh e2e: ALL PASS), and its term assertion still pins term, kind, credits, loadCredits, the averages, the failed and in-progress codes, the caps and the violations with unchanged values.
10. **openapi**: one description only, and the verify run passed (see 2).
11. **Wording, ADR, coverage**: the vi/en hints say only "curriculum courses". The ADR 0013 amendment names 29 November 2026, Dũng (delegated), R3, #240 and #310. Rule-engine statement coverage is 98.73 %. Typecheck (be + fe) and lint pass. The audit.spec and audit service tests pass (56), and so does AuditView.spec (25).

I read the implementer's report only after I had written these findings. It agrees with them, except for its claim about coverage of both branches (Blocking 1). It lists no open points, and I found no case that the decision leaves unsettled.
