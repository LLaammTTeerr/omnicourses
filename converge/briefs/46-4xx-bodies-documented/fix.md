You are finishing one refactor batch in the OmniCourse repo after an independent review. The batch and its rules:

You are implementing one batch of a whole-codebase architectural convergence of the OmniCourse repo. The aim of the mission: one change to a business concept lands in one place, and people and agents can work in parallel without colliding. The batch must leave the system simpler, with behaviour unchanged.

## Where
- Worktree: /home/lamter/omnicourses/.claude/worktrees/cv-build-be (branch cvb/46-4xx-bodies-documented is checked out; base commit ff87baca8bb7a68dc09b1ca56243d286f9508e10). Work only there. Never touch another worktree or /home/lamter/omnicourses itself, never switch branches, never push, never open a pull request, never post to GitHub or Discord, never write a progress file. The orchestrator integrates your commits.
- npm: the machine's npm is 9 and rewrites the lockfile. Use `npx --yes npm@11.21.1 <command>` for every npm command. node_modules is installed.

## Objective: the contract documents the body of the last six 400 answers
Source: issue #265 (`gh issue view 265`), scope item "document the code on every route's 4xx responses". Pull requests #280 and #285 (merged) did the rest of that issue. Confirm each fact in the code before you act on it.

Facts, measured on this base commit: in `src/backend/openapi.json` six 4xx responses have no body schema, while every other 4xx response (about 220) has one:
- GET /api/academic-calendar 400
- GET /api/notifications 400
- PATCH /api/users/me 400
- GET /api/users/me/audit 400
- PUT /api/users/me/onboarding 400
- PUT /api/users/me/transcript 400
Each comes from an `@ApiBadRequestResponse({ description: ... })` with no `type`. At run time each of these answers already has the body `{ statusCode, code, message }` (the global filter of #285 gives every 4xx a code, and an e2e check proves it).

Do:
1. For each of the six, find out what body the route really answers for its 400 (send an invalid request in the existing e2e or unit setup, or read the code path; say which in your report) and document it with the DTO that fits. That is `ApiErrorDto` from `common/api-errors.ts` unless the answer carries more fields. Keep every description byte for byte. If one route can answer two different 400 shapes, document the wider one and say so in the report.
2. Make the gap impossible to reopen: a test over the committed `src/backend/openapi.json` that fails when any 4xx response of any operation has no `application/json` schema. First look for an existing test that already walks the contract's responses (the repo has contract tests and a spec that compares `openapi.json` with the generated one) and extend it; add a new spec only if none fits. Show that the test fails on the base commit's file and passes on yours.
3. Regenerate the contract (never edit it by hand). `git diff ff87baca8bb7a68dc09b1ca56243d286f9508e10..HEAD -- src/backend/openapi.json` must show only these six responses gaining content.
4. Nothing changes at run time: no status, code or message. No frontend change is needed; if the frontend contract specs list response schemas per route, update them only as far as they must follow.
5. Know this, and do not act on it: two open pull requests (#290 and #293) will later retype the 400 of PATCH /users/me and of GET /academic-calendar with `ValidationFailedDto`, a subclass of `ApiErrorDto`. On this base those answers do not carry the extra list yet, so `ApiErrorDto` is the right type here.

Off limits: `src/backend/src/rules/`, `src/backend/src/ai/`, `src/backend/src/advisor/`. This changes the published contract, so it gets a real changeset: `"@omnicourse/backend": patch` and one sentence (see a merged non-empty file under `.changeset/` in `git log` for the format).

Verify: the command in the Verify section below leaves out the openapi step, because this batch changes `src/backend/openapi.json` on purpose. After it passes, also run `CV_OPENAPI_CHANGE=1 /home/lamter/omnicourses/.claude/worktrees/converge/converge/tools/verify.sh /home/lamter/omnicourses/.claude/worktrees/cv-build-be omnicourse_cv_be openapi`: it must print RESULT: ALL PASS (the committed file equals what the code generates). Regenerate the contract with `npx --yes npm@11.21.1 run build -w src/backend && npx --yes npm@11.21.1 run openapi -w src/backend`; never edit `openapi.json` by hand.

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
- Message: a Conventional Commit subject in English (`docs(api): ...`), a body of one or two sentences that says why, and as the last line the Co-Authored-By trailer that your own session's attribution reminder gives for your model (if you have none: `Co-Authored-By: Claude Fable 5.2 <noreply@anthropic.com>`).
- In the last commit add `.changeset/46-4xx-bodies-documented.md`. Nothing here is visible to a user, so it is an empty changeset: the file holds exactly two lines, `---` and `---`.

## Result
- Write /tmp/claude-1000/-home-lamter-omnicourses/ee2891ec-152a-4592-ad64-6ac8f4460668/scratchpad/batches/46-4xx-bodies-documented/report.md (with a shell heredoc if the Write tool refuses a path outside the worktree; if that fails too, put the content in your result): what changed and why, commit by commit; every step of the objective you left out and why; what a reviewer should look at twice; the last lines of the verify output.
- Return the structured result: status "done" only when verify printed RESULT: ALL PASS on your final commit and `git status --short` is empty.

## Now
The batch is already implemented on this branch (see `git log --oneline ff87baca8bb7a68dc09b1ca56243d286f9508e10..HEAD` and /tmp/claude-1000/-home-lamter-omnicourses/ee2891ec-152a-4592-ad64-6ac8f4460668/scratchpad/batches/46-4xx-bodies-documented/report.md). An independent reviewer found the problems listed below. For each blocking finding: check it against the code; if it is right, fix it in a new commit (do not amend or rebase); if it is wrong, say why in the report with evidence. Take a non-blocking finding only when it is cheap and clearly right. Then run the full verify again, append a "Review round" section to the report, and return the structured result (commits: only the new ones).

Findings:
