You are finishing one refactor batch in the OmniCourse repo after an independent review. The batch and its rules:

You are implementing one batch of a whole-codebase architectural convergence of the OmniCourse repo. The aim of the mission: one change to a business concept lands in one place, and people and agents can work in parallel without colliding. The batch must leave the system simpler, with behaviour unchanged.

## Where
- Worktree: /home/lamter/omnicourses/.claude/worktrees/cv-build-bc (branch cvb/34-error-codes is checked out; base commit 1dce3148ccfee920d87197c399d9b6dd22f21f60). Work only there. Never touch another worktree or /home/lamter/omnicourses itself, never switch branches, never push, never open a pull request, never post to GitHub or Discord, never write a progress file. The orchestrator integrates your commits.
- npm: the machine's npm is 9 and rewrites the lockfile. Use `npx --yes npm@11.21.1 <command>` for every npm command. node_modules is installed.

## Objective: every 4xx answer carries a code
Source: issue #265, decided by the Project Lead on 28 November 2026 (read it: `gh issue view 265`). The layer below this one renamed the error body's class to `ApiErrorDto`. Confirm each fact below in the code before you act on it.

Facts:
- `src/backend/src/common/api-errors.ts` builds coded errors (`codedError`, `notFound`, `validationFailed`, `conflict`, `forbidden`); their body is `{ statusCode, code, message }` plus, for some, extra fields. The admin, calendar, audit, notification and AI routes use it.
- Other routes throw a Nest exception with a bare sentence, so their body is Nest's default `{ statusCode, message, error }` and has no code. Find them all with `git grep -n -E "new (BadRequest|Unauthorized|Forbidden|NotFound|Conflict|UnprocessableEntity|PayloadTooLarge|Gone|HttpException)[A-Za-z]*\(" -- 'src/backend/src' ':!*.spec.ts'`: account (wrong password), audit (curriculum standing), auth (the guard, email taken, invalid credentials, session expired, session not found, the sign-in limiter), curriculum, guides, plans (several, some with an array of problems), sharing.
- The global `ValidationPipe` in `src/backend/src/bootstrap.ts` answers 400 with Nest's default body. Errors the framework makes itself (an unknown route, throttling, a body that is too large, malformed JSON) have no code either.
- The frontend already reads `code` from an error body (`HttpError.code` in `src/frontend/src/api.ts`), and no production frontend code matches on an English error sentence (confirm with a search).

Goal: every 4xx response of the API carries a stable `code` in the same body shape, one place guarantees it, and a check fails when someone adds an error without one.

Rules of the change:
1. Status codes and `message` texts stay exactly as they are. A body gains `code` and loses Nest's `error` field; nothing else. A route that already answers a coded body does not change at all.
2. Each bare throw becomes a coded error built through `common/api-errors.ts`, with a snake_case code that says what happened (for example `invalid_credentials`, `email_taken`, `session_expired`, `wrong_password`). Reuse an existing code where the meaning is the same (`not_found`, `validation_failed`). Keep each feature's codes in one exported constant, in the way the admin modules already do (look at `curriculum-admin/admin-errors.ts` and `admin-access/admin-error-responses.ts`), so the contract and the frontend can name them.
3. One guarantee for everything else: a single global exception filter in `common/`, registered in `bootstrap.ts`, gives a code to any 4xx that reaches it without one (the framework's own errors and the global validation pipe), derived from what the error is (`validation_failed` for the pipe; `not_found`, `unauthorized`, `too_many_requests`, `payload_too_large`, `bad_request` and so on by status). It never touches a 5xx body, a body that already has a code, or the extra fields of an existing coded error, and the validation messages stay the array they are today.
4. Security: sign-in keeps answering exactly the same for an unknown email and for a wrong password (same status, same message, same code), so nobody can tell which accounts exist. The limiter's 429 keeps every field it has. No value a client sent ever becomes part of a `code`. Never log a token, a password or a session row while you work.
5. Enforcement, both:
   - lint: extend the rule family in `scripts/lint.mjs` that already says where coded errors live (`coded-error-home`), so a Nest HTTP exception constructed outside `common/api-errors.ts` fails `npm run lint`; add its cases to `scripts/lint.test.mjs`.
   - e2e: make the shared request helper in `src/backend/test/support/` (or whatever every e2e spec goes through) assert that every 4xx body any spec receives has a string `code`, so every existing error path is checked without one new test per path. Add one e2e spec for the framework's own errors (unknown route, malformed JSON, a body over the limit, a throttled sign-in).
6. Contract: the error responses of the converted routes are documented with `ApiErrorDto`, the way the admin controllers document theirs; `@Authenticated()` already documents the 401, so type it once there. The diff of `openapi.json` must only add or retype error responses.
7. Frontend: where a spec fakes an error body of a converted route, give the fake the code the real route now sends. Do not change what any screen shows in this batch; list in the report the places where a screen decides by status alone and a code would now say it better.
8. Docs: the part of `docs/analysis-and-design/architecture.md` that describes error answers, and any ADR that describes them. Issue #154 (a code for each field of a validation error) stays open; say so in the report.

Work module by module, one commit each, the filter and the checks first. Off limits: `src/backend/src/ai/` and `src/backend/src/advisor/` (their errors already carry `ai_unavailable`).

Verify: the command in the Verify section below leaves out the openapi step, because this batch changes `src/backend/openapi.json` on purpose. After it passes, also run `CV_OPENAPI_CHANGE=1 /home/lamter/omnicourses/.claude/worktrees/converge/converge/tools/verify.sh /home/lamter/omnicourses/.claude/worktrees/cv-build-bc omnicourse_cv_bc openapi`: it must print RESULT: ALL PASS (the committed file equals what the code generates). Regenerate the contract with `npx --yes npm@11.21.1 run build -w src/backend && npx --yes npm@11.21.1 run openapi -w src/backend`; never edit `openapi.json` by hand.

This changes what a client receives: a real changeset, a minor bump of the backend (and a patch of the frontend if a frontend file other than a spec changes); see a merged non-empty file under `.changeset/` in `git log` for the format.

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
- Message: a Conventional Commit subject in English (`feat(api): ...`), a body of one or two sentences that says why, and as the last line the Co-Authored-By trailer that your own session's attribution reminder gives for your model (if you have none: `Co-Authored-By: Claude Fable 5.2 <noreply@anthropic.com>`).
- In the last commit add `.changeset/34-error-codes.md`. Nothing here is visible to a user, so it is an empty changeset: the file holds exactly two lines, `---` and `---`.

## Result
- Write /tmp/claude-1000/-home-lamter-omnicourses/ee2891ec-152a-4592-ad64-6ac8f4460668/scratchpad/batches/34-error-codes/report.md (with a shell heredoc if the Write tool refuses a path outside the worktree; if that fails too, put the content in your result): what changed and why, commit by commit; every step of the objective you left out and why; what a reviewer should look at twice; the last lines of the verify output.
- Return the structured result: status "done" only when verify printed RESULT: ALL PASS on your final commit and `git status --short` is empty.

## Now
The batch is already implemented on this branch (see `git log --oneline 1dce3148ccfee920d87197c399d9b6dd22f21f60..HEAD` and /tmp/claude-1000/-home-lamter-omnicourses/ee2891ec-152a-4592-ad64-6ac8f4460668/scratchpad/batches/34-error-codes/report.md). An independent reviewer found the problems listed below. For each blocking finding: check it against the code; if it is right, fix it in a new commit (do not amend or rebase); if it is wrong, say why in the report with evidence. Take a non-blocking finding only when it is cheap and clearly right. Then run the full verify again, append a "Review round" section to the report, and return the structured result (commits: only the new ones).

Findings:
