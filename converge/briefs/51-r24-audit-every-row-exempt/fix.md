You are finishing one refactor batch in the OmniCourse repo after an independent review. The batch and its rules:

You are implementing one batch of a whole-codebase architectural convergence of the OmniCourse repo. The aim of the mission: one change to a business concept lands in one place, and people and agents can work in parallel without colliding. This batch is different from the refactors before it: it changes one behaviour on purpose, exactly as a person decided, and nothing else. Every other answer of the system stays as it is.

## Where
- Worktree: /home/lamter/omnicourses/.claude/worktrees/cv-build-be (branch cvb/51-r24-audit-every-row-exempt is checked out; base commit 03da1c567810d8d6c357f8e8a112b769e8823a97). Work only there. Never touch another worktree or /home/lamter/omnicourses itself, never switch branches, never push, never open a pull request, never post to GitHub or Discord, never write a progress file. The orchestrator integrates your commits.
- npm: the machine's npm is 9 and rewrites the lockfile. Use `npx --yes npm@11.21.1 <command>` for every npm command. node_modules is installed.

## Objective: the audit leaves a course out of the term load only when every row of it is exempt (answer R2.4)
Source: issue #309 (`gh issue view 309 --comments`), last comment. This branch is the pull request for rule decision R2 (#311, not merged yet): exempt courses are left out of a term's load. A human reviewer found a case that decision did not settle, and the person who decides answered it on 30 November 2026.

The question (R2.4): one course has two rows in the same term, one exempt and one not (a pass, a grade, or in progress). As first built on this branch, the audit's `termSummary` deduplicates the term's rows and leaves the course out of the load when the row the deduplication keeps is exempt. So a graded row plus an exempt row is counted, an in-progress row plus an exempt row is left out, and for a pass row plus an exempt row the order of the rows decides. The planner (`rules/plan-issues.ts`) already uses a different rule: a placed course is left out only when every transcript row of it in that term is exempt.

The answer, in the person's words: "R2.4 A". Option A read: "A course is left out of the term load only when every row of it in that term is exempt. This is the rule the planner already uses, so both screens always agree and row order stops mattering."

Build exactly this, and nothing more:
1. Engine, audit: a course is left out of a transcript term's `loadCredits` (and so of the caps check for the minimum and the maximum) only when every row of that course in that term is exempt. Otherwise the course counts once, at the credits of the row the term keeps after its deduplication, as `credits` counts it today.
2. One definition: the audit and the planner use the same predicate for "every row of this course in this term is exempt", defined once (beside `countsInTermLoad` in `rules/credit-caps.ts`, or where the planner has it now; decide by which makes the smaller diff). No second copy of the rule.
3. Unchanged: `credits`, the attempts list, `passedCredits`, averages, the cumulative figures, groups, graduation conditions, the planner's results, and every term that has no course with both an exempt row and another row.
4. Tests, synthetic data only: for the audit, a graded row plus an exempt row (counted, as before), an in-progress row plus an exempt row (now counted; it was left out), a pass row plus an exempt row in both orders (counted both times; it depended on the order), and a course with only exempt rows (left out). For each of these, a test that the audit's load and the planner's load for the same course and term agree. List every existing assertion that changes (file, test name, old value, new value).
5. Contract and docs: the description of `loadCredits` says truthfully what is left out ("a course whose every row in that term is exempt"); regenerate `openapi.json`. ADR 0013, ADR 0012 and GLOSSARY lines that this branch wrote for R2: make them say the same, with the date and source of this answer (answer R2.4, 30 November 2026, issues #240 and #309).
6. If the code shows a case this answer does not settle, keep that case as it is and list it as an open point; do not choose.

Do not add a changeset file: these commits join pull request #311, which already has `.changeset/47-r2-exempt-term-load.md`; change its sentence only if it has become untrue.

Do not touch: `src/backend/src/ai/`, `src/backend/src/advisor/`, `src/frontend/src/dashboard/`, `AdminView.vue`, `csv-file.ts`. No frontend change is expected.

Verify: the command in the Verify section below leaves out the openapi step, because this batch changes `src/backend/openapi.json` on purpose. After it passes, also run `CV_OPENAPI_CHANGE=1 /home/lamter/omnicourses/.claude/worktrees/converge/converge/tools/verify.sh /home/lamter/omnicourses/.claude/worktrees/cv-build-be omnicourse_cv_be openapi`: it must print RESULT: ALL PASS (the committed file equals what the code generates). Regenerate the contract with `npx --yes npm@11.21.1 run build -w src/backend && npx --yes npm@11.21.1 run openapi -w src/backend`; never edit `openapi.json` by hand.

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
- Before you finish: `/home/lamter/omnicourses/.claude/worktrees/converge/converge/tools/verify.sh /home/lamter/omnicourses/.claude/worktrees/cv-build-be omnicourse_cv_be typecheck lint unit-be unit-fe build e2e contract browser` must print `RESULT: ALL PASS`, and no number on its COUNTS line may be lower than the baseline it prints unless you can name the reason. It runs typecheck, lint, backend and frontend unit tests, build, e2e, the migration and lockfile diff, and the browser tests (the openapi step is run separately, see the objective) (a "-" on the COUNTS line is a suite it did not run; the orchestrator runs the rest); about 3 minutes, and it waits its turn if another run is active (allow up to 20 minutes). On failure, read the log path it prints and fix the cause; never the test.

## Commits
- Small commits, one coherent step each. Signing is configured: a plain `git commit` signs. Never pass --no-gpg-sign or change git config. If signing fails, stop and return status "blocked".
- Message: a Conventional Commit subject in English (`fix(rules): ...`), a body of one or two sentences that says why, and as the last line the Co-Authored-By trailer that your own session's attribution reminder gives for your model (if you have none: `Co-Authored-By: Claude Fable 5.2 <noreply@anthropic.com>`).
- Do not add a changeset file: these commits join pull request #311, which already has `.changeset/47-r2-exempt-term-load.md`. Change its sentence only if it has become untrue.

## Result
- Write /tmp/claude-1000/-home-lamter-omnicourses/ee2891ec-152a-4592-ad64-6ac8f4460668/scratchpad/batches/51-r24-audit-every-row-exempt/report.md (with a shell heredoc if the Write tool refuses a path outside the worktree; if that fails too, put the content in your result): what changed and why, commit by commit; every step of the objective you left out and why; what a reviewer should look at twice; the last lines of the verify output.
- Return the structured result: status "done" only when verify printed RESULT: ALL PASS on your final commit and `git status --short` is empty.

## Now
The batch is already implemented on this branch (see `git log --oneline 03da1c567810d8d6c357f8e8a112b769e8823a97..HEAD` and /tmp/claude-1000/-home-lamter-omnicourses/ee2891ec-152a-4592-ad64-6ac8f4460668/scratchpad/batches/51-r24-audit-every-row-exempt/report.md). An independent reviewer found the problems listed below. For each blocking finding: check it against the code; if it is right, fix it in a new commit (do not amend or rebase); if it is wrong, say why in the report with evidence. Take a non-blocking finding only when it is cheap and clearly right. Then run the full verify again, append a "Review round" section to the report, and return the structured result (commits: only the new ones).

Findings:
