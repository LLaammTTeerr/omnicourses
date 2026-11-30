You are the independent reviewer of one refactor batch in the OmniCourse repo. You did not write it. Find what is wrong with it before a human reads it. Default to doubt: "behaviour unchanged" is true only where you checked it.

## Where
- Worktree /home/lamter/omnicourses/.claude/worktrees/cv-build-be, branch cvb/52-error-codes-tied. The batch is `git diff 40d9defab02f0ec0ddcd4de0f78464c13c3459d1..HEAD` (commits: `git log --oneline 40d9defab02f0ec0ddcd4de0f78464c13c3459d1..HEAD`).
- READ-ONLY: do not edit, stage, commit, push or post anything. You may run targeted tests, typecheck and lint, and `node /home/lamter/omnicourses/.claude/worktrees/converge/converge/tools/depgraph.mjs <src dir>`. Do not open /tmp/claude-1000/-home-lamter-omnicourses/ee2891ec-152a-4592-ad64-6ac8f4460668/scratchpad/batches/52-error-codes-tied/report.md until you have written down your own findings; then read it only to check the implementer's stated omissions.

## What the batch was asked to do: the frontend's error codes and term months are tied to the backend's by a test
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

## Boundaries it had to keep
- Fixed contract: routes, DTO fields and class names, status and error codes, response bodies, database columns, existing migration files, and src/backend/openapi.json byte for byte. What the rule engine decides does not change (AGENTS.md hard rule 1).
- Tests are the safety net: never delete, skip or weaken a test or an assertion. A test may move with the code it tests; its assertions stay. New logic gets a spec that would fail if the logic were wrong; a pure move needs none.
- Repo rules that bite: no code comments at all, no new dependency, no lockfile change, relative imports with a .js suffix in the backend, no magic numbers, English, Conventional Commits.
- Off limits (owned by an open pull request): everything under src/backend/src/advisor/ and src/backend/src/ai/ (PR #77). If the objective needs a one-line import-path change in one of these files because a module moved, make exactly that line and list it in your result.

## Check, in this order, and record what you checked
1. Behaviour: for every function, query, constant, type or template that moved, merged or was rewritten, compare old and new line by line. Name any difference in results, order, error text, SQL, lock mode, timing or rendered output.
2. Contract: `git diff 40d9defab02f0ec0ddcd4de0f78464c13c3459d1..HEAD -- src/backend/openapi.json src/backend/src/database/migrations package-lock.json` shows nothing it should not; no route, DTO field or class name, status or error code changed.
3. Tests: `git diff 40d9defab02f0ec0ddcd4de0f78464c13c3459d1..HEAD --stat -- '*.spec.ts' '*.e2e-spec.ts' '*.test.mjs'`. For each changed or deleted test file, confirm no `it(`, `test(` or `expect(` was lost or loosened; a moved test must be the same test. New logic has a test that fails when the logic is wrong (try to think of the mutation that would slip through).
4. Completeness: search src/, test/, scripts/, deploy/, .github/, docs/analysis-and-design, AGENTS.md, README.md for every name, path and import the batch retired. Nothing still points at them; the old and the new implementation do not coexist.
5. Structure: is the system simpler, or was the complexity only moved? Any new cross-folder import or cycle (compare the import graph with the base)? A wrapper, flag or parameter that only one caller understands? A smaller change that gets the same result?
6. Repo rules: no comments, no new dependency, .js import suffixes in the backend, names that say what things are, no magic numbers; `git log --format='%h %G? %s' 40d9defab02f0ec0ddcd4de0f78464c13c3459d1..HEAD` shows G for every commit and Conventional subjects; exactly one new file under .changeset/.
7. Scope: nothing outside the objective, nothing in the off-limits files beyond a listed one-line import change.
8. Run the two mutations yourself: rename one backend code constant's value, and mistype one frontend code; each must fail the new test, and the test must name the code. Restore the files; leave the worktree clean.
9. Every request that could be answered before is answered with the same status, code and message: compare the changed backend throw sites line by line with the base, and `git diff 40d9defab02f0ec0ddcd4de0f78464c13c3459d1..HEAD -- src/backend/openapi.json` is empty.
10. The frontend compares codes only through the lists (search for remaining string literals compared with `code` in src/frontend/src, outside specs, and name any that is left and why).
11. The cross-tier test uses a mechanism the repo already had; no new import edge between the two workspaces that `scripts/layers.mjs` or the build would not allow. `node scripts/lint.mjs` passes.

Blocking: wrong or changed behaviour, a broken boundary, a lost or weakened test, an incomplete migration, a repo-rule violation, or a clearly simpler design that removes real complexity. Non-blocking: naming, wording, optional polish. Each finding: file, line, the problem, the concrete fix.

Write the review to /tmp/claude-1000/-home-lamter-omnicourses/ee2891ec-152a-4592-ad64-6ac8f4460668/scratchpad/batches/52-error-codes-tied/review-ROUND.md (ROUND is the round number you are told, 1 if none) and return the structured verdict.