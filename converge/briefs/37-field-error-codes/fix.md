You are finishing one refactor batch in the OmniCourse repo after an independent review. The batch and its rules:

You are implementing one batch of a whole-codebase architectural convergence of the OmniCourse repo. The aim of the mission: one change to a business concept lands in one place, and people and agents can work in parallel without colliding. The batch must leave the system simpler, with behaviour unchanged.

## Where
- Worktree: /home/lamter/omnicourses/.claude/worktrees/cv-build-bc (branch cvb/37-field-error-codes is checked out; base commit b867cd0af5d1658b1c8a495dc307e92011802034). Work only there. Never touch another worktree or /home/lamter/omnicourses itself, never switch branches, never push, never open a pull request, never post to GitHub or Discord, never write a progress file. The orchestrator integrates your commits.
- npm: the machine's npm is 9 and rewrites the lockfile. Use `npx --yes npm@11.21.1 <command>` for every npm command. node_modules is installed.

## Objective: a validation error names each field and rule, so the admin screens can word it
Source: issue #154 (read it: `gh issue view 154`). The layer below this one gave every 4xx answer a `code`. Confirm each fact below in the code before you act on it.

Facts:
- The admin routes read their bodies through `StrictBody()` (`src/backend/src/common/api-requests.ts`). When validation fails, the pipe answers `validationFailed(flattenErrors(errors))`: status 400, code `validation_failed`, and `message` as a list of English sentences such as "credits must not be less than 1".
- The admin screens read that through `readFailure` in `src/frontend/src/admin/errors.ts` (kind `validation`, with `details`) and can only place each English sentence beside its field. On a Vietnamese page the administrator reads English. Test case TC-B1-A11Y-01d requires every server error to follow the page language; this is a recorded deviation.
- The same `readFailure` treats a `validation_failed` body that has a list named `errors` as a CSV file failure (kind `file`, rows with `record`, `field`, `message`).

Goal: a validation failure of an admin route says, for each problem, which field and which rule, in a form a screen can word itself. The admin screens word every rule their forms can break in the page language, and fall back to the English sentence for a rule they do not know.

Rules of the change:
1. One place builds the list: the strict pipe's exception factory in `common/api-requests.ts`, from class-validator's own `ValidationError` objects: the field path (nested and array items included), a stable code for the rule that failed (the constraint's name), and the values its message needs (a minimum, a maximum, a length, the allowed values). Take the values from class-validator's metadata or from the constraint itself; never parse a number out of an English sentence. The validators this repo wrote itself (`common/field-validators.ts`) need a stable name each.
2. The answer keeps everything it has today, byte for byte: status 400, code `validation_failed`, the `message` list. It gains one list. Choose its key so that the CSV import's file failure keeps working exactly as before (see the third fact), and say in the report why you chose it.
3. Contract: describe the new list with DTO classes and `@ApiProperty`, document it on the 400 of the routes that use `StrictBody()`, and regenerate `openapi.json`; the diff must be additive.
4. Frontend, admin screens only: `readFailure` carries the list; the admin message catalogue gains Vietnamese and English wording for every rule the admin DTOs can break (list them from the decorators of the DTO files under `curriculum-admin/`, `academic-calendar/` and `admin-access/`), with the values filled in and the field named by the label the form already shows for it where the screen has one. A code with no wording shows the English sentence, as today. No screen layout changes.
5. The global validation pipe of the student routes does not change in this batch; say so in the report.
6. Tests: unit tests of the pipe for each code and its values (a nested field and an array item among them); a check that the `message` list of a set of invalid bodies is identical to what the base commit answers; the frontend wording in both languages and the fallback; a contract spec for the new DTOs; one e2e test that an admin route answers the list; the CSV import failure still read as a file failure.
7. Do not touch: `AdminView.vue`, `csv-file.ts`, the template of `ImportAdmin.vue`, anything under `dashboard/`, `src/backend/src/ai/`, `src/backend/src/advisor/`.

Verify: the command in the Verify section below leaves out the openapi step, because this batch changes `src/backend/openapi.json` on purpose. After it passes, also run `CV_OPENAPI_CHANGE=1 /home/lamter/omnicourses/.claude/worktrees/converge/converge/tools/verify.sh /home/lamter/omnicourses/.claude/worktrees/cv-build-bc omnicourse_cv_bc openapi`: it must print RESULT: ALL PASS (the committed file equals what the code generates). Regenerate the contract with `npx --yes npm@11.21.1 run build -w src/backend && npx --yes npm@11.21.1 run openapi -w src/backend`; never edit `openapi.json` by hand.

This changes what a client receives and what an administrator reads: a real changeset (backend minor, frontend patch; see a merged non-empty file under `.changeset/` in `git log` for the format). The pull request closes #154.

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
- Before you finish: `/home/lamter/omnicourses/.claude/worktrees/converge/converge/tools/verify.sh /home/lamter/omnicourses/.claude/worktrees/cv-build-bc omnicourse_cv_bc typecheck lint unit-be unit-fe build e2e contract browser` must print `RESULT: ALL PASS`, and no number on its COUNTS line may be lower than the baseline it prints unless you can name the reason. It runs typecheck, lint, backend and frontend unit tests, build, e2e, the migration and lockfile diff, and the browser tests (the openapi step is run separately, see the objective) (a "-" on the COUNTS line is a suite it did not run; the orchestrator runs the rest); about 3 minutes, and it waits its turn if another run is active (allow up to 20 minutes). On failure, read the log path it prints and fix the cause; never the test.

## Commits
- Small commits, one coherent step each. Signing is configured: a plain `git commit` signs. Never pass --no-gpg-sign or change git config. If signing fails, stop and return status "blocked".
- Message: a Conventional Commit subject in English (`feat(admin): ...`), a body of one or two sentences that says why, and as the last line the Co-Authored-By trailer that your own session's attribution reminder gives for your model (if you have none: `Co-Authored-By: Claude Fable 5.2 <noreply@anthropic.com>`).
- In the last commit add `.changeset/37-field-error-codes.md`. Nothing here is visible to a user, so it is an empty changeset: the file holds exactly two lines, `---` and `---`.

## Result
- Write /tmp/claude-1000/-home-lamter-omnicourses/ee2891ec-152a-4592-ad64-6ac8f4460668/scratchpad/batches/37-field-error-codes/report.md (with a shell heredoc if the Write tool refuses a path outside the worktree; if that fails too, put the content in your result): what changed and why, commit by commit; every step of the objective you left out and why; what a reviewer should look at twice; the last lines of the verify output.
- Return the structured result: status "done" only when verify printed RESULT: ALL PASS on your final commit and `git status --short` is empty.

## Now
The batch is already implemented on this branch (see `git log --oneline b867cd0af5d1658b1c8a495dc307e92011802034..HEAD` and /tmp/claude-1000/-home-lamter-omnicourses/ee2891ec-152a-4592-ad64-6ac8f4460668/scratchpad/batches/37-field-error-codes/report.md). An independent reviewer found the problems listed below. For each blocking finding: check it against the code; if it is right, fix it in a new commit (do not amend or rebase); if it is wrong, say why in the report with evidence. Take a non-blocking finding only when it is cheap and clearly right. Then run the full verify again, append a "Review round" section to the report, and return the structured result (commits: only the new ones).

Findings:
