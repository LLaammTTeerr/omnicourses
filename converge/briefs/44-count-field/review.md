You are the independent reviewer of one refactor batch in the OmniCourse repo. You did not write it. Find what is wrong with it before a human reads it. Default to doubt: "behaviour unchanged" is true only where you checked it.

## Where
- Worktree /home/lamter/omnicourses/.claude/worktrees/cv-build-be, branch cvb/44-count-field. The batch is `git diff 0f87a088ff8466e7bdaef755805adcaeaa37d746..HEAD` (commits: `git log --oneline 0f87a088ff8466e7bdaef755805adcaeaa37d746..HEAD`).
- READ-ONLY: do not edit, stage, commit, push or post anything. You may run targeted tests, typecheck and lint, and `node /home/lamter/omnicourses/.claude/worktrees/converge/converge/tools/depgraph.mjs <src dir>`. Do not open /tmp/claude-1000/-home-lamter-omnicourses/ee2891ec-152a-4592-ad64-6ac8f4460668/scratchpad/batches/44-count-field/report.md until you have written down your own findings; then read it only to check the implementer's stated omissions.

## What the batch was asked to do: one decorator for a whole number from 0 or null, one owner for the integer maximum
Source: /tmp/claude-1000/-home-lamter-omnicourses/ee2891ec-152a-4592-ad64-6ac8f4460668/scratchpad/survey-round3.md (a read-only survey of 29 November 2026), item 3 under "Agent-doable now". Read it first, then confirm every fact in the code as it is now (the layer below this one changed `common/field-validators.ts` and the admin DTOs' documentation, so lines have moved).

Facts: `src/backend/src/curriculum-admin/catalog-admin.dto.ts` stacks the same decorators eight times, for the four period fields of the create and of the update DTO (`ApiProperty`, `ifSet`, `IsInt`, `Min(0)`, `StorableInteger`). `CreditTotalField` in `curriculum-admin.dto.ts` is the same stack built once, and `program-admin.dto.ts` imports it from that sibling DTO file. `src/backend/src/onboarding/onboarding.dto.ts` keeps its own copy of the largest storable integer, which `common/column-limits.ts` already owns as `MAX_INTEGER`.

Do:
1. Move the composite to `common/field-validators.ts`, beside `StorableInteger`. It takes the `ApiProperty` options, because the period fields document `type: Number` and the totals `'integer'`: each field must keep exactly the documentation it has. Use it for the eight period fields and for the total fields; `program-admin.dto.ts` then imports it from `common/`, not from a sibling DTO file.
2. `onboarding.dto.ts` imports `MAX_INTEGER` instead of keeping its copy (check what the layers below did to that constant's name there; keep one definition).
3. The decorators must apply in the same order as today for every field, because the order of the validation sentences and of the `fieldErrors` entries follows it, and an e2e test pins that order.

Proof: `src/backend/openapi.json` is byte-identical to the base of this batch; the DTO specs (`catalog-admin.dto.spec.ts`, `curriculum-admin.dto.spec.ts`, `program-admin.dto.spec.ts`, the onboarding DTO spec) pass with no edited line (their own literal for the maximum is a deliberate independent pin: keep it); the spec that compares validation answers with the base (`common/field-errors.spec.ts`) passes unedited; every count of the full check is the same before and after.

Nothing here is visible to a user: empty changeset. Off limits: `src/backend/src/rules/`, `src/backend/src/ai/`, `src/backend/src/advisor/`, the frontend.

Verify: the command in the Verify section below leaves out the openapi step, because this batch changes `src/backend/openapi.json` on purpose. After it passes, also run `CV_OPENAPI_CHANGE=1 /home/lamter/omnicourses/.claude/worktrees/converge/converge/tools/verify.sh /home/lamter/omnicourses/.claude/worktrees/cv-build-be omnicourse_cv_be openapi`: it must print RESULT: ALL PASS (the committed file equals what the code generates). Regenerate the contract with `npx --yes npm@11.21.1 run build -w src/backend && npx --yes npm@11.21.1 run openapi -w src/backend`; never edit `openapi.json` by hand.

## Boundaries it had to keep
- Fixed contract: routes, DTO fields and class names, status and error codes, response bodies, database columns, existing migration files, and src/backend/openapi.json byte for byte. What the rule engine decides does not change (AGENTS.md hard rule 1).
- Tests are the safety net: never delete, skip or weaken a test or an assertion. A test may move with the code it tests; its assertions stay. New logic gets a spec that would fail if the logic were wrong; a pure move needs none.
- Repo rules that bite: no code comments at all, no new dependency, no lockfile change, relative imports with a .js suffix in the backend, no magic numbers, English, Conventional Commits.
- Off limits (owned by an open pull request): everything under src/backend/src/advisor/ and src/backend/src/ai/ (PR #77). If the objective needs a one-line import-path change in one of these files because a module moved, make exactly that line and list it in your result.

## Check, in this order, and record what you checked
1. Behaviour: for every function, query, constant, type or template that moved, merged or was rewritten, compare old and new line by line. Name any difference in results, order, error text, SQL, lock mode, timing or rendered output.
2. Contract: `git diff 0f87a088ff8466e7bdaef755805adcaeaa37d746..HEAD -- src/backend/openapi.json src/backend/src/database/migrations package-lock.json` shows nothing it should not; no route, DTO field or class name, status or error code changed.
3. Tests: `git diff 0f87a088ff8466e7bdaef755805adcaeaa37d746..HEAD --stat -- '*.spec.ts' '*.e2e-spec.ts' '*.test.mjs'`. For each changed or deleted test file, confirm no `it(`, `test(` or `expect(` was lost or loosened; a moved test must be the same test. New logic has a test that fails when the logic is wrong (try to think of the mutation that would slip through).
4. Completeness: search src/, test/, scripts/, deploy/, .github/, docs/analysis-and-design, AGENTS.md, README.md for every name, path and import the batch retired. Nothing still points at them; the old and the new implementation do not coexist.
5. Structure: is the system simpler, or was the complexity only moved? Any new cross-folder import or cycle (compare the import graph with the base)? A wrapper, flag or parameter that only one caller understands? A smaller change that gets the same result?
6. Repo rules: no comments, no new dependency, .js import suffixes in the backend, names that say what things are, no magic numbers; `git log --format='%h %G? %s' 0f87a088ff8466e7bdaef755805adcaeaa37d746..HEAD` shows G for every commit and Conventional subjects; exactly one new file under .changeset/.
7. Scope: nothing outside the objective, nothing in the off-limits files beyond a listed one-line import change.
8. `git diff 0f87a088ff8466e7bdaef755805adcaeaa37d746..HEAD -- src/backend/openapi.json` is empty, and you regenerated it yourself to see that.
9. For each of the period and total fields: the same decorators in the same order as at the base (`git show 0f87a088ff8466e7bdaef755805adcaeaa37d746:<path>`); send an invalid value through the DTO (the specs do) and confirm the message list and the fieldErrors entries are in the same order with the same values.
10. No spec line was edited (`git diff 0f87a088ff8466e7bdaef755805adcaeaa37d746..HEAD --stat -- '*.spec.ts' '*.e2e-spec.ts'` shows only import lines, or nothing). One definition of the integer maximum remains in production code.

Blocking: wrong or changed behaviour, a broken boundary, a lost or weakened test, an incomplete migration, a repo-rule violation, or a clearly simpler design that removes real complexity. Non-blocking: naming, wording, optional polish. Each finding: file, line, the problem, the concrete fix.

Write the review to /tmp/claude-1000/-home-lamter-omnicourses/ee2891ec-152a-4592-ad64-6ac8f4460668/scratchpad/batches/44-count-field/review-ROUND.md (ROUND is the round number you are told, 1 if none) and return the structured verdict.