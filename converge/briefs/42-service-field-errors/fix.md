You are finishing one refactor batch in the OmniCourse repo after an independent review. The batch and its rules:

You are implementing one batch of a whole-codebase architectural convergence of the OmniCourse repo. The aim of the mission: one change to a business concept lands in one place, and people and agents can work in parallel without colliding. The batch must leave the system simpler, with behaviour unchanged.

## Where
- Worktree: /home/lamter/omnicourses/.claude/worktrees/cv-build-bd (branch cvb/42-service-field-errors is checked out; base commit 0f87a088ff8466e7bdaef755805adcaeaa37d746). Work only there. Never touch another worktree or /home/lamter/omnicourses itself, never switch branches, never push, never open a pull request, never post to GitHub or Discord, never write a progress file. The orchestrator integrates your commits.
- npm: the machine's npm is 9 and rewrites the lockfile. Use `npx --yes npm@11.21.1 <command>` for every npm command. node_modules is installed.

## Objective: the validation sentences services build themselves name their field and rule too
Source: issue #154 (`gh issue view 154`) and the independent review of the layer below this one. Confirm each fact in the code before you act on it.

Facts:
- The layer below made the strict body pipe (`src/backend/src/common/api-requests.ts`) answer one more list on a 400, `fieldErrors` (each entry: `field`, `rule`, `each`, `values`, `message`), described by DTO classes in the contract. The admin screens word each rule in the page language (`src/frontend/src/admin/errors.ts`, `problem.ts`, `messages/shared.ts`) and fall back to the English sentence for a rule they do not know.
- What is left of #154: validation answers that services and path pipes build themselves still carry only an English sentence, so the admin screens show English. The review listed: `curriculum-admin/admin-lookups.ts` (course-code format), `curriculum-admin/curriculum-admin.service.ts` (a credit total that does not fit the group kind, a prerequisite listed twice, a prerequisite outside the curriculum), `academic-calendar/academic-calendar.service.ts` (date order and the start and end date problems), `common/api-requests.ts` (the uuid pipe), `curriculum-admin/access-admin.controller.ts` (the permission pipe). Find them all yourself: every call of `validationFailed(` in the backend that is not the strict pipe's own, in the admin, calendar and access modules.

Goal: each of those answers carries the same `fieldErrors` list, so the admin screens can word them too.

Rules of the change:
1. One helper beside the pipe's list builder in `common/` makes an entry; no site builds the object by hand. An entry names the field the problem is about (the body field, or the path parameter), a rule name that says what is wrong in the style of the existing rule names (a rule only a service knows gets its own clear name), and the values its sentence needs (the offending code, the two dates, and so on).
2. Status, code and the `message` text of every one of these answers stay byte for byte as they are. Prove it the way the layer below did (`common/field-errors.spec.ts`): the same invalid requests give the same `message` on the base commit and on HEAD.
3. Contract: where one of these routes does not yet document its 400 with the DTO that has `fieldErrors`, document it. The `openapi.json` diff must be additive.
4. Frontend, admin screens only: Vietnamese and English wording for each new rule in the admin message catalogue, through the same path the layer below built. A rule with no wording still shows the English sentence. No layout changes.
5. Tests: for each site, a test that the answer carries the entry (unit or e2e, whichever the site already has); the wording in both languages; the fallback.
6. In your report say exactly what of #154 is left after this, if anything, so the pull request can say "Closes #154" or "Part of #154" truthfully.
7. Do not touch: `AdminView.vue`, `csv-file.ts`, the template of `ImportAdmin.vue`, anything under `dashboard/`, `src/backend/src/ai/`, `src/backend/src/advisor/`, `src/backend/src/rules/`. The CSV import's row errors are a different list on a different route: leave them.

Verify: the command in the Verify section below leaves out the openapi step, because this batch changes `src/backend/openapi.json` on purpose. After it passes, also run `CV_OPENAPI_CHANGE=1 /home/lamter/omnicourses/.claude/worktrees/converge/converge/tools/verify.sh /home/lamter/omnicourses/.claude/worktrees/cv-build-bd omnicourse_cv_bd openapi`: it must print RESULT: ALL PASS (the committed file equals what the code generates). Regenerate the contract with `npx --yes npm@11.21.1 run build -w src/backend && npx --yes npm@11.21.1 run openapi -w src/backend`; never edit `openapi.json` by hand.

This changes what a client receives and what an administrator reads: a real changeset (backend minor, frontend patch; see a merged non-empty file under `.changeset/` in `git log` for the format).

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
- Before you finish: `/home/lamter/omnicourses/.claude/worktrees/converge/converge/tools/verify.sh /home/lamter/omnicourses/.claude/worktrees/cv-build-bd omnicourse_cv_bd typecheck lint unit-be unit-fe build e2e contract browser` must print `RESULT: ALL PASS`, and no number on its COUNTS line may be lower than the baseline it prints unless you can name the reason. It runs typecheck, lint, backend and frontend unit tests, build, e2e, the migration and lockfile diff, and the browser tests (the openapi step is run separately, see the objective) (a "-" on the COUNTS line is a suite it did not run; the orchestrator runs the rest); about 3 minutes, and it waits its turn if another run is active (allow up to 20 minutes). On failure, read the log path it prints and fix the cause; never the test.

## Commits
- Small commits, one coherent step each. Signing is configured: a plain `git commit` signs. Never pass --no-gpg-sign or change git config. If signing fails, stop and return status "blocked".
- Message: a Conventional Commit subject in English (`feat(admin): ...`), a body of one or two sentences that says why, and as the last line the Co-Authored-By trailer that your own session's attribution reminder gives for your model (if you have none: `Co-Authored-By: Claude Fable 5.2 <noreply@anthropic.com>`).
- In the last commit add `.changeset/42-service-field-errors.md`. Nothing here is visible to a user, so it is an empty changeset: the file holds exactly two lines, `---` and `---`.

## Result
- Write /tmp/claude-1000/-home-lamter-omnicourses/ee2891ec-152a-4592-ad64-6ac8f4460668/scratchpad/batches/42-service-field-errors/report.md (with a shell heredoc if the Write tool refuses a path outside the worktree; if that fails too, put the content in your result): what changed and why, commit by commit; every step of the objective you left out and why; what a reviewer should look at twice; the last lines of the verify output.
- Return the structured result: status "done" only when verify printed RESULT: ALL PASS on your final commit and `git status --short` is empty.

## Now
The batch is already implemented on this branch (see `git log --oneline 0f87a088ff8466e7bdaef755805adcaeaa37d746..HEAD` and /tmp/claude-1000/-home-lamter-omnicourses/ee2891ec-152a-4592-ad64-6ac8f4460668/scratchpad/batches/42-service-field-errors/report.md). An independent reviewer found the problems listed below. For each blocking finding: check it against the code; if it is right, fix it in a new commit (do not amend or rebase); if it is wrong, say why in the report with evidence. Take a non-blocking finding only when it is cheap and clearly right. Then run the full verify again, append a "Review round" section to the report, and return the structured result (commits: only the new ones).

Findings:
