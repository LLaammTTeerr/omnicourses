You are finishing one refactor batch in the OmniCourse repo after an independent review. The batch and its rules:

You are implementing one batch of a whole-codebase architectural convergence of the OmniCourse repo. The aim of the mission: one change to a business concept lands in one place, and people and agents can work in parallel without colliding. The batch must leave the system simpler, with behaviour unchanged.

## Where
- Worktree: /home/lamter/omnicourses/.claude/worktrees/cv-build-be (branch cvb/52-error-codes-tied is checked out; base commit 40d9defab02f0ec0ddcd4de0f78464c13c3459d1). Work only there. Never touch another worktree or /home/lamter/omnicourses itself, never switch branches, never push, never open a pull request, never post to GitHub or Discord, never write a progress file. The orchestrator integrates your commits.
- npm: the machine's npm is 9 and rewrites the lockfile. Use `npx --yes npm@11.21.1 <command>` for every npm command. node_modules is installed.

## Objective: the frontend's error codes and term months are tied to the backend's by a test
Source: an independent audit of the finished refactoring (/home/lamter/omnicourses/.claude/worktrees/converge/converge/goal-audit-final.md, section A rows 1 and 11, and the first row of section D). Read those rows first, then confirm every fact in the code as it is now.

Facts the audit reports:
- Since pull request #285 every 4xx answer carries a `code`, and the screens branch on it. `src/frontend/src/admin/errors.ts` (around lines 5 and 108 to 124) compares about twelve code strings by hand, and other frontend files may do the same (search for comparisons with `code`). `ApiErrorDto.code` is a plain string in the contract, so no test fails when the backend renames a code or the frontend mistypes one.
- `docs/analysis-and-design/architecture.md` (around line 270) says each feature names its error codes as constants; `curriculum-admin` has none.
- The term month table of ADR 0009 is written in the backend (`src/backend/src/terms/term.ts`, around lines 13 to 15) and again in the frontend (`src/frontend/src/terms.ts`, around lines 10 to 12), with no test tying the two.
- The repo already ties a frontend copy to a backend source in specs; the audit names `references.spec.ts` as the pattern. Find it and the other cross-tier specs (the frontend `api.spec.ts` files that read `openapi.json`) and use the same mechanism. Do not invent a new one.

Do:
1. Backend: every error code the admin, calendar and access modules answer is a named constant in its own feature, defined once, as the architecture document says (`curriculum-admin` gets its constants). No answer changes: same status, code and message for every request.
2. Frontend: each code a screen compares against comes from one list per feature (or one shared list where the code is shared), not from a string typed at the comparison.
3. A test that fails when a code the frontend compares against is not a code the backend can answer, built with the repo's existing cross-tier pattern. Show in your report that renaming one backend code, or mistyping one frontend code, fails it (try both, then restore).
4. The same kind of test for the term month table: the frontend's table equals the backend's.
5. No change to `src/backend/openapi.json` (an enum for `code` would be a contract change, which is not yours to make), no behaviour change, no new dependency. If the existing cross-tier pattern cannot reach the backend constants without a new mechanism, do the part that it can reach, and say exactly what is left and why.

Do not touch: `src/backend/src/rules/`, `src/backend/src/ai/`, `src/backend/src/advisor/`, anything under `src/frontend/src/dashboard/`, `AdminView.vue`, `csv-file.ts`, the template of `ImportAdmin.vue`. Nothing here is visible to a user: empty changeset.

## Boundaries
- Fixed contract: routes, DTO fields and class names, status and error codes, response bodies, database columns, existing migration files, and src/backend/openapi.json byte for byte. What the rule engine decides does not change (AGENTS.md hard rule 1).
- Tests are the safety net: never delete, skip or weaken a test or an assertion. A test may move with the code it tests; its assertions stay. New logic gets a spec that would fail if the logic were wrong; a pure move needs none.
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
- Message: a Conventional Commit subject in English (`test(api): ...`), a body of one or two sentences that says why, and as the last line the Co-Authored-By trailer that your own session's attribution reminder gives for your model (if you have none: `Co-Authored-By: Claude Fable 5.2 <noreply@anthropic.com>`).
- In the last commit add `.changeset/52-error-codes-tied.md`. Nothing here is visible to a user, so it is an empty changeset: the file holds exactly two lines, `---` and `---`.

## Result
- Write /tmp/claude-1000/-home-lamter-omnicourses/ee2891ec-152a-4592-ad64-6ac8f4460668/scratchpad/batches/52-error-codes-tied/report.md (with a shell heredoc if the Write tool refuses a path outside the worktree; if that fails too, put the content in your result): what changed and why, commit by commit; every step of the objective you left out and why; what a reviewer should look at twice; the last lines of the verify output.
- Return the structured result: status "done" only when verify printed RESULT: ALL PASS on your final commit and `git status --short` is empty.

## Now
The batch is already implemented on this branch (see `git log --oneline 40d9defab02f0ec0ddcd4de0f78464c13c3459d1..HEAD` and /tmp/claude-1000/-home-lamter-omnicourses/ee2891ec-152a-4592-ad64-6ac8f4460668/scratchpad/batches/52-error-codes-tied/report.md). An independent reviewer found the problems listed below. For each blocking finding: check it against the code; if it is right, fix it in a new commit (do not amend or rebase); if it is wrong, say why in the report with evidence. Take a non-blocking finding only when it is cheap and clearly right. Then run the full verify again, append a "Review round" section to the report, and return the structured result (commits: only the new ones).

Findings:
