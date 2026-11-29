You are the independent reviewer of one refactor batch in the OmniCourse repo. You did not write it. Find what is wrong with it before a human reads it. Default to doubt: "behaviour unchanged" is true only where you checked it.

## Where
- Worktree /home/lamter/omnicourses/.claude/worktrees/cv-build-bd, branch cvb/42-service-field-errors. The batch is `git diff 0f87a088ff8466e7bdaef755805adcaeaa37d746..HEAD` (commits: `git log --oneline 0f87a088ff8466e7bdaef755805adcaeaa37d746..HEAD`).
- READ-ONLY: do not edit, stage, commit, push or post anything. You may run targeted tests, typecheck and lint, and `node /home/lamter/omnicourses/.claude/worktrees/converge/converge/tools/depgraph.mjs <src dir>`. Do not open /tmp/claude-1000/-home-lamter-omnicourses/ee2891ec-152a-4592-ad64-6ac8f4460668/scratchpad/batches/42-service-field-errors/report.md until you have written down your own findings; then read it only to check the implementer's stated omissions.

## What the batch was asked to do: the validation sentences services build themselves name their field and rule too
Source: issue #154 (`gh issue view 154`) and the independent review of the layer below this one. Confirm each fact in the code before you act on it.

Facts:
- The layer below made the strict body pipe (`src/backend/src/common/api-requests.ts`) answer one more list on a 400, `fieldErrors` (each entry: `field`, `rule`, `each`, `values`, `message`), described by DTO classes in the contract. The admin screens word each rule in the page language (`src/frontend/src/admin/errors.ts`, `problem.ts`, `messages/shared.ts`) and fall back to the English sentence for a rule they do not know.
- What is left of #154: validation answers that services and path pipes build themselves still carry only an English sentence, so the admin screens show English. The review listed: `curriculum-admin/admin-lookups.ts` (course-code format), `curriculum-admin/curriculum-admin.service.ts` (a credit total that does not fit the group kind, a prerequisite listed twice, a prerequisite outside the curriculum), `academic-calendar/academic-calendar.service.ts` (date order and the start and end date problems), `common/api-requests.ts` (the uuid pipe), `curriculum-admin/access-admin.controller.ts` (the permission pipe). Find them all yourself: every call of `validationFailed(` in the backend that is not the strict pipe's own, in the admin, calendar and access modules.

Goal: each of those answers carries the same `fieldErrors` list, so the admin screens can word them too.

Rules of the change:
1. One helper beside the pipe's list builder in `common/` makes an entry; no site builds the object by hand. An entry names the field the problem is about (the body field, or the path parameter), a rule name that says what is wrong in the style of the existing rule names (a rule only a service knows gets its own clear name), and the values its sentence needs (the offending code, the two dates, and so on).
2. Status, code and the `message` text of every one of these answers stay byte for byte as they are. Prove it the way the layer below did (`common/field-errors.spec.ts`): the same invalid requests give the same `message` on the base commit and on HEAD.
3. Contract: where one of these routes does not yet document its 400 with the DTO that has `fieldErrors`, document it. The `openapi.json` diff must be additive.
4. Frontend, admin screens only: Vietnamese and English wording for each new rule in the admin message catalogue, through the same path the layer below built. A rule with no wording still shows the English sentence. No layout changes.
5. Tests: for each site, a test that the answer carries the entry (unit or e2e, whichever the site already has); the wording in both languages; the fallback.
6. In your report say exactly what of #154 is left after this, if anything, so the pull request can say "Closes #154" or "Part of #154" truthfully.
7. Do not touch: `AdminView.vue`, `csv-file.ts`, the template of `ImportAdmin.vue`, anything under `dashboard/`, `src/backend/src/ai/`, `src/backend/src/advisor/`, `src/backend/src/rules/`. The CSV import's row errors are a different list on a different route: leave them.

Verify: the command in the Verify section below leaves out the openapi step, because this batch changes `src/backend/openapi.json` on purpose. After it passes, also run `CV_OPENAPI_CHANGE=1 /home/lamter/omnicourses/.claude/worktrees/converge/converge/tools/verify.sh /home/lamter/omnicourses/.claude/worktrees/cv-build-bd omnicourse_cv_bd openapi`: it must print RESULT: ALL PASS (the committed file equals what the code generates). Regenerate the contract with `npx --yes npm@11.21.1 run build -w src/backend && npx --yes npm@11.21.1 run openapi -w src/backend`; never edit `openapi.json` by hand.

This changes what a client receives and what an administrator reads: a real changeset (backend minor, frontend patch; see a merged non-empty file under `.changeset/` in `git log` for the format).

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
8. Every site: list all `validationFailed(` calls in the admin, calendar and access modules on HEAD; each either carries a fieldErrors entry or is named in the report as left with a reason. For each converted site, status, code and message are identical to the base (`git show 0f87a088ff8466e7bdaef755805adcaeaa37d746:<path>`), and you ran at least eight of them on both commits.
9. No site builds an entry by hand; the helper is the only place. The CSV import answers are unchanged.
10. Wording exists in both languages for every new rule and reads correctly in Vietnamese; an unknown rule still shows the English sentence.
11. `git diff 0f87a088ff8466e7bdaef755805adcaeaa37d746..HEAD -- src/backend/openapi.json` is additive. Run `CV_OPENAPI_CHANGE=1 /home/lamter/omnicourses/.claude/worktrees/converge/converge/tools/verify.sh /home/lamter/omnicourses/.claude/worktrees/cv-build-bd omnicourse_cv_bd openapi`.
12. Is the report's statement about what remains of #154 true? Search for English-only validation answers the admin screens can still receive.

Blocking: wrong or changed behaviour, a broken boundary, a lost or weakened test, an incomplete migration, a repo-rule violation, or a clearly simpler design that removes real complexity. Non-blocking: naming, wording, optional polish. Each finding: file, line, the problem, the concrete fix.

Write the review to /tmp/claude-1000/-home-lamter-omnicourses/ee2891ec-152a-4592-ad64-6ac8f4460668/scratchpad/batches/42-service-field-errors/review-ROUND.md (ROUND is the round number you are told, 1 if none) and return the structured verdict.