# Review round 2: batch 48-r3-term-passed-credits

Verdict: approve. The round 1 blocking finding is fixed, and the new commit adds nothing else.

Worktree /home/lamter/omnicourses/.claude/worktrees/cv-build-bd, branch cvb/48-r3-term-passed-credits, ab3a64c7..dae01c98 (5 commits, all signed G, Conventional subjects). The worktree was left clean (git status empty).

## Round 1 fix, checked

- **audit.spec.ts, the smaller of transcript and curriculum credits tested in one direction only**: fixed. dae01c98 changes only src/backend/src/rules/audit.spec.ts (+4 lines). It adds `it('adds the transcript credits when the transcript gives fewer')` with `graded('ZZA1', 3, 8)` (curriculum 4), which expects `{ credits: 3, passedCredits: 3, cumulativeAccumulatedCredits: 3 }`. No production code changed.
- Mutation run on a copy outside the worktree (/tmp/claude-1000/-home-lamter-omnicourses/ee2891ec-152a-4592-ad64-6ac8f4460668/scratchpad/mut48r2):
  - real code: 52/52 pass.
  - `place.course.credits` instead of `creditsOf(...)`: the new test fails (1 failed).
  - `e.credits` (transcript credits only): "transcript gives more" fails.
  - `Math.max(...)`: 2 tests fail.
  - no deduplication (`rows` instead of `entries`): 2 fail.
  - no `attemptPasses` filter: 5 fail.
  - `countsTowardTotal` filter (towardTotal instead of accumulated): 3 fail, including the Thể dục test.

## Blocking

None.

## Non-blocking (carried from round 1, still open for a person)

- The header hint is only a `title` attribute, so touch screens and the mobile card layout do not show it. The report lists this.
- The vi/en hint says "curriculum courses only" and does not mention the smaller credit figure. It is the spec's proposed wording and is listed as "to be read by a person".

## What I checked this round

1. Behaviour: the engine (audit.ts) has not changed since round 1, which was c9e1dc6c. dae01c98 touches only the spec file, so round 1's base-against-HEAD run still holds: the only differences were in `terms[].passedCredits`, each one covered by reading (ii).
2. Contract: the openapi diff is still one added description. `CV_OPENAPI_CHANGE=1 verify.sh ... openapi`: RESULT: ALL PASS.
3. Tests: no assertion was lost or loosened. audit.spec.ts now has 52 tests, all passing. AuditView.spec.ts: 25 pass.
4. Repo rules: root typecheck exit 0, root lint exit 0. No comments were added in the .ts/.vue diff. There is still exactly one changeset (backend minor, frontend patch).
5. Coverage of src/rules: statements 98.75 % (target: at least 80 %).
6. Scope: the new commit touches one test file. No off-limits file changed.

I read the implementer's report after writing the above. Its review-round section matches what I found.
