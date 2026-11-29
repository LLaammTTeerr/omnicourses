You are the independent reviewer of one refactor batch in the OmniCourse repo. You did not write it. Find what is wrong with it before a human reads it. Default to doubt: "behaviour unchanged" is true only where you checked it.

## Where
- Worktree /home/lamter/omnicourses/.claude/worktrees/cv-build-be, branch cvb/39-backend-single-owners. The batch is `git diff b867cd0af5d1658b1c8a495dc307e92011802034..HEAD` (commits: `git log --oneline b867cd0af5d1658b1c8a495dc307e92011802034..HEAD`).
- READ-ONLY: do not edit, stage, commit, push or post anything. You may run targeted tests, typecheck and lint, and `node /home/lamter/omnicourses/.claude/worktrees/converge/converge/tools/depgraph.mjs <src dir>`. Do not open /tmp/claude-1000/-home-lamter-omnicourses/ee2891ec-152a-4592-ad64-6ac8f4460668/scratchpad/batches/39-backend-single-owners/report.md until you have written down your own findings; then read it only to check the implementer's stated omissions.

## What the batch was asked to do: four small copies get one owner each
Source: /tmp/claude-1000/-home-lamter-omnicourses/ee2891ec-152a-4592-ad64-6ac8f4460668/scratchpad/survey-round3.md (a read-only survey of 29 November 2026), items 5 (backend part only), 6, 7 and 8 under "Agent-doable now". Read those four items first; each gives the facts with file and line, the smallest change and the proof. Confirm each fact in the code before you act on it. One commit per item. No behaviour changes anywhere.

1. Item 6, constraint names. `src/backend/src/curriculum-admin/curriculum-admin.service.ts` (about lines 299-302) keeps its own string copies of constraint names that the entities now declare, and its spec keeps a third copy. Export the three curriculum key names from their entity files and import them in the service and its spec. The plan-slot key lives in `plans/`: importing it would add a new cross-folder edge, so leave that one where it is. Name the sentence that is written twice (about lines 123 and 134) once.
2. Item 7, which credit column belongs to which group kind. Give it one helper in `src/backend/src/curriculum/curriculum-rules.ts` and use it in the admin check (`creditTotalMismatch`) and in the seed builder (`curriculum/seeds/clc-2025-shared.ts`). Do NOT change any file under `src/backend/src/rules/`: that line belongs to the rule engine and needs its owner's word. Say in the report that it is left.
3. Item 5, backend part: `src/backend/test/text-fields.e2e-spec.ts` re-declares `Account`, `authed` and `runSuffix`, which `src/backend/test/support/admin.ts` already has. Import them. Do not rename the support file and do not touch other specs.
4. Item 8: `docs/analysis-and-design/design-differences.md` (about line 30) still names `fetchAuditAsOf`, which no longer exists. Rewrite that cell to say what the dashboard does now (ADR 0013 describes it; read the dashboard code only to confirm, do not change it).

Proof for the whole batch: the specs the survey names pass unchanged apart from import lines, every count of the full check is the same before and after (run it once before you change anything and keep its COUNTS line), and `src/backend/openapi.json` does not change.

Verify: the command in the Verify section below leaves out the openapi step, because this batch changes `src/backend/openapi.json` on purpose. After it passes, also run `CV_OPENAPI_CHANGE=1 /home/lamter/omnicourses/.claude/worktrees/converge/converge/tools/verify.sh /home/lamter/omnicourses/.claude/worktrees/cv-build-be omnicourse_cv_be openapi`: it must print RESULT: ALL PASS (the committed file equals what the code generates). Regenerate the contract with `npx --yes npm@11.21.1 run build -w src/backend && npx --yes npm@11.21.1 run openapi -w src/backend`; never edit `openapi.json` by hand.

Nothing here is visible to a user: empty changeset. Off limits: `src/backend/src/rules/`, `src/backend/src/ai/`, `src/backend/src/advisor/`, `src/frontend/`.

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
8. Nothing under src/backend/src/rules/ or src/frontend/ changed. No new edge was added to scripts/layers.mjs.
9. For each moved name: one definition, the old copies gone, same string value as at the base (`git show b867cd0af5d1658b1c8a495dc307e92011802034:<path>`).
10. The credit-column helper gives, for every group kind, the same answer the two call sites computed before; run the specs the survey names.

Blocking: wrong or changed behaviour, a broken boundary, a lost or weakened test, an incomplete migration, a repo-rule violation, or a clearly simpler design that removes real complexity. Non-blocking: naming, wording, optional polish. Each finding: file, line, the problem, the concrete fix.

Write the review to /tmp/claude-1000/-home-lamter-omnicourses/ee2891ec-152a-4592-ad64-6ac8f4460668/scratchpad/batches/39-backend-single-owners/review-ROUND.md (ROUND is the round number you are told, 1 if none) and return the structured verdict.