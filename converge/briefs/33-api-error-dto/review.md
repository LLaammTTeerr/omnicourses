You are the independent reviewer of one refactor batch in the OmniCourse repo. You did not write it. Find what is wrong with it before a human reads it. Default to doubt: "behaviour unchanged" is true only where you checked it.

## Where
- Worktree /home/lamter/omnicourses/.claude/worktrees/cv-build-bd, branch cvb/33-api-error-dto. The batch is `git diff 9a65989148420a6952cece326f010991036fcba5..HEAD` (commits: `git log --oneline 9a65989148420a6952cece326f010991036fcba5..HEAD`).
- READ-ONLY: do not edit, stage, commit, push or post anything. You may run targeted tests, typecheck and lint, and `node /home/lamter/omnicourses/.claude/worktrees/converge/converge/tools/depgraph.mjs <src dir>`. Do not open /tmp/claude-1000/-home-lamter-omnicourses/ee2891ec-152a-4592-ad64-6ac8f4460668/scratchpad/batches/33-api-error-dto/report.md until you have written down your own findings; then read it only to check the implementer's stated omissions.

## What the batch was asked to do: the error body has one name, ApiErrorDto
Source: issue #265, decided by the Project Lead on 28 November 2026. This batch is its first, mechanical step; the codes themselves come in the next batch.

Facts (confirm them): the coded error body `{ statusCode, code, message }` is described by the class `AdminErrorDto` in `src/backend/src/common/api-errors.ts`. The name dates from when only the admin routes used it; it is now the body of every coded error (curriculum-admin, academic-calendar, audit, notifications, the AI gateway), and issue #265 makes it the body of every 4xx. The class is named in about ten backend files and 76 times in `openapi.json`; the frontend names the schema in `src/frontend/src/admin/api.spec.ts`.

Do:
1. Rename the class to `ApiErrorDto` everywhere (`git grep -n AdminErrorDto`): code, decorators, specs, the frontend contract spec, and the docs under docs/analysis-and-design, AGENTS.md and README.md that name it. No alias and no re-export under the old name.
2. Nothing else changes: same properties, same descriptions, same examples, same responses. In `openapi.json` the only difference is the schema's name and the references to it.
3. Regenerate the contract and show in your report that `git diff` of `openapi.json` holds only lines where `AdminErrorDto` became `ApiErrorDto` (count the changed lines and count the lines that are not that rename: it must be zero).
4. If the frontend has a type or constant named after the old schema that reads oddly now (for example `AdminErrorBody`), leave its name alone: it is the admin screens' own type. Only the schema name it is checked against changes.

Verify: the command in the Verify section below leaves out the openapi step, because this batch changes `src/backend/openapi.json` on purpose. After it passes, also run `CV_OPENAPI_CHANGE=1 /home/lamter/omnicourses/.claude/worktrees/converge/converge/tools/verify.sh /home/lamter/omnicourses/.claude/worktrees/cv-build-bd omnicourse_cv_bd openapi`: it must print RESULT: ALL PASS (the committed file equals what the code generates). Regenerate the contract with `npx --yes npm@11.21.1 run build -w src/backend && npx --yes npm@11.21.1 run openapi -w src/backend`; never edit `openapi.json` by hand.

Nothing here is visible to a user: empty changeset. Off limits: `src/backend/src/ai/`, `src/backend/src/advisor/` beyond the rename of an import if one exists there (list it in the report if so).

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
8. `git diff 9a65989148420a6952cece326f010991036fcba5..HEAD -- src/backend/openapi.json | grep -E '^[+-]' | grep -v -E '^(\+\+\+|---)' | sed 's/ApiErrorDto/AdminErrorDto/g' | sort | uniq -c | awk '$1 % 2 == 1'` prints nothing (every removed line has the same added line once the name is mapped back). No other change in the contract.
9. `git grep -n AdminErrorDto` finds nothing in src, scripts, docs/analysis-and-design, AGENTS.md or README.md.
10. Run `CV_OPENAPI_CHANGE=1 /home/lamter/omnicourses/.claude/worktrees/converge/converge/tools/verify.sh /home/lamter/omnicourses/.claude/worktrees/cv-build-bd omnicourse_cv_bd openapi`.

Blocking: wrong or changed behaviour, a broken boundary, a lost or weakened test, an incomplete migration, a repo-rule violation, or a clearly simpler design that removes real complexity. Non-blocking: naming, wording, optional polish. Each finding: file, line, the problem, the concrete fix.

Write the review to /tmp/claude-1000/-home-lamter-omnicourses/ee2891ec-152a-4592-ad64-6ac8f4460668/scratchpad/batches/33-api-error-dto/review-ROUND.md (ROUND is the round number you are told, 1 if none) and return the structured verdict.