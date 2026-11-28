You are the independent reviewer of one refactor batch in the OmniCourse repo. You did not write it. Find what is wrong with it before a human reads it. Default to doubt: "behaviour unchanged" is true only where you checked it.

## Where
- Worktree /home/lamter/omnicourses/.claude/worktrees/cv-build-bd, branch cvb/32-migration-failure-log. The batch is `git diff 9a65989148420a6952cece326f010991036fcba5..HEAD` (commits: `git log --oneline 9a65989148420a6952cece326f010991036fcba5..HEAD`).
- READ-ONLY: do not edit, stage, commit, push or post anything. You may run targeted tests, typecheck and lint, and `node /home/lamter/omnicourses/.claude/worktrees/converge/converge/tools/depgraph.mjs <src dir>`. Do not open /tmp/claude-1000/-home-lamter-omnicourses/ee2891ec-152a-4592-ad64-6ac8f4460668/scratchpad/batches/32-migration-failure-log/report.md until you have written down your own findings; then read it only to check the implementer's stated omissions.

## What the batch was asked to do: a failed migration says what kind of failure it was, not what the statement held
Decided by the Project Lead on 28 November 2026 (question S2, answer A). A small fix with a test that fails before it. Confirm each fact first.

Facts: `src/backend/src/database/migrate.ts` (about line 11) does `console.error(error)` when a migration fails. A TypeORM query error carries the SQL text and its parameters, and the deploy runs this script over SSH, so the whole object lands in the Actions log of a public repository. `src/backend/src/database/seed.ts` (about line 17) prints the message only. The rest of the backend logs a failure through `src/backend/src/common/failure-kind.ts`: the error class and the SQLSTATE, never the statement, its parameters or the driver's detail line.

Do:
1. Read `common/failure-kind.ts` and how the services use it.
2. Test first: a unit test for the failure path of the migration script with a fake query error that has a message with a value in it, a `query`, `parameters` and a driver error with a `detail`. It asserts that what is printed names the failure kind (through the existing helper) and the stack frames (file and line), and holds none of: the parameters, the SQL text, the message, the detail. See it fail on the untouched code.
3. Make `migrate.ts` print exactly that. Shape the code so the printing is a small function the test can call; the exit code and everything else the deploy relies on stay the same (read `deploy/server/omnicourse-deploy` to see what it relies on; do not change that file).
4. Leave `seed.ts` as it is unless the same test shows it prints a value; if it does, say so in the report and use the same function there.
5. A sentence in `docs/analysis-and-design` or `deploy/README.md` that describes the old output gets corrected (`deploy/README.md` may be edited for that one sentence only).
Nothing here is visible to a student, so the changeset is empty; say in the pull-request text what an operator will see instead.

## Boundaries it had to keep
- Fixed contract: routes, DTO fields and class names, status and error codes, response bodies, database columns, existing migration files, and src/backend/openapi.json byte for byte. What the rule engine decides does not change (AGENTS.md hard rule 1).
- Tests are the safety net: never delete, skip or weaken a test or an assertion. A test may move with the code it tests; its assertions stay. New logic gets a spec that would fail if the logic were wrong; a pure move needs none.
- Repo rules that bite: no code comments at all, no new dependency, no lockfile change, relative imports with a .js suffix in the backend, no magic numbers, English, Conventional Commits.
- Off limits (owned by open pull requests): src/backend/src/curriculum-admin/csv-import.service.ts and its spec, src/backend/test/curriculum-admin-import.e2e-spec.ts, docs/analysis-and-design/adr/0011-curriculum-administration.md, docs/test/test-cases-b2.md (PR #166); everything under src/backend/src/advisor/ and src/backend/src/ai/ (PR #77). If the objective needs a one-line import-path change in one of these files because a module moved, make exactly that line and list it in your result.

## Check, in this order, and record what you checked
1. Behaviour: for every function, query, constant, type or template that moved, merged or was rewritten, compare old and new line by line. Name any difference in results, order, error text, SQL, lock mode, timing or rendered output.
2. Contract: `git diff 9a65989148420a6952cece326f010991036fcba5..HEAD -- src/backend/openapi.json src/backend/src/database/migrations package-lock.json` shows nothing it should not; no route, DTO field or class name, status or error code changed.
3. Tests: `git diff 9a65989148420a6952cece326f010991036fcba5..HEAD --stat -- '*.spec.ts' '*.e2e-spec.ts' '*.test.mjs'`. For each changed or deleted test file, confirm no `it(`, `test(` or `expect(` was lost or loosened; a moved test must be the same test. New logic has a test that fails when the logic is wrong (try to think of the mutation that would slip through).
4. Completeness: search src/, test/, scripts/, deploy/, .github/, docs/analysis-and-design, AGENTS.md, README.md for every name, path and import the batch retired. Nothing still points at them; the old and the new implementation do not coexist.
5. Structure: is the system simpler, or was the complexity only moved? Any new cross-folder import or cycle (compare the import graph with the base)? A wrapper, flag or parameter that only one caller understands? A smaller change that gets the same result?
6. Repo rules: no comments, no new dependency, .js import suffixes in the backend, names that say what things are, no magic numbers; `git log --format='%h %G? %s' 9a65989148420a6952cece326f010991036fcba5..HEAD` shows G for every commit and Conventional subjects; exactly one new file under .changeset/.
7. Scope: nothing outside the objective, nothing in the off-limits files beyond a listed one-line import change.
8. Check out the base version of migrate.ts only and see the new test fail; restore it.
9. Feed the printing function three more errors yourself (a plain Error with a secret-looking value in its message, a QueryFailedError with parameters, a non-Error value): nothing from the message, the statement, the parameters or the driver's detail is printed, and it never throws.
10. The process still exits non-zero on failure and zero on success, and `deploy/server/omnicourse-deploy` is untouched.

Blocking: wrong or changed behaviour, a broken boundary, a lost or weakened test, an incomplete migration, a repo-rule violation, or a clearly simpler design that removes real complexity. Non-blocking: naming, wording, optional polish. Each finding: file, line, the problem, the concrete fix.

Write the review to /tmp/claude-1000/-home-lamter-omnicourses/ee2891ec-152a-4592-ad64-6ac8f4460668/scratchpad/batches/32-migration-failure-log/review-ROUND.md (ROUND is the round number you are told, 1 if none) and return the structured verdict.