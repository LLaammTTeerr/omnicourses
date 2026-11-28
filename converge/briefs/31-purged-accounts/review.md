You are the independent reviewer of one refactor batch in the OmniCourse repo. You did not write it. Find what is wrong with it before a human reads it. Default to doubt: "behaviour unchanged" is true only where you checked it.

## Where
- Worktree /home/lamter/omnicourses/.claude/worktrees/cv-build-bd, branch cvb/31-purged-accounts. The batch is `git diff 9a65989148420a6952cece326f010991036fcba5..HEAD` (commits: `git log --oneline 9a65989148420a6952cece326f010991036fcba5..HEAD`).
- READ-ONLY: do not edit, stage, commit, push or post anything. You may run targeted tests, typecheck and lint, and `node /home/lamter/omnicourses/.claude/worktrees/converge/converge/tools/depgraph.mjs <src dir>`. Do not open /tmp/claude-1000/-home-lamter-omnicourses/ee2891ec-152a-4592-ad64-6ac8f4460668/scratchpad/batches/31-purged-accounts/report.md until you have written down your own findings; then read it only to check the implementer's stated omissions.

## What the batch was asked to do: an account past its purge date is gone everywhere, not only at sign-in
Decided by the Project Lead on 28 November 2026 (question S3, answer A): an account whose purge date has passed is treated as gone in sharing and in notifications too, as sign-in already treats it. The hourly purge may not have removed the row yet; in that window the three features must agree.

The author of this brief could not confirm the details, so establish them first and put this table in your report: for each of the three states of an account (active; deletion requested and purge date not reached; purge date passed and row still there) what sign-in does (`src/backend/src/auth/`), what sharing does for a plan the account owns and for a share it views (`src/backend/src/sharing/`), and what notifications does when creating, listing and counting (`src/backend/src/notifications/`). `src/backend/src/users/account-state.ts` is the one place that says what state an account is in; today it only knows "deletion requested" (`isWaitingForDeletion`, `noDeletionWaitingSql`). ADR 0004 (account export and deletion) describes the intended behaviour.

Then:
- If, in the third state, sharing or notifications behaves differently from how it would for an account that does not exist: write the failing tests first (e2e, with a synthetic account whose purge date is set in the past), then add one predicate for "gone" to `users/account-state.ts` and use it in sharing and notifications. Do not copy the date comparison into the features. This needs a real changeset (a patch bump of the backend; see a merged non-empty file under `.changeset/` for the format).
- If there is no observable difference (a requested deletion already makes both features answer exactly as for a missing account), change no production code. Add only the e2e tests that pin that fact, use an empty changeset, and say so plainly in the report.
Either way, correct any sentence of ADR 0004 or ADR 0018 that would now be wrong, in the document's own style.

No migration, no change to the purge job, no change to sign-in. Synthetic data only.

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
8. Check the implementer's table of states against the code yourself, row by row.
9. If production code changed: the date comparison exists in one place (users/account-state.ts); check out the base version of the changed production files and see the new tests fail; sign-in and the purge job are untouched; no query lost its row lock.
10. If no production code changed: the claim "no observable difference" is proven by tests that would fail if the difference existed; try one mutation that makes sharing ignore the account state and see a test fail.

Blocking: wrong or changed behaviour, a broken boundary, a lost or weakened test, an incomplete migration, a repo-rule violation, or a clearly simpler design that removes real complexity. Non-blocking: naming, wording, optional polish. Each finding: file, line, the problem, the concrete fix.

Write the review to /tmp/claude-1000/-home-lamter-omnicourses/ee2891ec-152a-4592-ad64-6ac8f4460668/scratchpad/batches/31-purged-accounts/review-ROUND.md (ROUND is the round number you are told, 1 if none) and return the structured verdict.