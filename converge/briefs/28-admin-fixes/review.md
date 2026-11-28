You are the independent reviewer of one refactor batch in the OmniCourse repo. You did not write it. Find what is wrong with it before a human reads it. Default to doubt: "behaviour unchanged" is true only where you checked it.

## Where
- Worktree /home/lamter/omnicourses/.claude/worktrees/cv-build-be, branch cvb/28-admin-fixes. The batch is `git diff 9a65989148420a6952cece326f010991036fcba5..HEAD` (commits: `git log --oneline 9a65989148420a6952cece326f010991036fcba5..HEAD`).
- READ-ONLY: do not edit, stage, commit, push or post anything. You may run targeted tests, typecheck and lint, and `node /home/lamter/omnicourses/.claude/worktrees/converge/converge/tools/depgraph.mjs <src dir>`. Do not open /tmp/claude-1000/-home-lamter-omnicourses/ee2891ec-152a-4592-ad64-6ac8f4460668/scratchpad/batches/28-admin-fixes/report.md until you have written down your own findings; then read it only to check the implementer's stated omissions.

## What the batch was asked to do: two gaps in the admin screens
Source: issue #241 (two points about the admin screens, which the builder of those screens decides) and `src/frontend/src/admin/references.spec.ts`. These are small fixes, so unlike most batches of this work they change what a user sees: each needs a test that fails before the fix, and the pull request carries a real changeset (look at a merged non-empty file under `.changeset/` in `git log` for the format and the package name; a patch bump of the frontend).

Fix 1. The import screen and grant changes.
Facts to confirm: the curriculum and the calendar admin screens reload their program list when the signed-in administrator's grants change, through `reloadProgramsOnGrantChange` (find it under `src/frontend/src/admin/`). `ImportAdmin.vue` has the same program picker but never calls it, so an administrator who is given a new program while the import screen is open does not see it there until they reload the page.
Do: write the failing test first in the import screen's spec (grants change, then the program list is asked for again and the new program can be chosen), then make the import screen use the same function as the other two screens. Change as few lines of `ImportAdmin.vue` as possible and nothing in its template buttons: an open issue of the frontend owner (#270) will edit that part.

Fix 2. Three server sentences the admin screens cannot parse.
Facts to confirm: when a delete or change is refused because something still refers to the item, the API answers 409 with a sentence that names what refers to it. `src/frontend/src/admin/errors.ts` turns the known sentences into the page's language. `src/frontend/src/admin/references.spec.ts` lists three kinds it cannot parse as known gaps ("overflow rules", "combined-minimum rules" and a counting rule), so an administrator on a Vietnamese page sees the English sentence.
Do: find in the backend exactly which sentences are sent for those three kinds (`src/backend/src/curriculum-admin/references.ts` and its callers; read only). Add the three cases to `errors.ts` in the style of the existing ones, with Vietnamese and English wording in the admin message catalogue that matches the wording of the neighbouring reference messages. Turn the three known gaps in `references.spec.ts` into normal cases, so the spec now fails if one of them is not handled. If the list of known gaps is then empty, remove the list and the code that only served it.

Do not touch: `AdminView.vue`, `csv-file.ts`, `CurriculumAdmin.vue` (it is being split in another batch), the backend, anything under `dashboard/`.
Issue #154 (per-field validation messages in English) is a different, larger gap: do not try to fix it here; say in the report that it stays open.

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
8. For each fix, check out the base version of the production file only (`git checkout 9a65989148420a6952cece326f010991036fcba5 -- <file>`, then restore with `git checkout HEAD -- <file>`) and see the new test fail without the fix.
9. The three sentences: compare the patterns in errors.ts with the exact strings the backend builds (src/backend/src/curriculum-admin/references.ts and its callers), including plural forms and counts. A pattern that cannot match the real sentence is blocking.
10. The Vietnamese and English wording exists for all three, reads like the neighbouring reference messages, and the message-catalogue parity spec passes.
11. `git diff 9a65989148420a6952cece326f010991036fcba5..HEAD --stat` touches nothing in AdminView.vue, csv-file.ts, CurriculumAdmin.vue, the backend or dashboard/. The changeset is not empty and names the frontend package with a patch bump.

Blocking: wrong or changed behaviour, a broken boundary, a lost or weakened test, an incomplete migration, a repo-rule violation, or a clearly simpler design that removes real complexity. Non-blocking: naming, wording, optional polish. Each finding: file, line, the problem, the concrete fix.

Write the review to /tmp/claude-1000/-home-lamter-omnicourses/ee2891ec-152a-4592-ad64-6ac8f4460668/scratchpad/batches/28-admin-fixes/review-ROUND.md (ROUND is the round number you are told, 1 if none) and return the structured verdict.