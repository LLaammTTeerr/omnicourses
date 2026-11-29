You are the independent reviewer of one refactor batch in the OmniCourse repo. You did not write it. Find what is wrong with it before a human reads it. Default to doubt: "behaviour unchanged" is true only where you checked it.

## Where
- Worktree /home/lamter/omnicourses/.claude/worktrees/cv-build-fb, branch cvb/45-admin-parts-nits. The batch is `git diff a815b90abebb6dd5760d3283da5c2b6e251bb63f..HEAD` (commits: `git log --oneline a815b90abebb6dd5760d3283da5c2b6e251bb63f..HEAD`).
- READ-ONLY: do not edit, stage, commit, push or post anything. You may run targeted tests, typecheck and lint, and `node /home/lamter/omnicourses/.claude/worktrees/converge/converge/tools/depgraph.mjs <src dir>`. Do not open /tmp/claude-1000/-home-lamter-omnicourses/ee2891ec-152a-4592-ad64-6ac8f4460668/scratchpad/batches/45-admin-parts-nits/report.md until you have written down your own findings; then read it only to check the implementer's stated omissions.

## What the batch was asked to do: two remarks from the review of the curriculum editor split
Source: two optional remarks a human reviewer left when approving pull request #281 (the split of `CurriculumAdmin.vue` into parts, now merged). Quoted:
- "`RequirementGroups.vue`'s rules `.admin-section .card-head .head-acts` and `.admin-section .admin-groups tr.noted > *` depend on the parent's `.admin-section` class; they work today, but the part would lose them if used elsewhere."
- "`const close = asking.close;` and `const cancel = asking.cancel;` are now one-line aliases with blank lines between them; they could join the destructuring of `asking`."

Confirm each in the code as it is now (`src/frontend/src/admin/RequirementGroups.vue`, `src/frontend/src/admin/CurriculumAdmin.vue`). One commit per remark. Nothing a user sees may change.

1. `CurriculumAdmin.vue`: take `close` and `cancel` from `asking` in one statement, where the file style allows (if `asking` itself comes from a call whose result is destructured or used as an object elsewhere, keep that as it is and write one line for the two names). The template and every caller keep working unchanged.
2. `RequirementGroups.vue`: the two scoped rules name `.admin-section`, a class that only an ancestor in the parent's template has. Make the part self-contained: its rules name only classes its own template has. The rendered result must be identical. Prove it with computed styles, before and after, of every element the two rules select (the `.head-acts` box in the card head, and each cell of a `tr.noted` row), in the browser test setup the repo already has (the admin browser spec shows how a screen is mounted in a real browser), in the light and the dark theme, and at a narrow width if a media rule touches these elements. Do the comparison with a temporary test or script that you do not commit; put its numbers in your report. If dropping the prefix changes a computed value because another rule then wins, do not force it: keep the same strength with the part's own classes only, or leave that rule as it is and say why in the report.

Do not touch: `AdminView.vue`, `csv-file.ts`, the template of `ImportAdmin.vue`, anything under `dashboard/`, the backend, any spec's existing lines. Nothing here is visible to a user: empty changeset.

Verify: the command in the Verify section below leaves out the openapi step, because the layers below this one change `src/backend/openapi.json` and the step would compare with `main`. This batch must not change that file: `git diff a815b90abebb6dd5760d3283da5c2b6e251bb63f..HEAD -- src/backend/openapi.json` must be empty.

## Boundaries it had to keep
- Fixed contract: routes, DTO fields and class names, status and error codes, response bodies, database columns, existing migration files, and src/backend/openapi.json byte for byte. What the rule engine decides does not change (AGENTS.md hard rule 1).
- Tests are the safety net: never delete, skip or weaken a test or an assertion. A test may move with the code it tests; its assertions stay. New logic gets a spec that would fail if the logic were wrong; a pure move needs none.
- Repo rules that bite: no code comments at all, no new dependency, no lockfile change, relative imports with a .js suffix in the backend, no magic numbers, English, Conventional Commits.
- Off limits (owned by an open pull request): everything under src/backend/src/advisor/ and src/backend/src/ai/ (PR #77). If the objective needs a one-line import-path change in one of these files because a module moved, make exactly that line and list it in your result.

## Check, in this order, and record what you checked
1. Behaviour: for every function, query, constant, type or template that moved, merged or was rewritten, compare old and new line by line. Name any difference in results, order, error text, SQL, lock mode, timing or rendered output.
2. Contract: `git diff a815b90abebb6dd5760d3283da5c2b6e251bb63f..HEAD -- src/backend/openapi.json src/backend/src/database/migrations package-lock.json` shows nothing it should not; no route, DTO field or class name, status or error code changed.
3. Tests: `git diff a815b90abebb6dd5760d3283da5c2b6e251bb63f..HEAD --stat -- '*.spec.ts' '*.e2e-spec.ts' '*.test.mjs'`. For each changed or deleted test file, confirm no `it(`, `test(` or `expect(` was lost or loosened; a moved test must be the same test. New logic has a test that fails when the logic is wrong (try to think of the mutation that would slip through).
4. Completeness: search src/, test/, scripts/, deploy/, .github/, docs/analysis-and-design, AGENTS.md, README.md for every name, path and import the batch retired. Nothing still points at them; the old and the new implementation do not coexist.
5. Structure: is the system simpler, or was the complexity only moved? Any new cross-folder import or cycle (compare the import graph with the base)? A wrapper, flag or parameter that only one caller understands? A smaller change that gets the same result?
6. Repo rules: no comments, no new dependency, .js import suffixes in the backend, names that say what things are, no magic numbers; `git log --format='%h %G? %s' a815b90abebb6dd5760d3283da5c2b6e251bb63f..HEAD` shows G for every commit and Conventional subjects; exactly one new file under .changeset/.
7. Scope: nothing outside the objective, nothing in the off-limits files beyond a listed one-line import change.
8. Remark 2: do not trust the report's numbers. Mount the curriculum editor yourself in the browser test setup at the base (`git stash` is forbidden; use `git worktree`-free means such as `git show a815b90abebb6dd5760d3283da5c2b6e251bb63f:<path>` into a temporary file, or compare against the base in a temporary copy) and at HEAD, and compare the computed styles of the `.head-acts` box and of every cell of a `tr.noted` row, in both themes. Name any property that differs. Also check which other rules in the shared sheets and in the parent select the same elements, and say why the result cannot change.
9. Remark 1: the two names resolve to the same functions as before; the template and the spec are untouched.
10. `git diff a815b90abebb6dd5760d3283da5c2b6e251bb63f..HEAD --stat` shows only `RequirementGroups.vue`, `CurriculumAdmin.vue` and the changeset file. No spec changed.

Blocking: wrong or changed behaviour, a broken boundary, a lost or weakened test, an incomplete migration, a repo-rule violation, or a clearly simpler design that removes real complexity. Non-blocking: naming, wording, optional polish. Each finding: file, line, the problem, the concrete fix.

Write the review to /tmp/claude-1000/-home-lamter-omnicourses/ee2891ec-152a-4592-ad64-6ac8f4460668/scratchpad/batches/45-admin-parts-nits/review-ROUND.md (ROUND is the round number you are told, 1 if none) and return the structured verdict.