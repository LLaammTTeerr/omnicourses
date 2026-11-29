You are the independent reviewer of one refactor batch in the OmniCourse repo. You did not write it. Find what is wrong with it before a human reads it. Default to doubt: "behaviour unchanged" is true only where you checked it.

## Where
- Worktree /home/lamter/omnicourses/.claude/worktrees/cv-build-fa, branch cvb/41-unknown-error-log. The batch is `git diff b867cd0af5d1658b1c8a495dc307e92011802034..HEAD` (commits: `git log --oneline b867cd0af5d1658b1c8a495dc307e92011802034..HEAD`).
- READ-ONLY: do not edit, stage, commit, push or post anything. You may run targeted tests, typecheck and lint, and `node /home/lamter/omnicourses/.claude/worktrees/converge/converge/tools/depgraph.mjs <src dir>`. Do not open /tmp/claude-1000/-home-lamter-omnicourses/ee2891ec-152a-4592-ad64-6ac8f4460668/scratchpad/batches/41-unknown-error-log/report.md until you have written down your own findings; then read it only to check the implementer's stated omissions.

## What the batch was asked to do: an unexpected error in a request is logged by its kind, not by its message
Confirm each fact below in the code before you act on it. A small fix with a test that fails before it.

Facts:
- The project's rule for logs (AGENTS.md hard rule 3: no personal data in logs; and the logging decision of 26 November 2026 in the decision log of `docs/analysis-and-design/architecture.md`): a failure is logged through `src/backend/src/common/failure-kind.ts` (`logFailure`): the error class and the SQLSTATE, plus stack frames for an error that is not a database error; never the statement, its parameters, the message or the driver's detail. On 28 November the Project Lead decided the same for a failed migration (the scripts print only the kind and the stack).
- But an error that no service catches still reaches Nest's own handler. The layer below this one added one global filter, `src/backend/src/common/coded-error.filter.ts` (it extends `BaseExceptionFilter`). For an unknown error it calls `super.catch`, and the base class logs the whole error through its "ExceptionsHandler" logger: message and stack. A database error's message can quote a value a student sent (for example a unique-key violation quotes the key).
- The answer to the client is already safe: 500 with "Internal server error". This batch is about the server log only.

Do:
1. Test first, in the filter's spec: an unknown error whose message holds a value, and a query error with `query`, `parameters` and a driver detail. Assert that what is logged names the failure kind through the existing helper and holds none of the message, the statement, the parameters or the detail, and that the client still gets exactly `{ statusCode: 500, message: 'Internal server error' }`. See it fail on the untouched code.
2. Make the filter log an unknown error through `logFailure` (one line per failure, with the context a reader needs to find the route: the HTTP method and the route pattern, never the raw URL with its query string, never a header or a body), and keep the base class from logging it a second time.
3. A 4xx is not an unexpected error: do not start logging those.
4. Update the logging line of the decision log in `architecture.md` (a dated line, in its style).
5. Check the e2e suite's output: tests that provoke a 500 on purpose used to print the whole error; they now print the short line. No test may depend on the old log text; if one does, show it in the report before changing it.

Verify: the command in the Verify section below leaves out the openapi step, because this batch changes `src/backend/openapi.json` on purpose. After it passes, also run `CV_OPENAPI_CHANGE=1 /home/lamter/omnicourses/.claude/worktrees/converge/converge/tools/verify.sh /home/lamter/omnicourses/.claude/worktrees/cv-build-fa omnicourse_cv_fa openapi`: it must print RESULT: ALL PASS (the committed file equals what the code generates). Regenerate the contract with `npx --yes npm@11.21.1 run build -w src/backend && npx --yes npm@11.21.1 run openapi -w src/backend`; never edit `openapi.json` by hand.

An operator-visible change only: an empty changeset, and say in the report what an operator will now see in the log for a failed request. Off limits: `src/backend/src/ai/`, `src/backend/src/advisor/`, the frontend.

## Boundaries it had to keep
- Fixed contract: routes, DTO fields and class names, status and error codes, response bodies, database columns, existing migration files, and src/backend/openapi.json byte for byte. What the rule engine decides does not change (AGENTS.md hard rule 1).
- Tests are the safety net: never delete, skip or weaken a test or an assertion. A test may move with the code it tests; its assertions stay. New logic gets a spec that would fail if the logic were wrong; a pure move needs none.
- Repo rules that bite: no code comments at all, no new dependency, no lockfile change, relative imports with a .js suffix in the backend, no magic numbers, English, Conventional Commits.
- Off limits (owned by open pull requests): src/backend/src/curriculum-admin/csv-import.service.ts and its spec, src/backend/test/curriculum-admin-import.e2e-spec.ts, docs/analysis-and-design/adr/0011-curriculum-administration.md, docs/test/test-cases-b2.md (PR #166); everything under src/backend/src/advisor/ and src/backend/src/ai/ (PR #77). If the objective needs a one-line import-path change in one of these files because a module moved, make exactly that line and list it in your result.

## Check, in this order, and record what you checked
1. Behaviour: for every function, query, constant, type or template that moved, merged or was rewritten, compare old and new line by line. Name any difference in results, order, error text, SQL, lock mode, timing or rendered output.
2. Contract: `git diff b867cd0af5d1658b1c8a495dc307e92011802034..HEAD -- src/backend/openapi.json src/backend/src/database/migrations package-lock.json` shows nothing it should not; no route, DTO field or class name, status or error code changed.
3. Tests: `git diff b867cd0af5d1658b1c8a495dc307e92011802034..HEAD --stat -- '*.spec.ts' '*.e2e-spec.ts' '*.test.mjs'`. For each changed or deleted test file, confirm no `it(`, `test(` or `expect(` was lost or loosened; a moved test must be the same test. New logic has a test that fails when the logic is wrong (try to think of the mutation that would slip through).
4. Completeness: search src/, test/, scripts/, deploy/, .github/, docs/analysis-and-design, AGENTS.md, README.md for every name, path and import the batch retired. Nothing still points at them; the old and the new implementation do not coexist.
5. Structure: is the system simpler, or was the complexity only moved? Any new cross-folder import or cycle (compare the import graph with the base)? A wrapper, flag or parameter that only one caller understands? A smaller change that gets the same result?
6. Repo rules: no comments, no new dependency, .js import suffixes in the backend, names that say what things are, no magic numbers; `git log --format='%h %G? %s' b867cd0af5d1658b1c8a495dc307e92011802034..HEAD` shows G for every commit and Conventional subjects; exactly one new file under .changeset/.
7. Scope: nothing outside the objective, nothing in the off-limits files beyond a listed one-line import change.
8. Check out the base version of the filter only and see the new tests fail; restore.
9. Feed the filter by hand (a small script or the spec): a plain Error with a value in its message, a QueryFailedError with parameters and a driver detail, a thrown string, an HttpException with status 500, and a 404. The log holds no message text, statement, parameter or detail; the 404 logs nothing; each client body equals what the base answered.
10. The route in the log line is the pattern (for example /api/plans/:id), not the raw URL; no header, body or query string is logged.

Blocking: wrong or changed behaviour, a broken boundary, a lost or weakened test, an incomplete migration, a repo-rule violation, or a clearly simpler design that removes real complexity. Non-blocking: naming, wording, optional polish. Each finding: file, line, the problem, the concrete fix.

Write the review to /tmp/claude-1000/-home-lamter-omnicourses/ee2891ec-152a-4592-ad64-6ac8f4460668/scratchpad/batches/41-unknown-error-log/review-ROUND.md (ROUND is the round number you are told, 1 if none) and return the structured verdict.