# Review, round 1: batch 49, R1 (a past-term plan course with no result is not counted as passed)

Worktree /home/lamter/omnicourses/.claude/worktrees/cv-build-fb, branch cvb/49-r1-past-term-plan-course, range dae01c98..adf8116c (2 commits, both signed G, Conventional subjects). The worktree was left clean.

**Verdict: changes requested, for one test gap.** The engine does exactly what the decision and its six answers say, and every other answer I tested matches the base. But answer 2(b) ("or later") is only partly pinned by tests: a mutation I ran slips through (B1). The non-blocking points are mostly for the person who reads the wording.

## What I ran
- Base against HEAD: `git archive` of `src/backend/src` at the base and at HEAD into the scratchpad. I put the same driver spec into each tree and ran it with the worktree's vitest. It covers 30 synthetic ZZ cases with currentTerm 2026-1, compared issue by issue, plus loads and coverage. Driver: /tmp/claude-1000/-home-lamter-omnicourses/ee2891ec-152a-4592-ad64-6ac8f4460668/scratchpad/batches/49-r1-past-term-plan-course/cmp/base/src/backend/src/rules/cmp.spec.ts. Outputs: /tmp/claude-1000/-home-lamter-omnicourses/ee2891ec-152a-4592-ad64-6ac8f4460668/scratchpad/batches/49-r1-past-term-plan-course/cmp/base.json and /tmp/claude-1000/-home-lamter-omnicourses/ee2891ec-152a-4592-ad64-6ac8f4460668/scratchpad/batches/49-r1-past-term-plan-course/cmp/head.json.
- `CV_OPENAPI_CHANGE=1 verify.sh <wt> omnicourse_cv_fb typecheck lint unit-be unit-fe build e2e openapi contract`: **RESULT: ALL PASS** (unit-be 1345, unit-fe 1467, e2e 383). The `browser` step: **ALL PASS** (76). The openapi step (against HEAD) passed, so the committed file equals what the code generates. unit-be runs with the `src/rules/**` statements threshold of 80 %, and it passed.
- `depgraph.mjs` on the base and on HEAD: no new folder or file cycle. The one new folder edge is `rules -> config` (`rules.service.ts -> config/clock.ts`, `config/time.ts`), listed in `scripts/layers.mjs`.
- I searched the added lines for comments and found none. No dependency, lockfile or migration changes. Exactly one new changeset, both packages minor.
- **There is no `report.md`** at /tmp/claude-1000/-home-lamter-omnicourses/ee2891ec-152a-4592-ad64-6ac8f4460668/scratchpad/batches/49-r1-past-term-plan-course/report.md. Both `implement.md` (line 126) and `fix.md` (line 128) tell the implementer to write it there, and batch 48's folder has one. So nobody has checked the implementer's own list of open points, changed assertions and "to be read by a person" wording. Section "Open points" below lists them myself.

## 1. Behaviour, base against HEAD (currentTerm 2026-1, ZZB1 needs ZZA1, ZZC1 needs ZZB1)
Identical at base and HEAD (the decision leaves these unchanged):
- placement equal to or after the current term (2026-1, 2026-2): answer 5, the 27 Nov decision;
- an attempt in the placement's term: pass, fail, in progress, exempt (answer 2b);
- an attempt in a later term: a fail, a pass, or in progress in the current term (answer 2b);
- an in-progress row in a term that is over, with no placement: answer 3;
- a slot in a past term: answer 4;
- a plan with no past term (two variants), a fully recorded all-past plan, an empty plan.

Differences, each one the decision asks for:
- worked example (ZZA1 in 2025-2, ZZB1 in 2026-2, no transcript): `past_term_no_attempt` on ZZA1, `prerequisite_not_met` on ZZB1 (missing ZZA1), coverage 8 → 4, loads unchanged. This is the spec's "Example after".
- placement in 2025-3, the term just before 2026-1: flagged. Answer 5: "over" means before currentTerm.
- an earlier fail only (2024-3), placed in 2025-2: flagged, the prerequisite is dropped, coverage 8 → 4. Answer 2(b).
- an earlier pass (2024-3) or an earlier in-progress row (2025-1), placed again in 2025-2: flagged, but the prerequisite is still met and coverage is the same. Answer 2(b), and objective item 2 ("what the transcript itself records keeps counting"). For the in-progress row, answer 3.
- chain ZZA1 2025-1, ZZB1 2025-2, ZZC1 2026-2: with no transcript, both are flagged, ZZB1 misses ZZA1, ZZC1 misses ZZB1, coverage 12 → 4. With ZZA1 passed in 2025-1, only ZZB1 is flagged and ZZC1 misses ZZB1. The "Follows" clause of the spec.
- a course placed twice, past and unrecorded, then later: the past copy is flagged, and the later copy is now the one assumed passed. A dependent placed between the two now gets `prerequisite_not_met`. This follows from "no longer counts as passed".
- a past placement that is not in the curriculum, or has unknown credits: only the flag is added.
- an exempt sitting (R2) next to an unrecorded course in the same past term: the exempt course is not flagged, and the other course is flagged and dropped from coverage. Loads are unchanged (R2 and "loads unchanged").
Loads (`terms`) were identical in every case. No difference falls outside the decision.

## 2–3. Contract and tests
- `openapi.json`: one enum value added in three places (`PlanIssueDto.code`, `SharedPlanDto.issueCodesNotShown`, `SharedPlanIssueDto.code`) and one description clause. Nothing removed. No route, DTO field, status or error code changed.
- Every removed spec line is a forced update: four → five withheld codes in shared-plan, sharing.service, the e2e test and two frontend fixtures; `currentTerm` added to the checkPlan and projectedTranscript calls; the RulesService constructor gains the Clock. No `it(` or `expect(` was lost or loosened. `plans/api.spec.ts` and `sharing/api.spec.ts` read the enums from the contract, so they needed no edit.
- Mutations, run in the scratch HEAD tree against the implementer's `plan-issues.spec.ts`. Caught: `>= 0` → `> 0` in `attemptedFrom` (2 tests fail); `< 0` → `<= 0` in `isUnrecordedPast` (2 fail); removing the projectedTranscript skip (4 fail); removing the plannedEarlier guard (4 fail); "any attempt ever" in place of (b) (2 fail). Read but not run: the kind or citation (the full-object assertion pins both); UTC in place of the Vietnam date (the 16:59Z / 17:00Z clock test in `rules.service.spec.ts`, which passed in the real verify run). **Survived: a later-term attempt counts only when it passes, and a later-term attempt counts only when it is completed. 44 of 44 tests still pass with either (B1).**

## 4–7. Completeness, structure, repo rules, scope
- Nothing was retired. `PLAN_ISSUE_CODES` (backend and frontend), `TRANSCRIPT_ISSUE_CODES`, the messages (a typed Record, so the compiler forces completeness) and the docs the spec names are all updated.
- The engine logic is two small helpers used in the three places the spec names. `passedOrAssumedBefore` is unchanged.
- Nothing under `ai/`, `advisor/`, `dashboard/`, `AdminView.vue` or `csv-file.ts` was touched. No other caller of `checkPlan` exists.

## 8. The six answers
1. kind `flag`: the full-object assertion, and every flagged issue in my run is `flag`. Holds.
2. option (b): an earlier fail only is flagged. Any attempt in the placement's term or later (pass, fail, in progress, exempt) is not flagged. Holds.
3. an in-progress row in a term that is over: identical to the base. Holds.
4. a past slot: identical to the base. Holds.
5. "over" is `compareTerms(term, currentTerm(vietnamDate(clock.now()))) < 0`. 2025-3 is flagged, 2026-1 is not. The day boundary is Vietnam time (RulesService test). Holds.
6. the citation is `QĐ 1175/QĐ-KHTN Điều 11.4` (`CITATIONS.passingGrade`). Holds.

## 9–13. Consequences, purity, sharing, wording, docs
- The prerequisite chain, an earlier pass placed again, and a plan with no past term all behave as section 1 shows.
- Literal mismatch with the brief, recorded but not blocking: check 10 says "no clock or date call inside `src/backend/src/rules/`", and `rules/rules.service.ts` calls `this.clock.now()` and `vietnamDate`. The spec approved by the person names `RulesService` as where the Clock is injected, and objective item 1 asks for "the service", so the implementer followed the spec.
- The pure engine files under `src/backend/src/rules/` get `currentTerm` from their input and call no clock or date. The clock is read only in `RulesService`, which the spec names ("`RulesService` injects `Clock`"). `rules.service.spec.ts` uses a fixed clock (default 29 Nov 2026), and the engine specs use fixed terms.
- Sharing: with the checks off, the code is in `issueCodesNotShown` and withheld. The past board's report (`ZZB1, ZZC1, ZZGONE, ZZT1, ZZA2` flagged) gives the reader exactly the issues and terms a not-over board gives. With the checks on, the flags show.
- The docs name the date and the source (decision R1, #240, #308) in ADR 0013 (three rows), ADR 0014, ADR 0010, design-differences, UC-09, class-model and test-cases-b2. The changeset is real.

## Blocking
**B1. Answer 2(b) "or later" is only partly pinned by tests.** Where: `src/backend/src/rules/plan-issues.spec.ts`, test "follows any attempt in the placement term or later, in progress included, as it does today" (the `attempts` table, near line 495).
- The only later-term row in the table is a pass (`graded('ZZA1', 4, 8, term(2025, 3))`).
- I changed `attemptedFrom` so that a later attempt counts only when it passes, or only when it is completed. Both mutants pass all 44 tests of `plan-issues.spec.ts`.
- Each mutant would wrongly flag a course placed in a past term that the student later failed or is now taking, and drop it from prerequisites and coverage. Answer 2(b) says that case is not flagged. My base-against-HEAD run shows HEAD is correct today (failLater and ipLaterCurrent are identical to the base); only the safety net is missing. The brief requires that every new branch of the rule has a test that fails when the rule is wrong.
- Fix: add two rows to that table, with placement ZZA1 in 2025-2, ZZB1 in 2026-2 and NOW 2026-1. Expected values, worked out from the base:
  - `[graded('ZZA1', 4, 3, term(2025, 3)), ['ZZA1'], 4]`: a later fail, no flag. ZZB1 misses ZZA1 because the transcript decides. Coverage 4.
  - `[ungraded('ZZA1', 4, 'in_progress', NOW), [], 8]`: in progress in the current term, no flag, assumed passed. Coverage 8.

## Non-blocking (for the person who reads the wording; no code change unless they ask)
1. **The wording does not match answer 2(b) in every case.** Where: `src/frontend/src/plans/messages.ts` lines 383 and 588. The engine message's last clause in `src/backend/src/rules/plan-issues.ts` (`pastTermNoAttempt`) has the second half of the problem.
   - The vi and en sentences say the transcript has *no attempt at all* ("bảng điểm không có lần học nào" / "the transcript has no attempt of it"). Under (b), the engine also flags a course whose transcript has an earlier attempt: a fail, or even a pass or an in-progress row before the placement's term. For those students the sentence is untrue.
   - With an earlier pass or in-progress row, "so it does not count as passed" is untrue too: the engine still counts the course through the transcript, and the tile also shows `already_passed` or `already_in_progress`.
   - The implementer used the spec's text, which the person approved (answer 6), so it was right not to change it. Suggested fix, for the person to decide: vi "${code} xếp ở học kỳ đã qua nhưng bảng điểm không có lần học nào từ học kỳ đó trở đi, nên lần xếp này không được tính là đã đạt." / en "${code} is placed in a term that is over, but the transcript has no attempt of it in that term or later, so this placement does not count as passed." Then align the engine message the same way.
2. **The e2e tests now depend on the real clock, so objective 7 is not met to the letter.** I searched all of `src/backend/test/` (including `support/`), `scripts/`, `deploy/` and `.github/`. Every e2e board that reads issues starts at 2030 or later. No real-clock test has a board at or before 2026-1, so nothing fails in January 2027. The affected files (`test/plan-issues.e2e-spec.ts`, `test/plan-sharing.e2e-spec.ts`, `test/plans.e2e-spec.ts`). Their boards start at 2030-1 with the real Clock, so from January 2031 they gain `past_term_no_attempt` flags and some exact-list assertions will fail. This is not next January, so it does not break the brief's rule. Fix, here or as a follow-up: override `Clock` in those boots, as `guides.e2e-spec.ts` does.
3. **`projectedTranscript` builds its own records** (`src/backend/src/rules/plan-issues.ts:320`). It recomputes `courseRecords(input.transcript)`, which `checkPlan` already holds in `plan.records`, and builds an ad hoc `recorded` object to satisfy `isUnrecordedPast`'s Pick type. It is cheap and correct; a later clean-up could pass the records in.
4. **ADR 0010 is half updated** (`docs/analysis-and-design/adr/0010-public-pages-and-guide-content.md:42`). The amended row still says "On: … the four codes included" and, in its evidence, "Each of the four codes" and "drop the four codes". Fix: add the same "(five since 29 November 2026, decision R1)" note, or leave the historical text as it is. A grep for "four codes", "four transcript", "fourteen" and "bốn" across `docs`, `README.md`, `GLOSSARY.md` and `src` found no other stale count; the frontend Share copy has none.
5. **What counts as an "attempt" should be named for the person.** `attemptedFrom` counts any transcript row of the course in or after the placement's term, `exempt` included, like `CourseRecord.attempts` everywhere else. With an exempt row the answer is the same as today (no flag, counted as passed), so it is the least-change reading. The decision does not say it in words.

## Open points that the missing report should have listed (AGENTS.md hard rule 1)
- `exempt` counts as an attempt, so it clears the flag. This is the same as today; the decision does not say it in words.
- The wording does not match answer 2(b) when there is an earlier attempt (non-blocking 1).
- A course with an earlier pass or in-progress row, placed again in a past term, is flagged "does not count as passed" while the engine still counts it through the transcript. The tile also shows `already_passed` or `already_in_progress`.
- A course placed twice, with an unrecorded past copy: the later copy becomes the one assumed passed. This follows from the decision; the person may want to know.
