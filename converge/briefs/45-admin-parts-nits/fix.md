You are finishing one refactor batch in the OmniCourse repo after an independent review. The batch and its rules:

You are implementing one batch of a whole-codebase architectural convergence of the OmniCourse repo. The aim of the mission: one change to a business concept lands in one place, and people and agents can work in parallel without colliding. The batch must leave the system simpler, with behaviour unchanged.

## Where
- Worktree: /home/lamter/omnicourses/.claude/worktrees/cv-build-fb (branch cvb/45-admin-parts-nits is checked out; base commit a815b90abebb6dd5760d3283da5c2b6e251bb63f). Work only there. Never touch another worktree or /home/lamter/omnicourses itself, never switch branches, never push, never open a pull request, never post to GitHub or Discord, never write a progress file. The orchestrator integrates your commits.
- npm: the machine's npm is 9 and rewrites the lockfile. Use `npx --yes npm@11.21.1 <command>` for every npm command. node_modules is installed.

## Objective: two remarks from the review of the curriculum editor split
Source: two optional remarks a human reviewer left when approving pull request #281 (the split of `CurriculumAdmin.vue` into parts, now merged). Quoted:
- "`RequirementGroups.vue`'s rules `.admin-section .card-head .head-acts` and `.admin-section .admin-groups tr.noted > *` depend on the parent's `.admin-section` class; they work today, but the part would lose them if used elsewhere."
- "`const close = asking.close;` and `const cancel = asking.cancel;` are now one-line aliases with blank lines between them; they could join the destructuring of `asking`."

Confirm each in the code as it is now (`src/frontend/src/admin/RequirementGroups.vue`, `src/frontend/src/admin/CurriculumAdmin.vue`). One commit per remark. Nothing a user sees may change.

1. `CurriculumAdmin.vue`: take `close` and `cancel` from `asking` in one statement, where the file style allows (if `asking` itself comes from a call whose result is destructured or used as an object elsewhere, keep that as it is and write one line for the two names). The template and every caller keep working unchanged.
2. `RequirementGroups.vue`: the two scoped rules name `.admin-section`, a class that only an ancestor in the parent's template has. Make the part self-contained: its rules name only classes its own template has. The rendered result must be identical. Prove it with computed styles, before and after, of every element the two rules select (the `.head-acts` box in the card head, and each cell of a `tr.noted` row), in the browser test setup the repo already has (the admin browser spec shows how a screen is mounted in a real browser), in the light and the dark theme, and at a narrow width if a media rule touches these elements. Do the comparison with a temporary test or script that you do not commit; put its numbers in your report. If dropping the prefix changes a computed value because another rule then wins, do not force it: keep the same strength with the part's own classes only, or leave that rule as it is and say why in the report.

Do not touch: `AdminView.vue`, `csv-file.ts`, the template of `ImportAdmin.vue`, anything under `dashboard/`, the backend, any spec's existing lines. Nothing here is visible to a user: empty changeset.

Verify: the command in the Verify section below leaves out the openapi step, because the layers below this one change `src/backend/openapi.json` and the step would compare with `main`. This batch must not change that file: `git diff a815b90abebb6dd5760d3283da5c2b6e251bb63f..HEAD -- src/backend/openapi.json` must be empty.

## Boundaries
- Fixed contract: routes, DTO fields and class names, status and error codes, response bodies, database columns, existing migration files, and src/backend/openapi.json byte for byte. What the rule engine decides does not change (AGENTS.md hard rule 1).
- Tests are the safety net: never delete, skip or weaken a test or an assertion. A test may move with the code it tests; its assertions stay. New logic gets a spec that would fail if the logic were wrong; a pure move needs none.
- Repo rules that bite: no code comments at all, no new dependency, no lockfile change, relative imports with a .js suffix in the backend, no magic numbers, English, Conventional Commits.
- Off limits (owned by an open pull request): everything under src/backend/src/advisor/ and src/backend/src/ai/ (PR #77). If the objective needs a one-line import-path change in one of these files because a module moved, make exactly that line and list it in your result.
- The survey findings named above are leads, not truth: confirm each claim in the code before acting on it. If a claim is wrong, or a step cannot be done without breaking a boundary, do not force it: leave that step out and say so in your result.
- Keep the diff to the objective: no drive-by renames, reformatting or unrelated cleanup.
- Docs: search docs/analysis-and-design, AGENTS.md, README.md, CONTRIBUTING.md and GLOSSARY.md for names or paths you moved or removed, and correct the lines that would now be wrong (not docs/test/**, not report/**: those are dated records).

## Verify
- The machine is shared with other jobs: run every test command at low priority and with few workers, like `cd src/backend && nice -n 10 npx vitest run --maxWorkers=4 <path>` or `cd src/frontend && nice -n 10 npx vitest run --maxWorkers=4 <path>`, never the whole suite in a loop. A test that fails with "Test timed out in 5000ms" while the machine is busy is load, not your change: run that file once more before you conclude anything.
- While working, run targeted checks as above, and `npx --yes npm@11.21.1 run typecheck -w src/backend` (or `-w src/frontend`), `npx --yes npm@11.21.1 run lint`.
- Before you finish: `/home/lamter/omnicourses/.claude/worktrees/converge/converge/tools/verify.sh /home/lamter/omnicourses/.claude/worktrees/cv-build-fb omnicourse_cv_fb typecheck lint unit-be unit-fe build e2e contract browser` must print `RESULT: ALL PASS`, and no number on its COUNTS line may be lower than the baseline it prints unless you can name the reason. It runs typecheck, lint, backend and frontend unit tests, build, e2e, the migration and lockfile diff, and the browser tests (the openapi step is run separately, see the objective) (a "-" on the COUNTS line is a suite it did not run; the orchestrator runs the rest); about 3 minutes, and it waits its turn if another run is active (allow up to 20 minutes). On failure, read the log path it prints and fix the cause; never the test.

## Commits
- Small commits, one coherent step each. Signing is configured: a plain `git commit` signs. Never pass --no-gpg-sign or change git config. If signing fails, stop and return status "blocked".
- Message: a Conventional Commit subject in English (`refactor(admin): ...`), a body of one or two sentences that says why, and as the last line the Co-Authored-By trailer that your own session's attribution reminder gives for your model (if you have none: `Co-Authored-By: Claude Fable 5.2 <noreply@anthropic.com>`).
- In the last commit add `.changeset/45-admin-parts-nits.md`. Nothing here is visible to a user, so it is an empty changeset: the file holds exactly two lines, `---` and `---`.

## Result
- Write /tmp/claude-1000/-home-lamter-omnicourses/ee2891ec-152a-4592-ad64-6ac8f4460668/scratchpad/batches/45-admin-parts-nits/report.md (with a shell heredoc if the Write tool refuses a path outside the worktree; if that fails too, put the content in your result): what changed and why, commit by commit; every step of the objective you left out and why; what a reviewer should look at twice; the last lines of the verify output.
- Return the structured result: status "done" only when verify printed RESULT: ALL PASS on your final commit and `git status --short` is empty.

## Now
The batch is already implemented on this branch (see `git log --oneline a815b90abebb6dd5760d3283da5c2b6e251bb63f..HEAD` and /tmp/claude-1000/-home-lamter-omnicourses/ee2891ec-152a-4592-ad64-6ac8f4460668/scratchpad/batches/45-admin-parts-nits/report.md). An independent reviewer found the problems listed below. For each blocking finding: check it against the code; if it is right, fix it in a new commit (do not amend or rebase); if it is wrong, say why in the report with evidence. Take a non-blocking finding only when it is cheap and clearly right. Then run the full verify again, append a "Review round" section to the report, and return the structured result (commits: only the new ones).

Findings:
