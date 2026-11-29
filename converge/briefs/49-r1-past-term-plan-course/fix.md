You are finishing one refactor batch in the OmniCourse repo after an independent review. The batch and its rules:

You are implementing one batch of a whole-codebase architectural convergence of the OmniCourse repo. The aim of the mission: one change to a business concept lands in one place, and people and agents can work in parallel without colliding. This batch is different from the refactors before it: it changes one behaviour on purpose, exactly as a person decided, and nothing else. Every other answer of the system stays as it is.

## Where
- Worktree: /home/lamter/omnicourses/.claude/worktrees/cv-build-fb (branch cvb/49-r1-past-term-plan-course is checked out; base commit dae01c983b33040c91c6edb5e3beecafd315bd60). Work only there. Never touch another worktree or /home/lamter/omnicourses itself, never switch branches, never push, never open a pull request, never post to GitHub or Discord, never write a progress file. The orchestrator integrates your commits.
- npm: the machine's npm is 9 and rewrites the lockfile. Use `npx --yes npm@11.21.1 <command>` for every npm command. node_modules is installed.

## Objective: a past-term plan course with no result is not counted as passed (rule decision R1)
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

## Boundaries
- The decision is the only behaviour that changes. AGENTS.md hard rule 1: a language model never decides an academic rule. Where the decision, its answers and the spec do not say what the engine should answer for a case, do not choose: keep that case as it is today and list it in your report as an open point. Routes, status and error codes, database columns and existing migration files stay. `src/backend/openapi.json` changes only as the objective says, regenerated, never edited by hand.
- Tests are the safety net. An assertion that pins the old answer changes to the new answer, and you list each one in the report (file, test name, old value, new value, why the decision makes it so). No other test or assertion may be deleted, skipped or weakened. Every new branch of the rule gets a test that fails when the rule is wrong, with synthetic data only (ZZ course codes, no real student data). The rule engine keeps at least 80 % statement coverage.
- Repo rules that bite: no code comments at all, no new dependency, no lockfile change, relative imports with a .js suffix in the backend, no magic numbers, English, Conventional Commits.
- Off limits (owned by an open pull request): everything under src/backend/src/advisor/ and src/backend/src/ai/ (PR #77). If the objective needs a one-line import-path change in one of these files because a module moved, make exactly that line and list it in your result.
- The survey findings named above are leads, not truth: confirm each claim in the code before acting on it. If a claim is wrong, or a step cannot be done without breaking a boundary, do not force it: leave that step out and say so in your result.
- Keep the diff to the objective: no drive-by renames, reformatting or unrelated cleanup.
- Docs: search docs/analysis-and-design, AGENTS.md, README.md, CONTRIBUTING.md and GLOSSARY.md for names or paths you moved or removed, and correct the lines that would now be wrong (not docs/test/**, not report/**: those are dated records).

## Verify
- The machine is shared with other jobs: run every test command at low priority and with few workers, like `cd src/backend && nice -n 10 npx vitest run --maxWorkers=4 <path>` or `cd src/frontend && nice -n 10 npx vitest run --maxWorkers=4 <path>`, never the whole suite in a loop. A test that fails with "Test timed out in 5000ms" while the machine is busy is load, not your change: run that file once more before you conclude anything.
- While working, run targeted checks as above, and `npx --yes npm@11.21.1 run typecheck -w src/backend` (or `-w src/frontend`), `npx --yes npm@11.21.1 run lint`.
- Before you finish: `/home/lamter/omnicourses/.claude/worktrees/converge/converge/tools/verify.sh /home/lamter/omnicourses/.claude/worktrees/cv-build-fb omnicourse_cv_fb typecheck lint unit-be unit-fe build e2e contract browser` must print `RESULT: ALL PASS`, and no number on its COUNTS line may be lower than the baseline it prints unless you can name the reason. It runs typecheck, lint, backend and frontend unit tests, build, e2e, the migration and lockfile diff, and the browser tests (the openapi step is run separately, see the objective) (a "-" on the COUNTS line is a suite it did not run; the orchestrator runs the rest); about 3 minutes, and it waits its turn if another run is active (allow up to 20 minutes). On failure, read the log path it prints and fix the cause; never the test.

## Commits
- Small commits, one coherent step each. Signing is configured: a plain `git commit` signs. Never pass --no-gpg-sign or change git config. If signing fails, stop and return status "blocked".
- Message: a Conventional Commit subject in English (`feat(plans): ...`), a body of one or two sentences that says why, and as the last line the Co-Authored-By trailer that your own session's attribution reminder gives for your model (if you have none: `Co-Authored-By: Claude Fable 5.2 <noreply@anthropic.com>`).
- In the last commit add `.changeset/49-r1-past-term-plan-course.md`. Nothing here is visible to a user, so it is an empty changeset: the file holds exactly two lines, `---` and `---`.

## Result
- Write /tmp/claude-1000/-home-lamter-omnicourses/ee2891ec-152a-4592-ad64-6ac8f4460668/scratchpad/batches/49-r1-past-term-plan-course/report.md (with a shell heredoc if the Write tool refuses a path outside the worktree; if that fails too, put the content in your result): what changed and why, commit by commit; every step of the objective you left out and why; what a reviewer should look at twice; the last lines of the verify output.
- Return the structured result: status "done" only when verify printed RESULT: ALL PASS on your final commit and `git status --short` is empty.

## Now
The batch is already implemented on this branch (see `git log --oneline dae01c983b33040c91c6edb5e3beecafd315bd60..HEAD` and /tmp/claude-1000/-home-lamter-omnicourses/ee2891ec-152a-4592-ad64-6ac8f4460668/scratchpad/batches/49-r1-past-term-plan-course/report.md). An independent reviewer found the problems listed below. For each blocking finding: check it against the code; if it is right, fix it in a new commit (do not amend or rebase); if it is wrong, say why in the report with evidence. Take a non-blocking finding only when it is cheap and clearly right. Then run the full verify again, append a "Review round" section to the report, and return the structured result (commits: only the new ones).

Findings:
