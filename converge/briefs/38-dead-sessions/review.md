You are the independent reviewer of one refactor batch in the OmniCourse repo. You did not write it. Find what is wrong with it before a human reads it. Default to doubt: "behaviour unchanged" is true only where you checked it.

## Where
- Worktree /home/lamter/omnicourses/.claude/worktrees/cv-build-bd, branch cvb/38-dead-sessions. The batch is `git diff b867cd0af5d1658b1c8a495dc307e92011802034..HEAD` (commits: `git log --oneline b867cd0af5d1658b1c8a495dc307e92011802034..HEAD`).
- READ-ONLY: do not edit, stage, commit, push or post anything. You may run targeted tests, typecheck and lint, and `node /home/lamter/omnicourses/.claude/worktrees/converge/converge/tools/depgraph.mjs <src dir>`. Do not open /tmp/claude-1000/-home-lamter-omnicourses/ee2891ec-152a-4592-ad64-6ac8f4460668/scratchpad/batches/38-dead-sessions/report.md until you have written down your own findings; then read it only to check the implementer's stated omissions.

## What the batch was asked to do: session rows that can no longer sign anyone in are removed every hour
Source: issue #240 ("Session rows are removed only at the next sign-in"), taken on the builder's recommendation, which the Project Lead allowed for small calls on 28 November 2026. A small fix with tests that fail before it. Confirm each fact first.

Facts: `src/backend/src/auth/auth.service.ts` deletes a user's expired session rows only when that user signs in again (`this.sessions.delete({ userId, expiresAt: LessThanOrEqual(now) })`). The rows of a user who never returns stay until the account is purged. `src/backend/src/account/account-purge.service.ts` already runs one hourly job (`setInterval`, `HOUR_MS`) for accounts past their deletion deadline, with its failures logged through `logFailure`.

Do:
1. Decide exactly which rows are dead, by reading every place that reads a session row (sign-in, the guard's lookup, refresh and its 30-second grace for the previous token, sign-out, the session list, revocation from another device, account deletion): a row whose `expires_at` has passed, and a row older than the 30-day maximum lifetime, can never sign anyone in. For revoked rows, check whether anything still needs the row after revocation (the grace tests are in `src/backend/test/auth.e2e-spec.ts`); delete them too only if nothing does, and say what you found. Put the list in the report.
2. Tests first: unit tests with the clock the auth tests already use, and one e2e test (rows of each kind; the dead ones are gone after the job runs, the live ones stay, and a live session still works). See them fail on the untouched code.
3. The auth module owns sessions: add one method there that deletes dead rows and returns how many. The existing hourly job calls it; do not start a second timer. A failure is logged with `logFailure` and never stops the account purge or the next run. Log the count only, never a token, a hash or a user id.
4. The delete at sign-in stays as it is.
5. Docs: one sentence in ADR 0002 (sessions) and in the auth row of `docs/analysis-and-design/architecture.md`.
No migration, no new dependency.

Verify: the command in the Verify section below leaves out the openapi step, because this batch changes `src/backend/openapi.json` on purpose. After it passes, also run `CV_OPENAPI_CHANGE=1 /home/lamter/omnicourses/.claude/worktrees/converge/converge/tools/verify.sh /home/lamter/omnicourses/.claude/worktrees/cv-build-bd omnicourse_cv_bd openapi`: it must print RESULT: ALL PASS (the committed file equals what the code generates). Regenerate the contract with `npx --yes npm@11.21.1 run build -w src/backend && npx --yes npm@11.21.1 run openapi -w src/backend`; never edit `openapi.json` by hand.

An operator-visible change only: an empty changeset, and say in the report what an operator will see in the log.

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
8. Which rows are deleted: check the implementer's list against every reader of a session row yourself. A row that could still authenticate, or that the refresh grace or the revocation checks still need, must never be deleted. Run the auth e2e spec.
9. Check out the base version of the production files only and see the new tests fail; restore.
10. The job: one timer; a failure in the session clean-up does not stop the account purge and the other way round; nothing but a count is logged.

Blocking: wrong or changed behaviour, a broken boundary, a lost or weakened test, an incomplete migration, a repo-rule violation, or a clearly simpler design that removes real complexity. Non-blocking: naming, wording, optional polish. Each finding: file, line, the problem, the concrete fix.

Write the review to /tmp/claude-1000/-home-lamter-omnicourses/ee2891ec-152a-4592-ad64-6ac8f4460668/scratchpad/batches/38-dead-sessions/review-ROUND.md (ROUND is the round number you are told, 1 if none) and return the structured verdict.