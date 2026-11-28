You are the independent reviewer of one refactor batch in the OmniCourse repo. You did not write it. Find what is wrong with it before a human reads it. Default to doubt: "behaviour unchanged" is true only where you checked it.

## Where
- Worktree /home/lamter/omnicourses/.claude/worktrees/cv-build-bc, branch cvb/37-field-error-codes. The batch is `git diff b867cd0af5d1658b1c8a495dc307e92011802034..HEAD` (commits: `git log --oneline b867cd0af5d1658b1c8a495dc307e92011802034..HEAD`).
- READ-ONLY: do not edit, stage, commit, push or post anything. You may run targeted tests, typecheck and lint, and `node /home/lamter/omnicourses/.claude/worktrees/converge/converge/tools/depgraph.mjs <src dir>`. Do not open /tmp/claude-1000/-home-lamter-omnicourses/ee2891ec-152a-4592-ad64-6ac8f4460668/scratchpad/batches/37-field-error-codes/report.md until you have written down your own findings; then read it only to check the implementer's stated omissions.

## What the batch was asked to do: a validation error names each field and rule, so the admin screens can word it
Source: issue #154 (read it: `gh issue view 154`). The layer below this one gave every 4xx answer a `code`. Confirm each fact below in the code before you act on it.

Facts:
- The admin routes read their bodies through `StrictBody()` (`src/backend/src/common/api-requests.ts`). When validation fails, the pipe answers `validationFailed(flattenErrors(errors))`: status 400, code `validation_failed`, and `message` as a list of English sentences such as "credits must not be less than 1".
- The admin screens read that through `readFailure` in `src/frontend/src/admin/errors.ts` (kind `validation`, with `details`) and can only place each English sentence beside its field. On a Vietnamese page the administrator reads English. Test case TC-B1-A11Y-01d requires every server error to follow the page language; this is a recorded deviation.
- The same `readFailure` treats a `validation_failed` body that has a list named `errors` as a CSV file failure (kind `file`, rows with `record`, `field`, `message`).

Goal: a validation failure of an admin route says, for each problem, which field and which rule, in a form a screen can word itself. The admin screens word every rule their forms can break in the page language, and fall back to the English sentence for a rule they do not know.

Rules of the change:
1. One place builds the list: the strict pipe's exception factory in `common/api-requests.ts`, from class-validator's own `ValidationError` objects: the field path (nested and array items included), a stable code for the rule that failed (the constraint's name), and the values its message needs (a minimum, a maximum, a length, the allowed values). Take the values from class-validator's metadata or from the constraint itself; never parse a number out of an English sentence. The validators this repo wrote itself (`common/field-validators.ts`) need a stable name each.
2. The answer keeps everything it has today, byte for byte: status 400, code `validation_failed`, the `message` list. It gains one list. Choose its key so that the CSV import's file failure keeps working exactly as before (see the third fact), and say in the report why you chose it.
3. Contract: describe the new list with DTO classes and `@ApiProperty`, document it on the 400 of the routes that use `StrictBody()`, and regenerate `openapi.json`; the diff must be additive.
4. Frontend, admin screens only: `readFailure` carries the list; the admin message catalogue gains Vietnamese and English wording for every rule the admin DTOs can break (list them from the decorators of the DTO files under `curriculum-admin/`, `academic-calendar/` and `admin-access/`), with the values filled in and the field named by the label the form already shows for it where the screen has one. A code with no wording shows the English sentence, as today. No screen layout changes.
5. The global validation pipe of the student routes does not change in this batch; say so in the report.
6. Tests: unit tests of the pipe for each code and its values (a nested field and an array item among them); a check that the `message` list of a set of invalid bodies is identical to what the base commit answers; the frontend wording in both languages and the fallback; a contract spec for the new DTOs; one e2e test that an admin route answers the list; the CSV import failure still read as a file failure.
7. Do not touch: `AdminView.vue`, `csv-file.ts`, the template of `ImportAdmin.vue`, anything under `dashboard/`, `src/backend/src/ai/`, `src/backend/src/advisor/`.

Verify: the command in the Verify section below leaves out the openapi step, because this batch changes `src/backend/openapi.json` on purpose. After it passes, also run `CV_OPENAPI_CHANGE=1 /home/lamter/omnicourses/.claude/worktrees/converge/converge/tools/verify.sh /home/lamter/omnicourses/.claude/worktrees/cv-build-bc omnicourse_cv_bc openapi`: it must print RESULT: ALL PASS (the committed file equals what the code generates). Regenerate the contract with `npx --yes npm@11.21.1 run build -w src/backend && npx --yes npm@11.21.1 run openapi -w src/backend`; never edit `openapi.json` by hand.

This changes what a client receives and what an administrator reads: a real changeset (backend minor, frontend patch; see a merged non-empty file under `.changeset/` in `git log` for the format). The pull request closes #154.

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
8. The answer is only extended: for at least ten invalid bodies across three admin routes, status, code and the `message` list are identical on the base and on HEAD (run both, or use the implementer's check and re-run it). The CSV import's file failure is still read as kind `file` by readFailure, with the same rows.
9. Values come from class-validator's metadata or the constraint, never from parsing a sentence (`git diff b867cd0af5d1658b1c8a495dc307e92011802034..HEAD -- src/backend/src/common | grep -n -E "match\(|RegExp|\\d\+"` and read what it finds).
10. Every rule an admin DTO can break has wording in both languages: list the decorators of the admin DTO files and tick each against the catalogue. Read the Vietnamese wording for sense; a missing rule or an untranslated one is blocking.
11. `git diff b867cd0af5d1658b1c8a495dc307e92011802034..HEAD -- src/backend/openapi.json`: additive only. Run `CV_OPENAPI_CHANGE=1 /home/lamter/omnicourses/.claude/worktrees/converge/converge/tools/verify.sh /home/lamter/omnicourses/.claude/worktrees/cv-build-bc omnicourse_cv_bc openapi`.
12. The student routes' validation answers did not change (the framework-errors e2e spec and the global pipe are untouched).

Blocking: wrong or changed behaviour, a broken boundary, a lost or weakened test, an incomplete migration, a repo-rule violation, or a clearly simpler design that removes real complexity. Non-blocking: naming, wording, optional polish. Each finding: file, line, the problem, the concrete fix.

Write the review to /tmp/claude-1000/-home-lamter-omnicourses/ee2891ec-152a-4592-ad64-6ac8f4460668/scratchpad/batches/37-field-error-codes/review-ROUND.md (ROUND is the round number you are told, 1 if none) and return the structured verdict.