You are the independent reviewer of one batch in the OmniCourse repo that changes an academic rule on purpose, exactly as a person decided. You did not write it. Find what is wrong with it before a human reads it. Default to doubt. Two things must both hold: the new behaviour is exactly the decision and its answers, no more and no less; and every other answer of the system is unchanged. AGENTS.md hard rule 1: a language model never decides an academic rule, so any place where the implementer chose something the decision does not say is a blocking finding.

## Where
- Worktree /home/lamter/omnicourses/.claude/worktrees/cv-build-fb, branch cvb/49-r1-past-term-plan-course. The batch is `git diff dae01c983b33040c91c6edb5e3beecafd315bd60..HEAD` (commits: `git log --oneline dae01c983b33040c91c6edb5e3beecafd315bd60..HEAD`).
- READ-ONLY: do not edit, stage, commit, push or post anything. You may run targeted tests, typecheck and lint, and `node /home/lamter/omnicourses/.claude/worktrees/converge/converge/tools/depgraph.mjs <src dir>`. Do not open /tmp/claude-1000/-home-lamter-omnicourses/ee2891ec-152a-4592-ad64-6ac8f4460668/scratchpad/batches/49-r1-past-term-plan-course/report.md until you have written down your own findings; then read it only to check the implementer's stated omissions.

## What the batch was asked to do: a past-term plan course with no result is not counted as passed (rule decision R1)
Source: issue #308 (`gh issue view 308 --comments`). A person decided this academic rule on 29 November 2026 and answered the spec's open points the same day. The spec and the answers are copied below. The spec's file and line numbers come from an older commit of `main`; this branch is several layers above it (the two layers directly below are the rule decisions R2 and R3, and R2 changed `rules/plan-issues.ts`: a placed course whose every transcript row in that term is exempt is left out of the plan term's load), so confirm every fact in the code as it is now.

=== The spec ===
# R1: a course placed in a past plan term with no transcript attempt

## 1. Decision
"R1: B" (Dũng for the Project Lead, 29 Nov 2026, #240). Take a course placed in a plan term that is over, where the transcript has no attempt of it. That course no longer counts as passed, for prerequisites or for coverage, and the plan warns on that tile. The 27 Nov decision stays: a course in progress, or placed in the current or a later term, is still assumed passed.

## 2. Today
Backend paths under `src/backend/src/`.
- **"Over" is not known.** `PlanCheckInput` (`rules/plan-issues.ts:24-30`) carries no date or current term. ADR 0017:30 bars the calendar table. What exists is `currentTerm(vietnamDay)` (`terms/term.ts:17`, ADR 0009 months: September, January, June), `vietnamDate` and the injectable `Clock` (`config/`). The planner's "Taken" row uses the same test (`src/frontend/src/plans/present.ts:111`).
- **Prerequisites.** Every placement enters `plannedEarlier` (`plan-issues.ts:79`). `passedOrAssumedBefore` (`rules/prerequisites.ts:27-30`) counts it unless the transcript has a completed attempt in or after its term.
- **Coverage.** `projectedTranscript` (`plan-issues.ts:293-298`) adds a `pass` row for every placement not already in the transcript for that term.
- **Issue types.** 14 `PLAN_ISSUE_CODES`; kinds `violation | flag | unknown` (`rules/types.ts:222-240`). Contract enums: `PlanIssueDto.code`, `SharedPlanIssueDto.code`, `SharedPlanDto.issueCodesNotShown`. The frontend gives each code a vi and en label and sentence (`src/frontend/src/plans/messages.ts:338,374,541,577`); the shared view reuses them.
- **Example.** Suppose ZZB1 needs ZZA1, both 4 credits (`zzCurriculum`). The current term is 2026-1. The plan places ZZA1 in 2025-2 and ZZB1 in 2026-2, and the transcript has no ZZA1. ZZA1 gets no issue and ZZB1 no prerequisite issue. Coverage counts 8 credits.

## 3. Change
An *unrecorded past placement* is a course tile with `compareTerms(term, currentTerm) < 0` (open point 5, least-change option) and no transcript attempt (open point 2).
- `PlanCheckInput` gains `currentTerm: Term`. `RulesService` injects `Clock` and passes `currentTerm(vietnamDate(clock.now()))`. The engine stays pure (ADR 0015).
- `plan-issues.ts` gets `isUnrecordedPast(...)`, used in three places:
  - `checkPlan:79` keeps the tile out of `plannedEarlier`. `passedOrAssumedBefore` does not change.
  - `projectedTranscript:296` adds no `pass` row.
  - `courseIssues` adds the issue.
- New code `past_term_no_attempt`. Its kind and citation are open points 1 and 6.
- Add the code to `TRANSCRIPT_ISSUE_CODES` (`sharing/shared-plan.ts:20`). A share hiding the transcript checks with none (`sharing.service.ts:102`), flagging every past tile.
- **Follows.** Courses needing it get `prerequisite_not_met`. It can also appear in `requirement_not_covered.missingCourseCodes`.
- **Unchanged:** loads, caps, current and later terms, in-progress rows, slots, the audit.
- **Example after.** `past_term_no_attempt` on ZZA1, `prerequisite_not_met` on ZZB1, coverage 4 credits.

## 4. Contract and screens
- **`openapi.json`.** The new value goes into three enums, and the `plans/plan-issues.dto.ts:24` description gets one more clause. Regenerate the file.
- **Frontend.** Add the value to `PLAN_ISSUE_CODES` in `src/frontend/src/plans/api.ts`.
- **Screens.** The planner's issue panel and status strip (`PlanEditorView.vue`), and `SharedPlanView.vue`.
- **Wording, to be read by a person.** vi: "Học kỳ đã qua, chưa có kết quả" / "${code} xếp ở học kỳ đã qua nhưng bảng điểm không có lần học nào, nên không được tính là đã đạt." en: "Past term, no result" / "${code} is placed in a term that is over, but the transcript has no attempt of it, so it does not count as passed."

## 5. Tests
**Must change:**
- `rules/plan-issues.spec.ts`: the `check` helper and the `projectedTranscript` calls take `currentTerm`, defaulting to 2024-1. No fixture is earlier, so no assertion changes. Lines 97, 315-327 and 383 keep pinning terms that are not over.
- `rules/rules.service.spec.ts`: add a fake `Clock`, since its 2026-1 board becomes past in January. Add the code to `TRANSCRIPT_CODES` (`:92`).
- Withheld-code lists: `sharing/shared-plan.spec.ts:63,105`, `sharing/sharing.service.spec.ts:106`, `test/plan-sharing.e2e-spec.ts:243,269`, the frontend fixtures `SharedPlanView.spec.ts:92` and `SharedPlan.browser.spec.ts:46`.
- Contract specs: `src/frontend/src/plans/api.spec.ts:116` and `sharing/api.spec.ts:138-139`.

**New:** a placement before, equal to and after `currentTerm`; an attempt in the placement's term (pass, fail, in progress); an earlier fail only (open point 2); an in-progress row in a past term (open point 3); a prerequisite chain through the dropped course; a past slot, unchanged; the worked example; shared views with checks on and off; frontend wording in both languages.

Rule-engine coverage stays at or above 80 %.

## 6. Docs
- **ADR 0013:** rows 79, 81 and 85.
- **ADR 0014:42:** a past placement counts only with a transcript attempt.
- **ADR 0010:42, `design-differences.md:80`, `UC-09-share-or-export-a-plan.md:132`:** four withheld codes become five.
- **`class-model.md:794`:** "fourteen" becomes fifteen.
- **`docs/test/test-cases-b2.md:589`:** add the code. Its 2026-1 plan turns past in January.

## 7. Open points for a person
1. **Kind.** `flag` (not counted as invalid), `violation` (counted) or `unknown`. **`flag` changes least** and is the closest to "warning": GLOSSARY lists "warning" under _Avoid_ for "Violation".
2. **"No attempt".** (a) None anywhere. (b) None in or after the placement's term, which also catches an unrecorded retake after a fail. **(a) changes least.**
3. **An in-progress row in a term that is over.** Keep assuming it passes, or treat it like R1. **Keeping changes least.**
4. **A slot in a past term.** Keep counting it? **Keeping changes least.**
5. **When a term is "over".** (a) ADR 0009 months via `currentTerm`. (b) Later, with a grace period for late grades. **(a) changes least.**
6. **Citation and wording.** Dũng cited Điều 11.4, which would be a new `CITATIONS.passingGrade`. The text is in section 4.

## 8. Size and risk
About 20 files and 300 lines, mostly tests and docs. The engine logic is about 30 lines.

Risks:
- If "over" starts too early (January, before grades are posted), a student sees false warnings and lower coverage.
- If the code is missing from `TRANSCRIPT_ISSUE_CODES`, readers of a share that hides the transcript see a warning on every past tile.

=== The person's answers to the open points (issue #308, comment of 29 November) ===
Open points answered by Dũng, 29 November 2026 (his thread, 10:15 UTC), in his words: "defaults, but R1.2 (b), R2.1 B, R2.2 both caps, R2.3 exclude". For this issue that means:

1. **Kind:** `flag` (default).
2. **"No attempt":** **(b)**, no attempt in or after the placement's term. So a course that failed earlier and is placed again in a past term with no new result is also caught.
3. **An in-progress row in a term that is over:** keep assuming it passes (default).
4. **A slot in a past term:** keep counting it (default).
5. **When a term is "over":** the ADR 0009 months through `currentTerm` (default).
6. **Citation and wording:** Điều 11.4 and the wording proposed in the spec (default). The reviewer reads the Vietnamese text.

Ready to build.
=== End ===

Build exactly this, and nothing more:
1. The engine learns the current term from outside: the plan check's input gains the current term, worked out by the service from the injectable clock with the existing `currentTerm` and Vietnam-date helpers (ADR 0009 months; answer 5). The engine itself stays pure: no clock inside `rules/`.
2. An unrecorded past placement is a course placed in a plan term that is before the current term, for which the transcript has no attempt of that course in the placement's term or in any later term (answer 2, option b). Such a placement is no longer assumed passed: it does not satisfy a prerequisite of a later placement, and it adds no pass to the projected transcript used for coverage. What the transcript itself records (a pass in an earlier term, for example) keeps counting exactly as today.
3. It gets a new plan issue with the code `past_term_no_attempt`, kind `flag` (answer 1), citing Điều 11.4 (answer 6).
4. Unchanged (answers 3 and 4 and the decision of 27 November): a placement in the current term or a later one is still assumed passed; a course with an in-progress transcript row in a term that is over is still assumed passed; a slot in a past term still counts; term loads and caps; the audit.
5. Sharing: the new code joins the codes that are withheld when a share hides the transcript checks, everywhere those are listed.
6. Contract: the new value joins the three issue-code enums; regenerate `openapi.json`. Frontend: the code list in `src/frontend/src/plans/api.ts`, and a label and a sentence in Vietnamese and English as the spec proposes; list the wording in your report as "to be read by a person". The planner and the shared view show it the way they show other flags; no layout change.
7. Tests: the ones the spec lists, changed and new, with synthetic data only. A test that depends on today's date must use a fixed clock.
8. Docs: the ADR and doc lines the spec names, each with the date and the source (decision R1, issues #240 and #308).
9. If the code shows a case the decision and its answers do not settle, keep that case as it is today and list it in your report as an open point; do not choose.

This is visible to students and changes the contract: a real changeset, `"@omnicourse/backend": minor` and `"@omnicourse/frontend": minor`, with one or two plain sentences (see a merged non-empty file under `.changeset/` in `git log` for the format).

Do not touch: `src/backend/src/ai/`, `src/backend/src/advisor/` (if a file there builds the plan check's input and stops compiling, make exactly the one-line change that passes the current term through, and list it), `src/frontend/src/dashboard/`, `AdminView.vue`, `csv-file.ts`.

Verify: the command in the Verify section below leaves out the openapi step, because this batch changes `src/backend/openapi.json` on purpose. After it passes, also run `CV_OPENAPI_CHANGE=1 /home/lamter/omnicourses/.claude/worktrees/converge/converge/tools/verify.sh /home/lamter/omnicourses/.claude/worktrees/cv-build-fb omnicourse_cv_fb openapi`: it must print RESULT: ALL PASS (the committed file equals what the code generates). Regenerate the contract with `npx --yes npm@11.21.1 run build -w src/backend && npx --yes npm@11.21.1 run openapi -w src/backend`; never edit `openapi.json` by hand.

## Boundaries it had to keep
- The decision is the only behaviour that changes. AGENTS.md hard rule 1: a language model never decides an academic rule. Where the decision, its answers and the spec do not say what the engine should answer for a case, do not choose: keep that case as it is today and list it in your report as an open point. Routes, status and error codes, database columns and existing migration files stay. `src/backend/openapi.json` changes only as the objective says, regenerated, never edited by hand.
- Tests are the safety net. An assertion that pins the old answer changes to the new answer, and you list each one in the report (file, test name, old value, new value, why the decision makes it so). No other test or assertion may be deleted, skipped or weakened. Every new branch of the rule gets a test that fails when the rule is wrong, with synthetic data only (ZZ course codes, no real student data). The rule engine keeps at least 80 % statement coverage.
- Repo rules that bite: no code comments at all, no new dependency, no lockfile change, relative imports with a .js suffix in the backend, no magic numbers, English, Conventional Commits.
- Off limits (owned by an open pull request): everything under src/backend/src/advisor/ and src/backend/src/ai/ (PR #77). If the objective needs a one-line import-path change in one of these files because a module moved, make exactly that line and list it in your result.

## Check, in this order, and record what you checked
1. Behaviour: read every changed line of the rule engine against the decision and its answers. Then prove it by running: build a set of synthetic inputs (the cases the objective names, the edge cases you can think of, and ordinary cases the decision should not touch) and run them through the engine at the base commit and at HEAD (extract the base with `git archive` or `git show` into a temporary folder outside the worktree; leave the worktree clean). Every difference between the two outputs must be one the decision asks for; name each difference and the sentence of the decision that covers it. Name any difference it does not cover, and any case where the engine now answers something the decision does not say.
2. Contract: `git diff dae01c983b33040c91c6edb5e3beecafd315bd60..HEAD -- src/backend/openapi.json src/backend/src/database/migrations package-lock.json` shows nothing it should not; no route, DTO field or class name, status or error code changed.
3. Tests: `git diff dae01c983b33040c91c6edb5e3beecafd315bd60..HEAD --stat -- '*.spec.ts' '*.e2e-spec.ts' '*.test.mjs'`. For each changed or deleted test file, confirm that each changed assertion is one the decision forces (old value, new value, why), and that no other `it(`, `test(` or `expect(` was lost or loosened. New logic has a test that fails when the logic is wrong (try to think of the mutation that would slip through).
4. Completeness: search src/, test/, scripts/, deploy/, .github/, docs/analysis-and-design, AGENTS.md, README.md for every name, path and import the batch retired. Nothing still points at them; the old and the new implementation do not coexist.
5. Structure: is the system simpler, or was the complexity only moved? Any new cross-folder import or cycle (compare the import graph with the base)? A wrapper, flag or parameter that only one caller understands? A smaller change that gets the same result?
6. Repo rules: no comments, no new dependency, .js import suffixes in the backend, names that say what things are, no magic numbers; `git log --format='%h %G? %s' dae01c983b33040c91c6edb5e3beecafd315bd60..HEAD` shows G for every commit and Conventional subjects; exactly one new file under .changeset/.
7. Scope: nothing outside the objective, nothing in the off-limits files beyond a listed one-line import change.
8. The six answers, one by one, each shown by your base-against-HEAD run with a fixed current term: (1) the issue's kind is `flag`; (2) "no attempt" is option (b): a placement in a past term with only an earlier fail is flagged, and one with an attempt of any result in the placement's term or later is not; (3) an in-progress row in a term that is over behaves as at the base; (4) a past slot behaves as at the base; (5) "over" means before the term `currentTerm` gives for the Vietnam date, and a placement in the current term is not flagged; (6) the citation is Điều 11.4.
9. Consequences: a later course that needs the dropped one gets `prerequisite_not_met`; coverage no longer counts the dropped course; nothing else moves. Check a prerequisite chain, a course the transcript passed in an earlier term and that is placed again in a past term, and a plan with no past term at all (identical to the base).
10. The engine stays pure: no clock or date call inside `src/backend/src/rules/`. Every test that depends on the date uses a fixed clock; none can start failing next January.
11. Sharing: with transcript checks hidden, the new code is withheld and counted in `issueCodesNotShown`; with them shown, it appears.
12. Contract: `git diff dae01c983b33040c91c6edb5e3beecafd315bd60..HEAD -- src/backend/openapi.json` adds one enum value in three places and a description clause; nothing is removed. Run `CV_OPENAPI_CHANGE=1 /home/lamter/omnicourses/.claude/worktrees/converge/converge/tools/verify.sh /home/lamter/omnicourses/.claude/worktrees/cv-build-fb omnicourse_cv_fb openapi`.
13. The wording (vi and en) says what the engine does, no more. The docs name the decision's date and source. The changeset is real. Rule-engine statement coverage is at least 80 %.

Blocking: wrong or changed behaviour, a broken boundary, a lost or weakened test, an incomplete migration, a repo-rule violation, or a clearly simpler design that removes real complexity. Non-blocking: naming, wording, optional polish. Each finding: file, line, the problem, the concrete fix.

Write the review to /tmp/claude-1000/-home-lamter-omnicourses/ee2891ec-152a-4592-ad64-6ac8f4460668/scratchpad/batches/49-r1-past-term-plan-course/review-ROUND.md (ROUND is the round number you are told, 1 if none) and return the structured verdict.