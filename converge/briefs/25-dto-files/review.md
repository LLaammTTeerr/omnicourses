You are the independent reviewer of one refactor batch in the OmniCourse repo. You did not write it. Find what is wrong with it before a human reads it. Default to doubt: "behaviour unchanged" is true only where you checked it.

## Where
- Worktree /home/lamter/omnicourses/.claude/worktrees/cv-build-be, branch cvb/25-dto-files. The batch is `git diff 9574502a74bd3fd98fac458fc2c10110f265f685..HEAD` (commits: `git log --oneline 9574502a74bd3fd98fac458fc2c10110f265f685..HEAD`).
- READ-ONLY: do not edit, stage, commit, push or post anything. You may run targeted tests, typecheck and lint, and `node /home/lamter/omnicourses/.claude/worktrees/converge/converge/tools/depgraph.mjs <src dir>`. Do not open /tmp/claude-1000/-home-lamter-omnicourses/ee2891ec-152a-4592-ad64-6ac8f4460668/scratchpad/batches/25-dto-files/report.md until you have written down your own findings; then read it only to check the implementer's stated omissions.

## What the batch was asked to do: each admin DTO file beside its own service
Source: a follow-up recorded in issue #242. It waited for pull request #166, which merged on 28 November 2026. Confirm each fact below in the code before you act on it.

Facts: `src/backend/src/curriculum-admin/` has one controller and one service per job: `curriculum-admin.*`, `catalog-admin.*`, `access-admin.*`, `program-admin.*`, `csv-import.*`. `program-admin.dto.ts` and `csv-import.dto.ts` already sit beside their services. But `curriculum-admin.dto.ts` (331 lines) still holds the DTOs of three services: the course DTOs of the catalog (`CreateCourseDto`, `UpdateCourseDto`, `COURSE_FIELDS`, `CourseField`, `wholeNumberOrText`), the grant DTOs of access (`AccessProgramDto`, `AccessProgramListDto`, `UserGrantsDto` and the classes between them), and its own (program list, requirement groups, prerequisites, offering terms). So a change to a course field or to a grant edits a file that unrelated DTOs share, and fourteen files import from it.

Before you change anything, run the full check once (see Verify) and keep its COUNTS line: after your change every count must be the same.

Do:
1. Move the course DTOs, and every constant or helper that only they use, to a new `catalog-admin.dto.ts`.
2. Move the grant DTOs, and what only they use, to a new `access-admin.dto.ts`.
3. `curriculum-admin.dto.ts` keeps the program-list, requirement-group, prerequisite and offering-term DTOs and what they need.
4. A constant, decorator or helper that more than one of these files uses (look at `MAX_INTEGER`, the storable-integer decorator, `CreditTotalField`, the two max-length constants) lives in exactly one file: the one whose DTOs it describes most, and the others import it from there. Say in your report where each shared name went and why. No re-export lines: an old import path must not keep working. No new file besides the two DTO files and the spec files that go with them. No import cycle among the DTO files: check with `node /home/lamter/omnicourses/.claude/worktrees/converge/converge/tools/depgraph.mjs src/backend/src` before and after.
5. Update every importer. Search for `curriculum-admin.dto` in src/, test/, scripts/ and src/frontend (a frontend spec may read backend files by path).
6. Tests move with what they test. The tests of the course DTOs in `curriculum-admin.dto.spec.ts` go to `catalog-admin.dto.spec.ts`; tests of the grant DTOs, if any, go to `access-admin.dto.spec.ts`. Every `it(` and `expect(` is the same text as before. Put a table of the counts per file, before and after, in your report.
7. Nothing a client can see changes: class names, decorators, property order, descriptions and validation stay as they are. `src/backend/openapi.json` must stay byte-identical: `npx --yes npm@11.21.1 run build && npx --yes npm@11.21.1 run openapi -w src/backend` leaves no diff.
8. `npm run lint` has tables that name where some things live (`scripts/layers.mjs`: `identifierHomes`, `codedErrorHomes`). If a moved name is listed there, update that entry. Do not loosen a rule.
9. Docs: search docs/analysis-and-design, AGENTS.md and README.md for `curriculum-admin.dto` and for the moved names, and correct the lines that would now be wrong.

This is a move. No behaviour, message, status code or SQL may change.

## Boundaries it had to keep
- Fixed contract: routes, DTO fields and class names, status and error codes, response bodies, database columns, existing migration files, and src/backend/openapi.json byte for byte. What the rule engine decides does not change (AGENTS.md hard rule 1).
- Tests are the safety net: never delete, skip or weaken a test or an assertion. A test may move with the code it tests; its assertions stay. New logic gets a spec that would fail if the logic were wrong; a pure move needs none.
- Repo rules that bite: no code comments at all, no new dependency, no lockfile change, relative imports with a .js suffix in the backend, no magic numbers, English, Conventional Commits.
- Off limits (owned by open pull requests): src/backend/src/curriculum-admin/csv-import.service.ts and its spec, src/backend/test/curriculum-admin-import.e2e-spec.ts, docs/analysis-and-design/adr/0011-curriculum-administration.md, docs/test/test-cases-b2.md (PR #166); everything under src/backend/src/advisor/ and src/backend/src/ai/ (PR #77). If the objective needs a one-line import-path change in one of these files because a module moved, make exactly that line and list it in your result.

## Check, in this order, and record what you checked
1. Behaviour: for every function, query, constant, type or template that moved, merged or was rewritten, compare old and new line by line. Name any difference in results, order, error text, SQL, lock mode, timing or rendered output.
2. Contract: `git diff 9574502a74bd3fd98fac458fc2c10110f265f685..HEAD -- src/backend/openapi.json src/backend/src/database/migrations package-lock.json` shows nothing it should not; no route, DTO field or class name, status or error code changed.
3. Tests: `git diff 9574502a74bd3fd98fac458fc2c10110f265f685..HEAD --stat -- '*.spec.ts' '*.e2e-spec.ts' '*.test.mjs'`. For each changed or deleted test file, confirm no `it(`, `test(` or `expect(` was lost or loosened; a moved test must be the same test. New logic has a test that fails when the logic is wrong (try to think of the mutation that would slip through).
4. Completeness: search src/, test/, scripts/, deploy/, .github/, docs/analysis-and-design, AGENTS.md, README.md for every name, path and import the batch retired. Nothing still points at them; the old and the new implementation do not coexist.
5. Structure: is the system simpler, or was the complexity only moved? Any new cross-folder import or cycle (compare the import graph with the base)? A wrapper, flag or parameter that only one caller understands? A smaller change that gets the same result?
6. Repo rules: no comments, no new dependency, .js import suffixes in the backend, names that say what things are, no magic numbers; `git log --format='%h %G? %s' 9574502a74bd3fd98fac458fc2c10110f265f685..HEAD` shows G for every commit and Conventional subjects; exactly one new file under .changeset/.
7. Scope: nothing outside the objective, nothing in the off-limits files beyond a listed one-line import change.
8. Move check: for each moved class, constant and helper, compare the text at the base and now (`git show 9574502a74bd3fd98fac458fc2c10110f265f685:src/backend/src/curriculum-admin/curriculum-admin.dto.ts` against the three DTO files). Any difference besides import lines is blocking. The three files together hold exactly the exports the one file had: no export lost, none added, none twice.
9. No re-export of a moved name, and no import cycle among the DTO files (`node /home/lamter/omnicourses/.claude/worktrees/converge/converge/tools/depgraph.mjs src/backend/src`).
10. Tests: every `it(` and `expect(` of `curriculum-admin.dto.spec.ts` at the base is present in one of the spec files with the same text; the totals are equal.
11. `src/backend/openapi.json` is byte-identical to the base, and you rebuilt it yourself to see that (`npx --yes npm@11.21.1 run build && npx --yes npm@11.21.1 run openapi -w src/backend && git status --short`).

Blocking: wrong or changed behaviour, a broken boundary, a lost or weakened test, an incomplete migration, a repo-rule violation, or a clearly simpler design that removes real complexity. Non-blocking: naming, wording, optional polish. Each finding: file, line, the problem, the concrete fix.

Write the review to /tmp/claude-1000/-home-lamter-omnicourses/ee2891ec-152a-4592-ad64-6ac8f4460668/scratchpad/batches/25-dto-files/review-ROUND.md (ROUND is the round number you are told, 1 if none) and return the structured verdict.