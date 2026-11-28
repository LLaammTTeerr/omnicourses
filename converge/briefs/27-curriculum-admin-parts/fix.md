You are finishing one refactor batch in the OmniCourse repo after an independent review. The batch and its rules:

You are implementing one batch of a whole-codebase architectural convergence of the OmniCourse repo. The aim of the mission: one change to a business concept lands in one place, and people and agents can work in parallel without colliding. The batch must leave the system simpler, with behaviour unchanged.

## Where
- Worktree: /home/lamter/omnicourses/.claude/worktrees/cv-build-fa (branch cvb/27-curriculum-admin-parts is checked out; base commit 9a65989148420a6952cece326f010991036fcba5). Work only there. Never touch another worktree or /home/lamter/omnicourses itself, never switch branches, never push, never open a pull request, never post to GitHub or Discord, never write a progress file. The orchestrator integrates your commits.
- npm: the machine's npm is 9 and rewrites the lockfile. Use `npx --yes npm@11.21.1 <command>` for every npm command. node_modules is installed.

## Objective: the curriculum admin screen in parts a reader can name
Facts (confirm them): `src/frontend/src/admin/CurriculumAdmin.vue` is about 795 lines, the largest admin screen. One file holds the program and cohort picker, the requirement groups and their editor, the course links, the prerequisite editor, the offering terms and the credit totals. Its spec, `CurriculumAdmin.spec.ts`, is about 1255 lines and tests the screen through the DOM. A change to one part means reading the whole file.

Goal: the screen is the same for a user and for its tests, and the code is split along the parts a reader would name. This is a move, not a rewrite.

Do, in this order:
1. Read the component and its spec. Write down the parts and, for each, the state it owns, the state it only reads, and the events it sends up. Put that list in your report.
2. Proof harness first, outside the repository. With the browser-test setup this repo already has (see the `*.browser.spec.ts` files and their config), render the screen with a mocked API (`mockApi` from `src/frontend/src/testing/fetch.ts`) in its main states: nothing chosen, a cohort loaded with groups, a group being edited, the prerequisite editor open, the offering terms open, a save that fails. For each state save a screenshot at 1280 and at 360 pixels wide and the serialized DOM, to a folder outside the repo. Run it on the untouched tree and keep the files. After your change run it again: the screenshots must be identical and the DOM must be identical once Vue's `data-v-…` attributes are normalised. If screenshots cannot be made stable on this machine, the DOM comparison is the minimum; say so in the report.
3. Split. A part with its own block of template and its own state becomes a child component; state and logic with no template become a composable. Move code as it is: same names, same order of effects, same watchers, same focus handling. Keep props and emits small and explicit. Follow the conventions of the folder (look at how `admin/saved-document.ts`, `admin/grants.ts` and the `admin/messages/` folder are laid out). Do not create a file for a handful of lines: the repo rule is "no needless splitting across files".
4. `src/frontend/src/admin/CurriculumAdmin.spec.ts` must pass unchanged: not one edited line (`git diff --stat` shows nothing for it). No other spec changes either. Add a spec for a new composable only where it has logic the screen spec does not reach.
5. Scoped styles move with the template they style, and the page must look the same. The lint rule about scoped styles must stay satisfied.
6. Do not touch: `AdminView.vue`, `ImportAdmin.vue`, `csv-file.ts`, the calendar and catalog screens, `admin/messages/`, anything under `src/frontend/src/dashboard/`, or the backend. (`AdminView.vue` and the import screen have open issues that belong to the frontend owner.)
7. No message, label, route, request or timing may change. No new dependency.

Aim for files a reader can hold in their head (a few hundred lines at most where a natural split exists), but do not chase a number.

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
- Before you finish: `/home/lamter/omnicourses/.claude/worktrees/converge/converge/tools/verify.sh /home/lamter/omnicourses/.claude/worktrees/cv-build-fa omnicourse_cv_fa typecheck lint unit-fe build browser contract` must print `RESULT: ALL PASS`, and no number on its COUNTS line may be lower than the baseline it prints unless you can name the reason. It runs typecheck, lint, frontend unit tests, build, browser tests and the contract diff (a "-" on the COUNTS line is a suite it did not run; the orchestrator runs the rest); about 3 minutes, and it waits its turn if another run is active (allow up to 20 minutes). On failure, read the log path it prints and fix the cause; never the test.

## Commits
- Small commits, one coherent step each. Signing is configured: a plain `git commit` signs. Never pass --no-gpg-sign or change git config. If signing fails, stop and return status "blocked".
- Message: a Conventional Commit subject in English (`refactor(admin): ...`), a body of one or two sentences that says why, and as the last line the Co-Authored-By trailer that your own session's attribution reminder gives for your model (if you have none: `Co-Authored-By: Claude Fable 5.2 <noreply@anthropic.com>`).
- In the last commit add `.changeset/27-curriculum-admin-parts.md`. Nothing here is visible to a user, so it is an empty changeset: the file holds exactly two lines, `---` and `---`.

## Result
- Write /tmp/claude-1000/-home-lamter-omnicourses/ee2891ec-152a-4592-ad64-6ac8f4460668/scratchpad/batches/27-curriculum-admin-parts/report.md (with a shell heredoc if the Write tool refuses a path outside the worktree; if that fails too, put the content in your result): what changed and why, commit by commit; every step of the objective you left out and why; what a reviewer should look at twice; the last lines of the verify output.
- Return the structured result: status "done" only when verify printed RESULT: ALL PASS on your final commit and `git status --short` is empty.

## Now
The batch is already implemented on this branch (see `git log --oneline 9a65989148420a6952cece326f010991036fcba5..HEAD` and /tmp/claude-1000/-home-lamter-omnicourses/ee2891ec-152a-4592-ad64-6ac8f4460668/scratchpad/batches/27-curriculum-admin-parts/report.md). An independent reviewer found the problems listed below. For each blocking finding: check it against the code; if it is right, fix it in a new commit (do not amend or rebase); if it is wrong, say why in the report with evidence. Take a non-blocking finding only when it is cheap and clearly right. Then run the full verify again, append a "Review round" section to the report, and return the structured result (commits: only the new ones).

Findings:
