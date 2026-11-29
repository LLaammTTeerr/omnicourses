You are the independent reviewer of one refactor batch in the OmniCourse repo. You did not write it. Find what is wrong with it before a human reads it. Default to doubt: "behaviour unchanged" is true only where you checked it.

## Where
- Worktree /home/lamter/omnicourses/.claude/worktrees/cv-build-fb, branch cvb/40-lint-leftovers. The batch is `git diff b867cd0af5d1658b1c8a495dc307e92011802034..HEAD` (commits: `git log --oneline b867cd0af5d1658b1c8a495dc307e92011802034..HEAD`).
- READ-ONLY: do not edit, stage, commit, push or post anything. You may run targeted tests, typecheck and lint, and `node /home/lamter/omnicourses/.claude/worktrees/converge/converge/tools/depgraph.mjs <src dir>`. Do not open /tmp/claude-1000/-home-lamter-omnicourses/ee2891ec-152a-4592-ad64-6ac8f4460668/scratchpad/batches/40-lint-leftovers/report.md until you have written down your own findings; then read it only to check the implementer's stated omissions.

## What the batch was asked to do: the lint script loses an unused export and a second copy of its ratchet
Source: /tmp/claude-1000/-home-lamter-omnicourses/ee2891ec-152a-4592-ad64-6ac8f4460668/scratchpad/survey-round3.md, item 4 under "Agent-doable now". Read it first and confirm the facts in `scripts/lint.mjs`.

Facts: `observedLayerData` (about lines 629-642) is exported and nothing imports it; it repeats the edge rules of the check functions. `checkFrontendLayers` (about lines 443-468) has its own copy of the "listed but no longer seen" loop that `checkEdgeRatchet` (about lines 397-420) already holds.

Do:
1. Delete `observedLayerData` (confirm with a search of the whole repository, docs included, that nothing uses or names it; correct a doc that names it).
2. Make `checkFrontendLayers` use the one ratchet loop, if and only if every message it prints stays character for character the same. If the messages cannot stay the same, leave it and say why.
3. Change no rule: nothing that passed may fail, nothing that failed may pass, and no message changes.

Proof: before you change anything, save the output of `node scripts/lint.mjs` on the clean tree and on one planted violation of every rule (use the cases of `scripts/lint.test.mjs` to see how each rule is triggered; plant them in a scratch copy of the tree outside the repo, or one at a time with `git checkout` after each). After the change the outputs are identical, and `node --test scripts/lint.test.mjs` passes with the same number of tests, none edited.

Lint is one of the checks every pull request must pass, so say plainly in the report that what passes and what fails did not change, with the evidence.
Nothing here is visible to a user: empty changeset. Touch only `scripts/lint.mjs`, a doc that names the removed export, and the changeset.

Verify: the command in the Verify section below leaves out the openapi step, because this batch changes `src/backend/openapi.json` on purpose. After it passes, also run `CV_OPENAPI_CHANGE=1 /home/lamter/omnicourses/.claude/worktrees/converge/converge/tools/verify.sh /home/lamter/omnicourses/.claude/worktrees/cv-build-fb omnicourse_cv_fb openapi`: it must print RESULT: ALL PASS (the committed file equals what the code generates). Regenerate the contract with `npx --yes npm@11.21.1 run build -w src/backend && npx --yes npm@11.21.1 run openapi -w src/backend`; never edit `openapi.json` by hand.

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
8. Re-make the proof yourself: for at least six rules, plant a violation (temporary edit, restored with `git checkout`), and compare the output of `node scripts/lint.mjs` at the base commit's script (`git show b867cd0af5d1658b1c8a495dc307e92011802034:scripts/lint.mjs > /tmp/…` outside the repo is fine) with HEAD's: identical text. `scripts/lint.test.mjs` is unchanged and passes.
9. `git diff b867cd0af5d1658b1c8a495dc307e92011802034..HEAD --stat` touches only scripts/lint.mjs, the changeset, and at most a doc line.

Blocking: wrong or changed behaviour, a broken boundary, a lost or weakened test, an incomplete migration, a repo-rule violation, or a clearly simpler design that removes real complexity. Non-blocking: naming, wording, optional polish. Each finding: file, line, the problem, the concrete fix.

Write the review to /tmp/claude-1000/-home-lamter-omnicourses/ee2891ec-152a-4592-ad64-6ac8f4460668/scratchpad/batches/40-lint-leftovers/review-ROUND.md (ROUND is the round number you are told, 1 if none) and return the structured verdict.