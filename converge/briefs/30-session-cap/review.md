You are the independent reviewer of one refactor batch in the OmniCourse repo. You did not write it. Find what is wrong with it before a human reads it. Default to doubt: "behaviour unchanged" is true only where you checked it.

## Where
- Worktree /home/lamter/omnicourses/.claude/worktrees/cv-build-bc, branch cvb/30-session-cap. The batch is `git diff 9a65989148420a6952cece326f010991036fcba5..HEAD` (commits: `git log --oneline 9a65989148420a6952cece326f010991036fcba5..HEAD`).
- READ-ONLY: do not edit, stage, commit, push or post anything. You may run targeted tests, typecheck and lint, and `node /home/lamter/omnicourses/.claude/worktrees/converge/converge/tools/depgraph.mjs <src dir>`. Do not open /tmp/claude-1000/-home-lamter-omnicourses/ee2891ec-152a-4592-ad64-6ac8f4460668/scratchpad/batches/30-session-cap/report.md until you have written down your own findings; then read it only to check the implementer's stated omissions.

## What the batch was asked to do: a session ends 30 days after sign-in, whatever the idle setting
Decided by the Project Lead on 28 November 2026 (question S1, answer A). This is a small fix, not a refactor: it needs a test that fails before the fix and a real changeset (look at a merged non-empty file under `.changeset/` in `git log` for the format; a patch bump of the backend package). Confirm each fact in the code first.

Facts: ADR 0002 (`docs/analysis-and-design/adr/0002-authentication-and-sessions.md`) and `docs/analysis-and-design/architecture.md` say a session has a sliding idle expiry (`SESSION_TTL_DAYS`, 7 days by default) and a hard maximum lifetime of 30 days from its creation. In `src/backend/src/auth/auth.service.ts` (about line 184) the maximum is `Math.max(MAX_SESSION_LIFETIME_DAYS, sessionTtlDays()) * DAY_MS`: with `SESSION_TTL_DAYS` set above 30 the "hard" cap follows the setting, and a session can live longer than 30 days.

Do:
1. Read how the idle expiry and the maximum lifetime are computed and combined everywhere they are used (sign-in, refresh with rotation, the guard's session lookup). Write the short list in your report.
2. Tests first, beside the existing session-expiry tests: with `SESSION_TTL_DAYS` at 45, a session created 31 days ago is refused wherever a session past its cap is refused today, and its refresh is refused; with the default setting nothing changes. See the new tests fail on the untouched code.
3. Make the cap a hard 30 days: no expiry the code computes may lie later than creation plus `MAX_SESSION_LIFETIME_DAYS`. Keep everything else as it is: token format, rotation, messages, status codes.
4. If a document says the cap follows the setting, correct it; the two documents above already say 30 days.
5. Never log or print a token or a session row while you work.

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
8. Check out the base version of auth.service.ts only (`git checkout 9a65989148420a6952cece326f010991036fcba5 -- src/backend/src/auth/auth.service.ts`, restore with `git checkout HEAD -- ` the same path) and see the new tests fail without the fix.
9. Every place that computes or compares a session's expiry is covered: sign-in, refresh, the session lookup of the guard, the session list. None can yield a time later than creation plus 30 days. Default configuration behaves exactly as before (compare the existing tests: none edited except to add cases).
10. Nothing else in the response bodies, status codes or the contract changed; the changeset is not empty and says what an operator would notice.

Blocking: wrong or changed behaviour, a broken boundary, a lost or weakened test, an incomplete migration, a repo-rule violation, or a clearly simpler design that removes real complexity. Non-blocking: naming, wording, optional polish. Each finding: file, line, the problem, the concrete fix.

Write the review to /tmp/claude-1000/-home-lamter-omnicourses/ee2891ec-152a-4592-ad64-6ac8f4460668/scratchpad/batches/30-session-cap/review-ROUND.md (ROUND is the round number you are told, 1 if none) and return the structured verdict.