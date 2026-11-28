You are finishing one refactor batch in the OmniCourse repo after an independent review. The batch and its rules:

You are implementing one batch of a whole-codebase architectural convergence of the OmniCourse repo. The aim of the mission: one change to a business concept lands in one place, and people and agents can work in parallel without colliding. The batch must leave the system simpler, with behaviour unchanged.

## Where
- Worktree: /home/lamter/omnicourses/.claude/worktrees/cv-build-fb (branch cvb/29-contract-limits is checked out; base commit 9a65989148420a6952cece326f010991036fcba5). Work only there. Never touch another worktree or /home/lamter/omnicourses itself, never switch branches, never push, never open a pull request, never post to GitHub or Discord, never write a progress file. The orchestrator integrates your commits.
- npm: the machine's npm is 9 and rewrites the lockfile. Use `npx --yes npm@11.21.1 <command>` for every npm command. node_modules is installed.

## Objective: the contract says what the validators enforce
Sources: issue #240 (two items the Project Lead left to the builder's recommendation on 28 November 2026) and /home/lamter/omnicourses/.claude/worktrees/converge/converge/survey/frontend-planning.md (search that file for "MAX_NAME_LENGTH": the finding about limits the frontend copies). Read both, then confirm each fact in the code. This batch changes `src/backend/openapi.json` on purpose: a description, and added limit keys. Nothing else in it may change, and no behaviour changes.

Part A, a false sentence. `src/backend/src/audit/curriculum-standing.dto.ts` (about line 26): the description of `readiness` says it is null when "the course is already passed/in progress". Read ADR 0013 (`docs/analysis-and-design/adr/0013-*.md`, the amendment of 27 November 2026) and the code and tests that compute readiness. Rewrite the description so that it says exactly what the code does for a course in progress and for one whose prerequisite is in progress. If the code and the ADR disagree, stop part A and report it; do not change the engine.

Part B, limits. The frontend keeps copies of limits the backend enforces (for example `src/frontend/src/transcript/rows.ts`: rows, credits, name length, year bounds; the onboarding and plan forms have more), and `openapi.json` carries only some of them, so a backend change to a limit passes every frontend test.
1. List every limit the student-facing frontend copies (transcript, onboarding, plans, account: search for `MAX_`, `MIN_`, `maxlength`, `:max`, `:min`) with the backend validator and constant that enforces it.
2. For each one: when a validator on that DTO field enforces that same number, state it in the field's `@ApiProperty` (`maxLength`, `minimum`, `maximum`, `maxItems`) through the same constant the validator uses, never a second literal. When no validator enforces it, leave it out and list it in the report. Do not add, remove or change any validator.
3. Regenerate the contract with `npx --yes npm@11.21.1 run build -w src/backend && npx --yes npm@11.21.1 run openapi -w src/backend`. Never edit `openapi.json` by hand. Its diff against the base must hold only the new description and added limit keys; put the diff (it is short) in the report.
4. Frontend: in the contract specs beside each API module, assert that each frontend copy equals the contract's number through the helpers of `src/frontend/src/testing/contract.ts` (`contractMaxLength`, `contractMaximum`, `contractMaxItems` exist; add a `contractMinimum` in the same style only if you need it). Keep `contract-coverage.spec.ts` passing by adding checks, not exceptions.
5. Prove it, restoring each time: change one frontend copy (name length 255 to 256) and see its spec fail; change one backend constant and see the test that compares `openapi.json` with the code fail.
6. Docs: correct any sentence in docs/analysis-and-design that states the readiness rule or one of these limits differently.

Verify: the command in the Verify section below leaves out the openapi step. After it passes, also run `CV_OPENAPI_CHANGE=1 /home/lamter/omnicourses/.claude/worktrees/converge/converge/tools/verify.sh /home/lamter/omnicourses/.claude/worktrees/cv-build-fb omnicourse_cv_fb openapi`: it must print RESULT: ALL PASS (the committed file equals what the code generates).

Off limits: `src/backend/src/ai/`, `src/backend/src/advisor/`, and the admin DTO files of `curriculum-admin/` (their error bodies change in a later pull request).

## Boundaries
- Fixed contract: routes, DTO fields and class names, status and error codes, response bodies, database columns, existing migration files, and src/backend/openapi.json byte for byte. What the rule engine decides does not change (AGENTS.md hard rule 1).
- Tests are the safety net: never delete, skip or weaken a test or an assertion. A test may move with the code it tests; its assertions stay. New logic gets a spec that would fail if the logic were wrong; a pure move needs none.
- Repo rules that bite: no code comments at all, no new dependency, no lockfile change, relative imports with a .js suffix in the backend, no magic numbers, English, Conventional Commits.
- Off limits (owned by open pull requests): src/backend/src/curriculum-admin/csv-import.service.ts and its spec, src/backend/test/curriculum-admin-import.e2e-spec.ts, docs/analysis-and-design/adr/0011-curriculum-administration.md, docs/test/test-cases-b2.md (PR #166); everything under src/backend/src/advisor/ and src/backend/src/ai/ (PR #77). If the objective needs a one-line import-path change in one of these files because a module moved, make exactly that line and list it in your result.
- The survey findings named above are leads, not truth: confirm each claim in the code before acting on it. If a claim is wrong, or a step cannot be done without breaking a boundary, do not force it: leave that step out and say so in your result.
- Keep the diff to the objective: no drive-by renames, reformatting or unrelated cleanup.
- Docs: search docs/analysis-and-design, AGENTS.md, README.md, CONTRIBUTING.md and GLOSSARY.md for names or paths you moved or removed, and correct the lines that would now be wrong (not docs/test/**, not report/**: those are dated records).

## Verify
- The machine is shared with other jobs: run every test command at low priority and with few workers, like `cd src/backend && nice -n 10 npx vitest run --maxWorkers=4 <path>` or `cd src/frontend && nice -n 10 npx vitest run --maxWorkers=4 <path>`, never the whole suite in a loop. A test that fails with "Test timed out in 5000ms" while the machine is busy is load, not your change: run that file once more before you conclude anything.
- While working, run targeted checks as above, and `npx --yes npm@11.21.1 run typecheck -w src/backend` (or `-w src/frontend`), `npx --yes npm@11.21.1 run lint`.
- Before you finish: `/home/lamter/omnicourses/.claude/worktrees/converge/converge/tools/verify.sh /home/lamter/omnicourses/.claude/worktrees/cv-build-fb omnicourse_cv_fb typecheck lint unit-be unit-fe build e2e contract browser` must print `RESULT: ALL PASS`, and no number on its COUNTS line may be lower than the baseline it prints unless you can name the reason. It runs typecheck, lint, backend and frontend unit tests, build, e2e, the migration and lockfile diff, and the browser tests (the openapi step is run separately, see the objective) (a "-" on the COUNTS line is a suite it did not run; the orchestrator runs the rest); about 3 minutes, and it waits its turn if another run is active (allow up to 20 minutes). On failure, read the log path it prints and fix the cause; never the test.

## Commits
- Small commits, one coherent step each. Signing is configured: a plain `git commit` signs. Never pass --no-gpg-sign or change git config. If signing fails, stop and return status "blocked".
- Message: a Conventional Commit subject in English (`refactor(api): ...`), a body of one or two sentences that says why, and as the last line the Co-Authored-By trailer that your own session's attribution reminder gives for your model (if you have none: `Co-Authored-By: Claude Fable 5.2 <noreply@anthropic.com>`).
- In the last commit add `.changeset/29-contract-limits.md`. Nothing here is visible to a user, so it is an empty changeset: the file holds exactly two lines, `---` and `---`.

## Result
- Write /tmp/claude-1000/-home-lamter-omnicourses/ee2891ec-152a-4592-ad64-6ac8f4460668/scratchpad/batches/29-contract-limits/report.md (with a shell heredoc if the Write tool refuses a path outside the worktree; if that fails too, put the content in your result): what changed and why, commit by commit; every step of the objective you left out and why; what a reviewer should look at twice; the last lines of the verify output.
- Return the structured result: status "done" only when verify printed RESULT: ALL PASS on your final commit and `git status --short` is empty.

## Now
The batch is already implemented on this branch (see `git log --oneline 9a65989148420a6952cece326f010991036fcba5..HEAD` and /tmp/claude-1000/-home-lamter-omnicourses/ee2891ec-152a-4592-ad64-6ac8f4460668/scratchpad/batches/29-contract-limits/report.md). An independent reviewer found the problems listed below. For each blocking finding: check it against the code; if it is right, fix it in a new commit (do not amend or rebase); if it is wrong, say why in the report with evidence. Take a non-blocking finding only when it is cheap and clearly right. Then run the full verify again, append a "Review round" section to the report, and return the structured result (commits: only the new ones).

Findings:
