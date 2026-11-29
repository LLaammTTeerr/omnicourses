You are the independent reviewer of one refactor batch in the OmniCourse repo. You did not write it. Find what is wrong with it before a human reads it. Default to doubt: "behaviour unchanged" is true only where you checked it.

## Where
- Worktree /home/lamter/omnicourses/.claude/worktrees/cv-build-be, branch cvb/46-4xx-bodies-documented. The batch is `git diff ff87baca8bb7a68dc09b1ca56243d286f9508e10..HEAD` (commits: `git log --oneline ff87baca8bb7a68dc09b1ca56243d286f9508e10..HEAD`).
- READ-ONLY: do not edit, stage, commit, push or post anything. You may run targeted tests, typecheck and lint, and `node /home/lamter/omnicourses/.claude/worktrees/converge/converge/tools/depgraph.mjs <src dir>`. Do not open /tmp/claude-1000/-home-lamter-omnicourses/ee2891ec-152a-4592-ad64-6ac8f4460668/scratchpad/batches/46-4xx-bodies-documented/report.md until you have written down your own findings; then read it only to check the implementer's stated omissions.

## What the batch was asked to do: the contract documents the body of the last six 400 answers
Source: issue #265 (`gh issue view 265`), scope item "document the code on every route's 4xx responses". Pull requests #280 and #285 (merged) did the rest of that issue. Confirm each fact in the code before you act on it.

Facts, measured on this base commit: in `src/backend/openapi.json` six 4xx responses have no body schema, while every other 4xx response (about 220) has one:
- GET /api/academic-calendar 400
- GET /api/notifications 400
- PATCH /api/users/me 400
- GET /api/users/me/audit 400
- PUT /api/users/me/onboarding 400
- PUT /api/users/me/transcript 400
Each comes from an `@ApiBadRequestResponse({ description: ... })` with no `type`. At run time each of these answers already has the body `{ statusCode, code, message }` (the global filter of #285 gives every 4xx a code, and an e2e check proves it).

Do:
1. For each of the six, find out what body the route really answers for its 400 (send an invalid request in the existing e2e or unit setup, or read the code path; say which in your report) and document it with the DTO that fits. That is `ApiErrorDto` from `common/api-errors.ts` unless the answer carries more fields. Keep every description byte for byte. If one route can answer two different 400 shapes, document the wider one and say so in the report.
2. Make the gap impossible to reopen: a test over the committed `src/backend/openapi.json` that fails when any 4xx response of any operation has no `application/json` schema. First look for an existing test that already walks the contract's responses (the repo has contract tests and a spec that compares `openapi.json` with the generated one) and extend it; add a new spec only if none fits. Show that the test fails on the base commit's file and passes on yours.
3. Regenerate the contract (never edit it by hand). `git diff ff87baca8bb7a68dc09b1ca56243d286f9508e10..HEAD -- src/backend/openapi.json` must show only these six responses gaining content.
4. Nothing changes at run time: no status, code or message. No frontend change is needed; if the frontend contract specs list response schemas per route, update them only as far as they must follow.
5. Know this, and do not act on it: two open pull requests (#290 and #293) will later retype the 400 of PATCH /users/me and of GET /academic-calendar with `ValidationFailedDto`, a subclass of `ApiErrorDto`. On this base those answers do not carry the extra list yet, so `ApiErrorDto` is the right type here.

Off limits: `src/backend/src/rules/`, `src/backend/src/ai/`, `src/backend/src/advisor/`. This changes the published contract, so it gets a real changeset: `"@omnicourse/backend": patch` and one sentence (see a merged non-empty file under `.changeset/` in `git log` for the format).

Verify: the command in the Verify section below leaves out the openapi step, because this batch changes `src/backend/openapi.json` on purpose. After it passes, also run `CV_OPENAPI_CHANGE=1 /home/lamter/omnicourses/.claude/worktrees/converge/converge/tools/verify.sh /home/lamter/omnicourses/.claude/worktrees/cv-build-be omnicourse_cv_be openapi`: it must print RESULT: ALL PASS (the committed file equals what the code generates). Regenerate the contract with `npx --yes npm@11.21.1 run build -w src/backend && npx --yes npm@11.21.1 run openapi -w src/backend`; never edit `openapi.json` by hand.

## Boundaries it had to keep
- Fixed contract: routes, DTO fields and class names, status and error codes, response bodies, database columns, existing migration files, and src/backend/openapi.json byte for byte. What the rule engine decides does not change (AGENTS.md hard rule 1).
- Tests are the safety net: never delete, skip or weaken a test or an assertion. A test may move with the code it tests; its assertions stay. New logic gets a spec that would fail if the logic were wrong; a pure move needs none.
- Repo rules that bite: no code comments at all, no new dependency, no lockfile change, relative imports with a .js suffix in the backend, no magic numbers, English, Conventional Commits.
- Off limits (owned by an open pull request): everything under src/backend/src/advisor/ and src/backend/src/ai/ (PR #77). If the objective needs a one-line import-path change in one of these files because a module moved, make exactly that line and list it in your result.

## Check, in this order, and record what you checked
1. Behaviour: for every function, query, constant, type or template that moved, merged or was rewritten, compare old and new line by line. Name any difference in results, order, error text, SQL, lock mode, timing or rendered output.
2. Contract: `git diff ff87baca8bb7a68dc09b1ca56243d286f9508e10..HEAD -- src/backend/openapi.json src/backend/src/database/migrations package-lock.json` shows nothing it should not; no route, DTO field or class name, status or error code changed.
3. Tests: `git diff ff87baca8bb7a68dc09b1ca56243d286f9508e10..HEAD --stat -- '*.spec.ts' '*.e2e-spec.ts' '*.test.mjs'`. For each changed or deleted test file, confirm no `it(`, `test(` or `expect(` was lost or loosened; a moved test must be the same test. New logic has a test that fails when the logic is wrong (try to think of the mutation that would slip through).
4. Completeness: search src/, test/, scripts/, deploy/, .github/, docs/analysis-and-design, AGENTS.md, README.md for every name, path and import the batch retired. Nothing still points at them; the old and the new implementation do not coexist.
5. Structure: is the system simpler, or was the complexity only moved? Any new cross-folder import or cycle (compare the import graph with the base)? A wrapper, flag or parameter that only one caller understands? A smaller change that gets the same result?
6. Repo rules: no comments, no new dependency, .js import suffixes in the backend, names that say what things are, no magic numbers; `git log --format='%h %G? %s' ff87baca8bb7a68dc09b1ca56243d286f9508e10..HEAD` shows G for every commit and Conventional subjects; exactly one new file under .changeset/.
7. Scope: nothing outside the objective, nothing in the off-limits files beyond a listed one-line import change.
8. For each of the six routes, send an invalid request yourself (the e2e setup shows how) and compare the real body with the documented DTO: every field the body has is in the DTO, and every required field of the DTO is in the body. Name any mismatch, including a `message` that is a list where the DTO says string or the other way round.
9. The new or extended test: run it against the base commit's `openapi.json` (`git show ff87baca8bb7a68dc09b1ca56243d286f9508e10:src/backend/openapi.json`) and confirm it fails naming the six responses; run it on HEAD and confirm it passes. Think of a 4xx response it would still miss (a response with content but no schema, another media type, a `default` response) and say whether that matters.
10. `git diff ff87baca8bb7a68dc09b1ca56243d286f9508e10..HEAD -- src/backend/openapi.json` changes only those six responses; descriptions are byte for byte the same. Run `CV_OPENAPI_CHANGE=1 /home/lamter/omnicourses/.claude/worktrees/converge/converge/tools/verify.sh /home/lamter/omnicourses/.claude/worktrees/cv-build-be omnicourse_cv_be openapi`.
11. No runtime file changed behaviour: only decorators, the test, the contract file and the changeset.

Blocking: wrong or changed behaviour, a broken boundary, a lost or weakened test, an incomplete migration, a repo-rule violation, or a clearly simpler design that removes real complexity. Non-blocking: naming, wording, optional polish. Each finding: file, line, the problem, the concrete fix.

Write the review to /tmp/claude-1000/-home-lamter-omnicourses/ee2891ec-152a-4592-ad64-6ac8f4460668/scratchpad/batches/46-4xx-bodies-documented/review-ROUND.md (ROUND is the round number you are told, 1 if none) and return the structured verdict.