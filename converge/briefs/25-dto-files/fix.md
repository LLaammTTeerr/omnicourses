You are finishing one refactor batch in the OmniCourse repo after an independent review. The batch and its rules:

You are implementing one batch of a whole-codebase architectural convergence of the OmniCourse repo. The aim of the mission: one change to a business concept lands in one place, and people and agents can work in parallel without colliding. The batch must leave the system simpler, with behaviour unchanged.

## Where
- Worktree: /home/lamter/omnicourses/.claude/worktrees/cv-build-be (branch cvb/25-dto-files is checked out; base commit 9574502a74bd3fd98fac458fc2c10110f265f685). Work only there. Never touch another worktree or /home/lamter/omnicourses itself, never switch branches, never push, never open a pull request, never post to GitHub or Discord, never write a progress file. The orchestrator integrates your commits.
- npm: the machine's npm is 9 and rewrites the lockfile. Use `npx --yes npm@11.21.1 <command>` for every npm command. node_modules is installed.

## Objective: each admin DTO file beside its own service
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

## Boundaries
- Fixed contract: routes, DTO fields and class names, status and error codes, response bodies, database columns, existing migration files, and src/backend/openapi.json byte for byte. What the rule engine decides does not change (AGENTS.md hard rule 1).
- Tests are the safety net: never delete, skip or weaken a test or an assertion. A test may move with the code it tests; its assertions stay. New logic gets a spec that would fail if the logic were wrong; a pure move needs none.
- Repo rules that bite: no code comments at all, no new dependency, no lockfile change, relative imports with a .js suffix in the backend, no magic numbers, English, Conventional Commits.
- Off limits (owned by open pull requests): src/backend/src/curriculum-admin/csv-import.service.ts and its spec, src/backend/test/curriculum-admin-import.e2e-spec.ts, docs/analysis-and-design/adr/0011-curriculum-administration.md, docs/test/test-cases-b2.md (PR #166); everything under src/backend/src/advisor/ and src/backend/src/ai/ (PR #77). If the objective needs a one-line import-path change in one of these files because a module moved, make exactly that line and list it in your result.
- The survey findings named above are leads, not truth: confirm each claim in the code before acting on it. If a claim is wrong, or a step cannot be done without breaking a boundary, do not force it: leave that step out and say so in your result.
- Keep the diff to the objective: no drive-by renames, reformatting or unrelated cleanup.
- Docs: search docs/analysis-and-design, AGENTS.md, README.md, CONTRIBUTING.md and GLOSSARY.md for names or paths you moved or removed, and correct the lines that would now be wrong (not docs/test/**, not report/**: those are dated records).

## Verify
- The machine is shared with other jobs: run every test command at low priority and with few workers, like `cd src/backend && nice -n 10 npx vitest run --maxWorkers=4 <path>` or `cd src/frontend && nice -n 10 npx vitest run --maxWorkers=4 <path>`, never the whole suite in a loop. A test that fails with "Test timed out in 5000ms" while the machine is busy is load, not your change: run that file once more before you conclude anything.
- While working, run targeted checks as above, and `npx --yes npm@11.21.1 run typecheck -w src/backend` (or `-w src/frontend`), `npx --yes npm@11.21.1 run lint`.
- Before you finish: `/home/lamter/omnicourses/.claude/worktrees/converge/converge/tools/verify.sh /home/lamter/omnicourses/.claude/worktrees/cv-build-be omnicourse_cv_be typecheck lint unit-be build e2e openapi contract` must print `RESULT: ALL PASS`, and no number on its COUNTS line may be lower than the baseline it prints unless you can name the reason. It runs typecheck, lint, backend unit tests, build, e2e, and the openapi and migration diffs (a "-" on the COUNTS line is a suite it did not run; the orchestrator runs the rest); about 3 minutes, and it waits its turn if another run is active (allow up to 20 minutes). On failure, read the log path it prints and fix the cause; never the test.

## Commits
- Small commits, one coherent step each. Signing is configured: a plain `git commit` signs. Never pass --no-gpg-sign or change git config. If signing fails, stop and return status "blocked".
- Message: a Conventional Commit subject in English (`refactor(curriculum-admin): ...`), a body of one or two sentences that says why, and as the last line the Co-Authored-By trailer that your own session's attribution reminder gives for your model (if you have none: `Co-Authored-By: Claude Fable 5.2 <noreply@anthropic.com>`).
- In the last commit add `.changeset/25-dto-files.md`. Nothing here is visible to a user, so it is an empty changeset: the file holds exactly two lines, `---` and `---`.

## Result
- Write /tmp/claude-1000/-home-lamter-omnicourses/ee2891ec-152a-4592-ad64-6ac8f4460668/scratchpad/batches/25-dto-files/report.md (with a shell heredoc if the Write tool refuses a path outside the worktree; if that fails too, put the content in your result): what changed and why, commit by commit; every step of the objective you left out and why; what a reviewer should look at twice; the last lines of the verify output.
- Return the structured result: status "done" only when verify printed RESULT: ALL PASS on your final commit and `git status --short` is empty.

## Now
The batch is already implemented on this branch (see `git log --oneline 9574502a74bd3fd98fac458fc2c10110f265f685..HEAD` and /tmp/claude-1000/-home-lamter-omnicourses/ee2891ec-152a-4592-ad64-6ac8f4460668/scratchpad/batches/25-dto-files/report.md). An independent reviewer found the problems listed below. For each blocking finding: check it against the code; if it is right, fix it in a new commit (do not amend or rebase); if it is wrong, say why in the report with evidence. Take a non-blocking finding only when it is cheap and clearly right. Then run the full verify again, append a "Review round" section to the report, and return the structured result (commits: only the new ones).

Findings:
