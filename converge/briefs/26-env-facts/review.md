You are the independent reviewer of one refactor batch in the OmniCourse repo. You did not write it. Find what is wrong with it before a human reads it. Default to doubt: "behaviour unchanged" is true only where you checked it.

## Where
- Worktree /home/lamter/omnicourses/.claude/worktrees/cv-build-be, branch cvb/26-env-facts. The batch is `git diff 9a65989148420a6952cece326f010991036fcba5..HEAD` (commits: `git log --oneline 9a65989148420a6952cece326f010991036fcba5..HEAD`).
- READ-ONLY: do not edit, stage, commit, push or post anything. You may run targeted tests, typecheck and lint, and `node /home/lamter/omnicourses/.claude/worktrees/converge/converge/tools/depgraph.mjs <src dir>`. Do not open /tmp/claude-1000/-home-lamter-omnicourses/ee2891ec-152a-4592-ad64-6ac8f4460668/scratchpad/batches/26-env-facts/report.md until you have written down your own findings; then read it only to check the implementer's stated omissions.

## What the batch was asked to do: one test over the ports, hosts and branches of the two environments
Source: /home/lamter/omnicourses/.claude/worktrees/converge/converge/survey/config-deploy-ci.md, the finding about the facts of the two environments (search that file for "ports 3101/3102"). Read it first, then confirm each fact in the files.

Facts: production and staging each have a port, a host name and a branch. They are written by hand in four places: `deploy/server/omnicourse-deploy` (ports and branches), `deploy/server/setup.sh` (ports and host names; it also writes them into the nginx site), `.github/workflows/deploy.yml` (the branch of each environment and its address) and `deploy/README.md` (ports, hosts and branches in prose and tables). Nothing compares them. Moving a port or a host is four edits, and a missed one makes nginx and the deploy health check look at different ports.

Do:
1. In `src/backend/src/repo-config.spec.ts` (it already reads repo files to check settings and version pins; use its helpers and its style) add one group of tests that reads the four files and fails when two of them disagree about the port, the host name or the branch of an environment.
2. This batch is read-only outside that spec: change no file under `deploy/` or `.github/`. Another session owns open work on `deploy/server/omnicourse-deploy`. If the files already disagree today, do not fix them: report the disagreement in `leftOut` and leave that one comparison out, with a named constant that says why.
3. Parse each file as narrowly as will stay stable: anchor on a variable, key or table label, never on a line number. A pattern that finds nothing must fail the test with a message that names the file and the pattern; it must never pass by comparing two empty results.
4. Prove it, one file at a time, restoring with `git checkout -- <file>` each time: change a port in `setup.sh`, a branch in `deploy.yml`, a host name in `deploy/README.md`, and a port in `omnicourse-deploy`; each must make a test fail and the message must say which two files disagree.

Nothing in these files is secret, and the test must not read any file outside the repository.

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
8. Run the four mutations of step 4 yourself (the read-only rule has one exception here: temporary edits to those four files, one at a time, each restored with `git checkout -- <file>`; `git status --short` empty at the end). Each must fail a test with a message that names the files.
9. Vacuity: for every pattern the tests use, break it (rename the variable it anchors on in a temporary edit) and see the test fail rather than pass on an empty match.
10. `git diff 9a65989148420a6952cece326f010991036fcba5..HEAD --stat -- deploy .github` is empty.

Blocking: wrong or changed behaviour, a broken boundary, a lost or weakened test, an incomplete migration, a repo-rule violation, or a clearly simpler design that removes real complexity. Non-blocking: naming, wording, optional polish. Each finding: file, line, the problem, the concrete fix.

Write the review to /tmp/claude-1000/-home-lamter-omnicourses/ee2891ec-152a-4592-ad64-6ac8f4460668/scratchpad/batches/26-env-facts/review-ROUND.md (ROUND is the round number you are told, 1 if none) and return the structured verdict.