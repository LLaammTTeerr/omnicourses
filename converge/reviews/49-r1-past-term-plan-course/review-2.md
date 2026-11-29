# Review, round 2: batch 49, R1 (a past-term plan course with no result is not counted as passed)

Worktree /home/lamter/omnicourses/.claude/worktrees/cv-build-fb, branch cvb/49-r1-past-term-plan-course, range dae01c98..df156040 (4 commits, all signed G, Conventional subjects). New since round 1: 885cdde7 (test) and df156040 (docs). The worktree was left clean.

**Verdict: approve.** The one blocking finding of round 1 (B1) is fixed, and the two new commits change nothing else.

## B1 from round 1: fixed
- 885cdde7 adds exactly the two rows asked for to "follows any attempt in the placement term or later, in progress included, as it does today" (`src/backend/src/rules/plan-issues.spec.ts`, lines 504-505):
  - `[graded('ZZA1', 4, 3, term(2025, 3)), ['ZZA1'], 4]`
  - `[ungraded('ZZA1', 4, 'in_progress', NOW), [], 8]`
- The loop asserts, for every row, no `past_term_no_attempt` flag, ZZB1's missing prerequisites, and the coverage total.
- Expected values checked against the base engine: I ran both inputs (ZZA1 in 2025-2, ZZB1 in 2026-2, NOW 2026-1) through a driver in the base tree and in a fresh `git archive` of HEAD. Both give: later fail, no flag, ZZB1 misses ZZA1, coverage 4; in progress now, no flag, nothing missing, coverage 8. Base and HEAD match.
- Mutants re-run in the fresh HEAD tree (/tmp/claude-1000/-home-lamter-omnicourses/ee2891ec-152a-4592-ad64-6ac8f4460668/scratchpad/batches/49-r1-past-term-plan-course/cmp/head2) against the HEAD spec:
  - a later attempt counts only when it passes: **now caught** (1 test fails);
  - a later attempt counts only when it is completed: **now caught** (1 fails);
  - only an attempt in the same term counts: caught (1 fails);
  - only a strictly later attempt counts: caught (2 fail);
  - any attempt ever (option a): caught (2 fail).
  - The source was restored afterwards, and all 43 tests pass again.

## The new commits, reviewed in full
- 885cdde7: two added lines in one table, synthetic ZZ data, nothing removed or loosened. The test count is unchanged (43 `it(`).
- df156040: ADR 0010 line 42, the "On" clause now reads "the four codes included (five since 29 November 2026, decision R1, issues #240 and #308)". It is accurate and names the date and the source. No code change.
- No comments, no dependency, no lockfile or migration change. Still exactly one changeset (`.changeset/49-r1-past-term-plan-course.md`).

## Verification
- `CV_OPENAPI_CHANGE=1 verify.sh <wt> omnicourse_cv_fb typecheck lint unit-be build openapi`: **RESULT: ALL PASS**. That covers lint, both typechecks, unit-be with the 80 % rules-coverage threshold, both builds, and the committed openapi.json matching what the code generates.
- I did not re-run the frontend, e2e or browser steps. The new commits touch only a backend spec and an ADR, and round 1 ran those steps on the earlier HEAD: all passed.
- Base-against-HEAD behaviour: the engine source has not changed since round 1 (`git diff adf8116c..HEAD` touches only the spec and the ADR). So the round-1 comparison of 30 cases still holds, and so does its check of the six answers.

## Non-blocking (carried over from round 1, still open)
1. The vi/en wording ("bảng điểm không có lần học nào" / "the transcript has no attempt of it") is untrue under answer 2(b) when the transcript has an earlier attempt. With an earlier pass or in-progress row, "does not count as passed" is untrue too. A person should read it. Suggested text is in review-1.md.
2. The e2e boards start at 2030 and use the real clock. They will gain flags from January 2031. Override `Clock` in those boots, as `guides.e2e-spec.ts` does.
3. `projectedTranscript` recomputes `courseRecords` (plan-issues.ts around line 320). Optional clean-up.
4. ADR 0010's evidence column still says "Each of the four codes" and "drop the four codes". That historical text is acceptable now that the "On" clause carries the note.
5. There is still no implementer `report.md` in the batch folder. So the open points (exempt counts as an attempt; the wording against 2(b); a course with an earlier pass placed again and flagged; a placed-twice course where the later copy is the one assumed passed) and the "to be read by a person" wording are listed only in review-1.md. Whoever hands this to the person should carry them over from there.
