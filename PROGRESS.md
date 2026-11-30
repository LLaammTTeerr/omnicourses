# Convergence mission: progress and recovery state

**State on 30 Nov 2026: every pull request of the mission is merged (round 1: 24 on 28 Nov; rounds 2 and 3 on 29 and 30 Nov); nothing is open or building, and what is left needs a person (see "Now" under "Next").** The sections below the "Now" section keep the state of the day they were written, and say so. This file lives only on `refactor/converge`. It is the task pool and the recovery state of the mission in `/home/lamter/omnicourses/goal.txt`: converge the repo toward the simplest coherent architecture through small, verified, independently mergeable refactors. Public contract, rule-engine results and tests stay intact (the goal as set on 27 Nov; later rounds changed the contract and three rule results on a person's decision, see "Boundaries").

## How to resume

The stack is merged; steps 2 to 6 describe how the work was set up, for whoever continues it or does the same again. The worktrees and local branches named below were removed on 28 Nov, and then built again for rounds 2 and 3. Six exist on 30 Nov: `cv-stack` and five `cv-build-*` (`bc`, `bd`, `be`, `fa`, `fb`). The Project Lead approved their removal on 30 Nov ("A", thread "Questions for Lâm"); it is not done yet. After that, to continue, add a worktree from `main`.

1. Read this file, then `git worktree list` and `gh pr list --search "head:refactor/cv-"`.
2. The work is one stack of small pull requests (Lâm, 28 Nov 2026). Stack branches are `refactor/cv-NN-<topic>`: 01 is based on `main`, each later one on the branch below it, and each PR's base is that branch. The stack worktree is `.claude/worktrees/cv-stack`; build worktrees are `.claude/worktrees/cv-build-{be,fa,fb}` (local branches `cvb/<batch slug>`, never pushed).
3. Install with `npx --yes npm@11.21.1 ci` (the machine's npm is 9; it rewrites the lockfile). Never commit a lockfile change.
4. Verify with `converge/tools/verify.sh <worktree> <database name>` (on this branch): typecheck, lint, unit, build, e2e, openapi and migration diffs, browser. It runs at `nice 10` with 4 test workers, one run at a time, and removes `node_modules/.vitest-cache` first (Vitest 5 caches transformed modules by file content; a spec that finds files by glob otherwise runs with a stale file list and its counts differ from CI). Each worktree uses its own database on the Postgres at `127.0.0.1:5432` (a docker container left by an earlier session).
5. A batch is done when: full verify passes on the stack branch, `src/backend/openapi.json` is byte-identical, an independent reviewer has read the diff, every commit is signed, and it carries a changeset (empty when nothing user-facing changes).
6. A new batch branches from the current stack tip. Brief, review brief and fix brief of every batch are in `converge/briefs/`; every independent review and each workflow's results are in `converge/reviews/`; the surveys are in `converge/survey/` (the seven first ones, `dashboard.md`, `config-deploy-ci.md`); `converge/final-read.md`, `converge/tests-scan.md` and `converge/goal-audit.md` are the three whole-stack checks of round 1; `converge/goal-audit-final.md` (30 Nov) is the last independent audit.

## Merging the stack (done: all 24 merged on 28 Nov 2026; kept as the record of how it went, in the present tense of that day)

- Only the bottom PR is ready for review and has auto-merge on. Every PR above it is a draft.
- When the bottom PR is squash-merged: in `cv-stack`, merge `origin/main` into the next branch (never rebase a pushed branch, never force-push), run the verify script, push, check on GitHub that its base is now `main` and that its diff shows only its own files and exactly one changeset, mark it ready, request the four teammates as reviewers (`gh api repos/LLaammTTeerr/omnicourses/pulls/<n>/requested_reviewers`), and turn on auto-merge. Then merge that branch into the one above it, and so on up, so every layer contains `main`.
- The ruleset does not require a PR to be up to date with `main`. If another PR that adds a cross-folder import merges before a stack PR, `npm run lint` on `main` goes red until the edge is added to `scripts/layers.mjs`. Check lint on `main` after each merge. This already happened once: #214 merged while #220 was open; `main` was merged into every layer and the four dashboard edges were listed in #220.
- It happened a second time on 28 Nov: #245 (credit totals and training type, a feature PR) merged while #229 was the bottom. `npm run lint` on `main` stayed green. Merging `main` up the stack gave two textual conflicts at stack 15 (an import line and a doc line; both sides kept) and two test failures that a clean merge hid: the nullable-field table of stack 13 (#232) had to list the four new nullable fields of #245, and stack 20 (#239) had removed an import that the new tests of #245 used. Each was fixed at its own layer and merged upward. So a clean merge is not enough: run the full verify at the tip after every merge of `main`.
- A reviewer asked for a change once: on #237 Dũng found two table rows of `architecture.md` twice (my resolution of an earlier merge kept both sides). Fix on that layer, merge upward, verify the tip, push. Another session of the Project Lead's answered the same review and pushed the same fix to the branch a minute earlier, so one push here was refused; nothing was forced, the two fixes were identical. Before pushing a fix to a stack branch, fetch and look for a newer commit. Four notes were sent to that session about this (and about #166). Three were held on its side and expired undelivered, because the two sessions ran in different permission modes. The fourth, about #166, was released hours later, after #166 had merged; a short correction followed it.
- Any merge to `main` updates the Version Packages PR (#211).

## Boundaries

- As set on 27 and 28 Nov, for round 1: routes, DTO fields, status and error codes, response bodies, columns, existing migrations, `openapi.json` and rule-engine results were fixed. Round 1 kept to this. Rounds 2 and 3 changed the contract (a `code` on every 4xx, `fieldErrors`, `kind` and `subjectId`, `ApiErrorDto`, stated limits) and three rule results (R1, R2, R3), each on a person's decision. No existing migration was edited. No test was deleted or weakened.
- As it was on 28 Nov, files owned by open PRs: #166 (`curriculum-admin/csv-import.service*`, its e2e spec, ADR 0011, `docs/test/test-cases-b2.md`), #77 (`src/backend/src/advisor/**`, `src/backend/src/ai/**`; its other files are shared hubs and got minimal edits). #214 and #166 merged on 28 Nov; #77 is still open on 30 Nov.
- Earlier untangle passes: #56 to #58 (9 Nov) and #183 to #203 (26 Nov).

## The stack (bottom first)

| Stack | Branch | Batch | PR | Title |
| --- | --- | --- | --- | --- |
| 01 | `refactor/cv-01-verify-and-lint-rules` | 01 | #220 (merged 28 Nov as 3f29068, approved by Dũng) | chore(lint): add npm run verify and structural lint rules |
| 02 | `refactor/cv-02-plan-view` | 10 | #221 (merged 28 Nov as fc0c34d, approved by Dũng) | refactor(plans): split the pure issue view out of the planner loaders |
| 03 | `refactor/cv-03-locks-and-seeds` | 02 | #222 (merged 28 Nov as f7d0c5a, approved by Dũng) | refactor(backend): one lock-key registry, curriculum seeds in curriculum |
| 04 | `refactor/cv-04-engine-vocabulary` | 03 | #223 (merged 28 Nov as d13f5b9, approved by Dũng) | refactor(rules): move engine input types into pure curriculum-rules.ts |
| 05 | `refactor/cv-05-fe-kernel` | 09 | #224 (merged 28 Nov as df2826e, approved by Dũng) | refactor(frontend): give sign-out keys, grants and busy text one owner |
| 06 | `refactor/cv-06-rules-one-derivation` | 04 | #225 (merged 28 Nov as 3100de2, approved by Dũng) | refactor(rules): derive course status and prerequisite sets once |
| 07 | `refactor/cv-07-admin-screens` | 13 | #226 (merged 28 Nov as 8f71e41, approved by Dũng) | refactor(admin): share the saved-document and calendar-event code |
| 08 | `refactor/cv-08-plan-components` | 11 | #227 (merged 28 Nov as 931d809, approved by Dũng) | refactor(plans): share issue cards and credit meter with the shared page |
| 09 | `refactor/cv-09-admin-messages` | 16 | #228 (merged 28 Nov as 0098f92, approved by Dũng) | refactor(admin): split the admin message catalogue by screen |
| 10 | `refactor/cv-10-account-state` | 05 | #229 (merged 28 Nov as f9ddfa4, approved by Dũng) | refactor(users): own the account deletion check and student row lock |
| 11 | `refactor/cv-11-actions-and-drafts` | 14 | #230 (merged 28 Nov as 69066dd, approved by Dũng) | refactor(frontend): share one action helper, move the transcript draft |
| 12 | `refactor/cv-12-errors-and-limiter` | 06 | #231 (merged 28 Nov as a93c250, approved by Dũng) | refactor(backend): build coded errors in one place, move sign-in limiter |
| 13 | `refactor/cv-13-contract-checks` | 15 | #232 (merged 28 Nov as ac080bd, approved by Dũng) | test(frontend): fail when a contract schema or limit goes unchecked |
| 14 | `refactor/cv-14-routes-and-effects` | 12 | #233 (merged 28 Nov as 9677598, approved by Dũng) | refactor(frontend): let each feature own its routes and effects |
| 15 | `refactor/cv-15-admin-access` | 07 | #234 (merged 28 Nov as 09cb69a, approved by Dũng) | refactor(backend): move the admin write gate into admin-access |
| 16 | `refactor/cv-16-clc-seeds` | 08 | #235 (merged 28 Nov as 89d088f, approved by Dũng) | refactor(curriculum): write each CLC 2025 course once |
| 17 | `refactor/cv-17-docs-and-extras` | 17 | #236 (merged 28 Nov as 69917fa, approved by Dũng) | docs: match decision records and architecture map to the code |
| 18 | `refactor/cv-18-dashboard-folder` | 18 | #237 (merged 28 Nov as 07c0220, approved by Dũng) | refactor(dashboard): move the dashboard screen into its own folder |
| 19 | `refactor/cv-19-route-contract` | 19 | #238 (merged 28 Nov as 3b0c704, approved by Dũng) | test(frontend): make mockApi refuse routes outside openapi.json |
| 20 | `refactor/cv-20-tests-that-can-fail` | 20 | #239 (merged 28 Nov as 9af7944, approved by Dũng) | test: make weak tests able to fail and drop assertions that cannot |
| 21 | `refactor/cv-21-structure-adr` | 21 | #243 (merged 28 Nov as ff6a5bf, approved by Dũng) | docs(adr): record module boundaries, owners and their enforcement |
| 22 | `refactor/cv-22-config-and-pins` | 22 | #244 (merged 28 Nov as 689b034, approved by Dũng) | test(config): check settings, pinned versions and exact pins |
| 23 | `refactor/cv-23-checks-that-can-fail` | 23 | #252 (merged 28 Nov as 53d426a, approved by Dũng) | test: fail on an unmatched coverage glob or an off-contract fetch |
| 24 | `refactor/cv-24-entities-declare-constraints` | 24 | #253 (merged 28 Nov as 7df67b1, approved by Dũng) | refactor(database): declare every migrated constraint on the entities |
| 25 | `refactor/cv-25-dto-files` (based on `main`, not stacked) | 25 | #263 (merged 28 Nov as f3479ac, approved by Dũng) | refactor(curriculum-admin): put each admin DTO file beside its service |
| – | `docs/adr-0020-accept` (based on `main`) | – | #269 (merged 28 Nov as bf11801, approved by Dũng) | docs(adr): accept adr 0020 on module boundaries and their enforcement |

End state after the follow-up #263 (f3479ac, 28 Nov): the full verify passes on `main` with backend 1234 unit / 372 e2e and frontend 1407 unit / 68 browser; pull requests of other work merged in between. End state of the stack itself: `main` at 7df67b1 (#253, merged 28 Nov) was identical to the top of the stack as it was reviewed (`git diff` empty). The full verify passed on that `main`: backend 1227 unit / 363 e2e, frontend 1402 unit / 68 browser, and the 43 tests of the lint rules. At the start of the mission `main` (3c4da22) had 1132 / 364 and 1246 / 68. The e2e count: 364 at the start, one added by the stack, three by the feature PR #245, and stack 24 replaced six per-feature drift tests with one. Stack 20 removed two tests and three assertions that had nothing of their own to check; each is listed in PR #239 with the reason. Since 3c4da22, `src/backend/openapi.json` changed only through #245; the migrations folder and the lockfile did not change. Every layer passed the full verify when it was stacked, each new bottom passed it again on `main` before it was marked ready, and the tip passed after each restack.

## State of the structure on `main` (after the stack)

- Backend: the folder cycle `curriculum <-> curriculum-admin <-> database` is gone; `common` and `config` import no feature. One folder pair still imports both ways, `auth <-> users` (the users controller uses the auth decorators; `auth` uses the users service and entity; no two files import each other; left on purpose, see ADR 0020), and one file cycle, the curriculum entities (TypeORM relations). The import graph has 102 folder edges with the root (101 at the start); the gain is direction, not count.
- Owners that did not exist before: lock keys (`common/advisory-locks.ts`), "account waiting for deletion" and the student row lock (`users/account-state.ts`), coded API errors (`common/api-errors.ts`), the admin write gate (`admin-access/`), the rule engine's input vocabulary (`curriculum/curriculum-rules.ts`), curriculum seed data (`curriculum/seeds/`), each CLC course (`curriculum/seeds/clc-2025-courses.ts`).
- Frontend: three enforced layers (kernel, features, composition) with no exception left; feature-to-feature imports are a ratchet list. Two-way pairs: `plans <-> sharing` only (accepted: the editor mounts the share dialog, the shared page reuses plan components). Stack 18 (#237, merged) moved the dashboard out of `audit/`, which ended `audit <-> plans`. Largest files: `plans/PlanEditorView.vue` 956, `dashboard/DashboardView.vue` 925 (from #214), `admin/CurriculumAdmin.vue` 796, `sharing/SharedPlanView.vue` 769 (1077 at the start).
- Enforcement, all in `npm run lint` (`scripts/lint.mjs`, tables in `scripts/layers.mjs`, 40-odd tests of its own): backend import direction, frontend layers and feature edges, `fetch(` only in `api.ts`, modules reachable from the registry, the module table of architecture.md, identifier homes, coded-error homes. In specs: rule-engine purity including type imports, contract coverage and nullability, seeded group colours, message catalogues by glob, server reference sentences.

## Decisions from the Project Lead (28 Nov 2026, round 1)

- Landing: a stack of small PRs, auto-merge on, a teammate approves each; one heads-up in the team channel before the first PR.
- Extras from the untangle skill, both, done last: remove comments that only restate the code; remove tests that could not catch a real bug and fix the ones that fail without one. Every removed test is listed in its PR with the reason it could not fail (AGENTS.md forbids weakening tests to pass CI).
- Subagents: set model and effort on every call. Sonnet/medium for repetitive surveys, mechanical refactors and chores; Opus/medium for design judgment and reviews; more only for one named hard step.

## Authorization for pushing, pull requests and Discord posts (goal section 9)

- Lâm, in the session, 27 Nov 2026 at 20:07 UTC (28 Nov, 03:07 in Vietnam), answer to the prompt "How should the refactor reach main?": **"A PR per area (Recommended)"**, whose text was: "I open one small PR per area once it passes every check, with auto-merge on. A teammate approves. Each merge deploys production. I post one heads-up in the team channel first."
- Lâm, same session: "do this task as a bunch of pull request stack on each other to prevent disruption", and "create new sprite in discord and occasionally report progress for me there".
- Standing rules: the user's global instructions ("When work is done and checks pass, commit and push without asking, but only on a non-default branch"; never push to main, never force-push) and AGENTS.md ("Agents have full authority over the branch → PR → merge cycle"; merge only with green CI and a human approval; never the admin override).
- Done under it: 24 pull requests opened (23 as drafts; the last two, #252 and #253, came out of another session's review of the repository and were added the same day), auto-merge turned on and reviewers requested for the bottom PR only, one at a time as each PR below it merged, one heads-up in the main team channel before the first pull request (27 Nov, 20:12 UTC), one thread per PR and a progress thread in the sprite forum, three issues (#240 to #242). Merged PRs (marked in the stack table) were each merged by GitHub's auto-merge after a teammate's approval; production deploys by itself after each merge, as the chosen option says. No admin override, no manual deploy, no push to `main`, no force-push.
- Lâm, 28 Nov 2026 at 14:04 UTC, from his own Discord account in the thread "Questions for Lâm": **"go with your recoommend"**, in answer to four lettered questions of this session, each with its recommendation first. So: (1) the review's non-security points stay in #240 and #241, which confirms directly what another session had only passed on; (2) #77 is left to its owner; (3) the local worktrees, branches and test databases of this work are removed (done the same hour); (4) this session's notes about the deploy scripts stay in #240 and in `converge/survey/config-deploy-ci.md`.
- The push of the merge into #166's branch was refused by the session's permission check and was not worked around; the commit reached the branch by another hand.

### Needs a decision (as it was on 28 Nov; the status of each item on 30 Nov is marked **Done** or **Open**; tracked in issues #240 and #241)

1. BP-3a: should every 4xx carry a `code` (auth, account, plans, curriculum, guides, sharing answer with Nest's default body today)? Changes response bodies. And rename `AdminErrorDto` to `ApiErrorDto` (changes openapi.json)? **Done:** decided by Lâm on 28 Nov; #280 (rename), #285 (a code on every 4xx), #304 (the last 400 bodies).
2. BD-5: make graduation-condition ids a contract (`kind` enum + `subjectId`) so the frontend parser is checked? Changes openapi.json. **Done:** decided by Lâm on 28 Nov; #282 (#266 closed).
3. BD-4: the description of `CourseStandingDto.readiness` is stale ("null for in progress"; the engine returns `locked`). Text-only openapi.json change. **Done:** #279 (no decision by the Project Lead on record; approved by Dũng).
4. FP-4/FP-8B: may DTOs gain `maxLength`/`maximum` and requirement groups a stable category? Additive openapi.json changes. **Partly done:** the limits are in the contract (#279); the stable category for requirement groups is **Open**.
5. BP-4: with `SESSION_TTL_DAYS` above 30 the "hard 30-day cap" follows the TTL (`auth.service.ts:216`). Intended? **Done:** decided by Lâm on 28 Nov (S1A, a hard 30 days); #277.
6. BD-3: must `class-model.md` keep field-level copies of engine types (it has already drifted), or may it point at `rules/types.ts`? **Open** (same as item 10).
7. T-8: ADR 0019 still says "proposed" although #217 shipped it. **Done:** accepted by Lâm; #264 merged on 28 Nov (ADR 0020: #269).
8. Hoà: should the import admin screen reload its program list when the admin's grants change, as the curriculum and calendar screens do? One line (`reloadProgramsOnGrantChange`); today's behaviour kept. **Done:** #276 (no decision by Hoà on record; approved by Dũng).
8a. Hoà: the plan editor and the shared plan page differ in nine small style details (listed in PR #227). Should the shared page look like the editor? If yes, `CapMeter` and `IssueCard` lose their variants. **Open** (the variants are explained in ADR 0020).
8b. T-1: the backend CI job exports and uploads `openapi.json` as an artifact that no workflow downloads. Remove the step? (CI gates are Lâm-only.) **Done:** decided by Lâm on 28 Nov (S4A); #283.
9. FA-1: Vietnamese and English wording for three reference kinds (owner: Hoà). FK-4: menu labels from the feature's messages or literal on the route (owner: Hoà). **Partly done:** the wording of the three reference kinds is #276 (see item 11); the menu labels are **Open**.
10. BD-3: `class-model.md` now has the two standing types it lacked, but it is still a hand copy of `rules/types.ts`. Keep the field lists (course deliverable?) or point at the file? **Open.**
11. Hoà: three server "reference" sentences have no Vietnamese or English wording in the admin screens (overflow rules, combined-minimum rules, counting rule). `admin/references.spec.ts` listed them as known gaps; wording them is a small fix PR with a real changeset. **Done:** #276 (the known-gap list is gone).

## An outside review (28 Nov)

Another session reviewed the repository at an older commit (bd9f32c) and sent its findings. `converge/review-triage.md` re-checks each against the top of the stack: most were already fixed by #207, five were agent-doable, the rest need a person.

- Done as stack 23 (#252): the rule-engine coverage gate can no longer pass when its glob matches no file, and every frontend spec that spies on `fetch` checks its calls against `openapi.json`.
- Done as stack 24 (#253): a schema-drift check for every table. It needed the entities of eight tables to declare the constraints their migrations already create (27 checks, 4 key names, 1 index; no database change). It replaces six per-feature copies. `ai_usage` is left out until #77 merges (#242).
- Filed for a person, at Lâm's word as passed on by that session (first a relayed yes; he confirmed it himself the same day, see "Authorization"): five academic-rule questions and six other points in #240, four frontend points in #241.
- Kept out of this public repository: every security and deploy finding of that review. The Project Lead has them directly.
- Not done (too little benefit): a test that compares the README feature table with the contract.

## Deferred (as it was on 28 Nov; tracked in issue #242)

- BA-4 split `curriculum-admin.dto.ts` by service: after PR #166 merges (it imports from that file). **Done:** #263 (28 Nov).
- BP-8 `ai/` owns its config shape: after PR #77 (all files are its).
- Moving the frontend kernel files or the shell kit into their own folders: about 100 import lines in every open branch for no behaviour gain; the lint rule gives the guarantee without the move.
- `CreditCapsDto` in `rules/` instead of `plans/` (it would remove the backend edge `audit -> plans`): the purity check exempts only a fixed list of loader files and would need a special case.
- Sharing the term-load text line and the coverage list between the editor and the shared page: markup and data-test ids differ; waits for Hoà's answer to question 8a.

## Rejected

- One export line per migration: built in batch 07 and taken out again. It put timestamp-sorting logic into the migration registry while two branches that each append a migration still collide on the same line. `database/migrations/index.ts` is unchanged; its spec already fails on an unlisted migration.
- Removing the unused openapi artifact upload from `ci.yml`: CI gates are the Project Lead's; listed under decisions.
- Parallel e2e: the suite takes about 80 s; not worth the flakiness risk.
- A notification-kind guard: `notifications/api.spec.ts` already compares the kinds with the contract.
- Excluding `testing/` folders from the backend build: staging may seed guide fixtures from dist.
- dependency-cruiser or eslint-plugin-boundaries: a new dependency and config language for what `scripts/layers.mjs` and 300 lines of `scripts/lint.mjs` already do. Module self-registration by folder scan: ADR 0002 rejects globs for migrations for the same reason (ts and dist differ), and the explicit list is how a reader finds the modules. Generated API types: architecture.md rejects them (the generator needs TypeScript 5).

## Known limitations

- The machine is shared: on 28 Nov another long-running job ran beside the builds and the load average passed 80 for about ten minutes, which made 5 s test timeouts fire. Since then the verify script runs at `nice 10` with 4 test workers, briefs tell agents to do the same, and at most three build tracks run. It happened once more on 28 Nov at 12:50 (Vietnam time), during the restack after #227: one e2e setup hook hit its 10 s timeout at the stack tip under load, and the re-run passed 365 of 365. Since then the restack script re-runs a failed step once, and only when its log shows a timeout.
- `gh pr edit` fails on this machine (GitHub's Projects-classic GraphQL error). Set a PR body with `gh api repos/<owner>/<repo>/pulls/<n> -X PATCH -F body=@file` and reviewers with `.../requested_reviewers`.
- Workflow subagents cannot write files outside their worktree with the Write tool; their reports come back in the structured result (journal in the session's `subagents/workflows/<run>/journal.jsonl`).
- Commits made by subagents carry the Co-Authored-By trailer of the model that wrote them (Sonnet or Opus); the orchestrator's own commits carry Fable's.

## Follow-ups owed to teammates

- **Dũng, review of #281 (29 Nov):** two optional remarks, "for a later PR if wanted": two scoped rules in `RequirementGroups.vue` lean on the parent's `.admin-section` class, and `close` and `cancel` in `CurriculumAdmin.vue` are one-line aliases that could join one statement. Done as stack 45, #295 (merged 30 Nov as 03e96ea, approved by Dũng). Its independent review caught a 1px change in the first attempt; it was fixed before the pull request opened.
As it was on 28 Nov: checked, after the last merge, with a trial merge of `main` into every open pull request outside the stack (nothing pushed):

- PR #251 (Dũng, test evidence): merges cleanly and `npm run lint` passes. Nothing owed.
- PR #166 (csv empty periods, draft; a fix this assistant opened on 25 Nov for #164): its conflicts came from the refactors (the earlier untangle PRs and #234), so carrying it over is this mission's chore. Done locally: `main` (6cd3477) is merged into it and the fix is re-made on the new structure, as commit b5a8c65 on the local branch `cvb/166-merge-main` (worktree `.claude/worktrees/cv-build-fb`). The commit is signed, the full verify passes (backend 1228 unit / 365 e2e), `openapi.json` equals `main`, and an independent review approved it (both mutation proofs are caught by tests; the import screen shows a blank period as "Blank"). This session's permission check refused the push, and the session did not work around it. The commit reached `fix/csv-empty-periods` later on 28 Nov by another hand (the Project Lead or his other session), and the PR was marked ready. A second note on the PR replaces the first and says what the merge did. The item in #242 is ticked.
- PR #77 (advisor harness): conflicts in 18 files, most of them older than this mission. A note on the PR lists the four things the stack changed that its rebase must carry (the module line in `features.ts`, the lock key in `ai-cost-guard.service.ts`, edges in `scripts/layers.mjs`, the `ai_usage` table of the drift check).
- Sprite threads: one per PR, named `#N title`, all 24 marked done; the progress log is the thread "refactor: converge the codebase (stacked PRs), progress log", also marked done.

## Round 2 (started 28 Nov 2026, late evening Vietnam time; fully merged 29 Nov; the rules below are as they were then)

Why: Lâm, in the session: "you can actually do the next round and stack on top instead of waiting for manual review of each teamate, we do not leave deadtime", and "when you need approval, ask the other session so it post question to teamte". Earlier the same day, in the thread "Questions for Lâm": "go with your recoommend".

Rules of this round:
- Only items that are grounded in an accepted ADR or in merged code, or that sit in this assistant's own area (backend, admin screens). Academic rules, security, privacy, schema and CI gates wait for Lâm's letter; ten lettered questions are in the thread "Questions for Lâm" (S1 to S4 with a recommendation, R1 to R6 without).
- **Hold (ended 28 Nov, 17:08 UTC, with release v0.7.0):** the other OmniCourse session asked for no merge to `main` until release v0.7.0 (#211) is out. Every pull request of this round stays a draft without auto-merge until that session says so.
- Approval requests go through the other session (it posts to teammates on Discord); it forwards what teammates and Lâm say about this work.
- Steer around: `deploy/server/omnicourse-deploy` (#267, the other session), `AdminView.vue` and `csv-file.ts` (#270, #272, Hoà).
- The worktrees `cv-stack` and `cv-build-{be,fa,fb}` exist again (re-created from `main`). The merge loop's helpers are in `converge/tools/stack-loop.js`; `verify.sh` takes `CV_OPENAPI_CHANGE=1` for a layer that changes the contract on purpose.

Decided by Lâm on 28 Nov 2026 at 16:32 UTC, in the thread "Questions for Lâm" ("go with your rec", to four lettered small calls, each with its recommendation first): **S1A** a hard 30-day session cap as ADR 0002 says; **S2A** a failed migration prints only its kind and the stack; **S3A** an account past its purge date is treated as gone in sharing and notifications too; **S4A** the unused CI step is removed. The six academic-rule questions R1 to R6 were asked without a recommendation and are still open: that answer does not cover them.

The layers, bottom first. Release v0.7.0 went out on 28 Nov at 17:08 UTC; the hold ended, `main` (4041673) was merged into every layer, and the top passed the full verify (backend 1252 unit / 374 e2e, frontend 1420 unit / 68 browser):

| Stack | Branch | PR | What |
| --- | --- | --- | --- |
| 26 | `refactor/cv-26-env-facts` | #274 (merged 29 Nov as 6c68e0b, approved by Dũng) | a read-only test over the ports, hosts and branches in the deploy files (#240) |
| 27 | `refactor/cv-27-purged-accounts` | #275 (merged 29 Nov as 675459e, approved by Dũng) | tests that pin: an account past its purge date is already gone in sharing and notifications (S3) |
| 28 | `refactor/cv-28-admin-fixes` | #276 (merged 29 Nov as a521d0e, approved by Dũng) | the import screen reloads on a grant change; three reference sentences get wording (#241) |
| 29 | `refactor/cv-29-session-cap` | #277 (merged 29 Nov as 1c85d7e, approved by Dũng) | a hard 30-day session cap, as ADR 0002 says (S1) |
| 30 | `refactor/cv-30-migration-failure-log` | #278 (merged 29 Nov as 605818b, approved by Dũng) | a failed migration or seed prints only its kind and the stack (S2) |
| 31 | `refactor/cv-31-contract-limits` | #279 (merged 29 Nov as 2feb825, approved by Dũng) | the `readiness` sentence and six limits the validators enforce, in `openapi.json` (#240) |
| 32 | `refactor/cv-32-api-error-dto` | #280 (merged 29 Nov as a33f176, approved by Dũng) | `AdminErrorDto` becomes `ApiErrorDto` (first step of #265) |
| 33 | `refactor/cv-33-curriculum-admin-parts` | #281 (merged 29 Nov as 106b33f, approved by Dũng) | `CurriculumAdmin.vue` 795 to 381 lines, in named parts, screen unchanged |
| 34 | `refactor/cv-34-graduation-condition-kind` | #282 (merged 29 Nov as 5002651, approved by Dũng) | graduation conditions carry `kind` and `subjectId` (#266), no rule change |
| 35 | `refactor/cv-35-unused-ci-step` | #283 (merged 29 Nov as 702199b, approved by Dũng) | the unused openapi artifact step leaves CI (S4) |
| 36 | `refactor/cv-36-error-codes` | #285 (merged 29 Nov as 933ec0d, approved by Dũng) | a `code` on every 4xx answer, one global filter, a lint rule and an e2e check (#265) |

## Round 3 (started 29 Nov 2026, early morning Vietnam time; fully merged by 30 Nov)

Why: Lâm, in the session: "build to stack on top, we currently have no reviewer avaible". Round 2's #280 was waiting for a reviewer with four drafts behind it; instead of waiting, new work is built on the top of that stack (`refactor/cv-36-error-codes`).

Where the work came from: a fresh read-only survey (`converge/survey/round3.md`) of what other pull requests added since 27 Nov and of areas the first surveys skipped, plus two open issues (#154, and the dead-session item of #240). Each piece was built by one agent, reviewed by a second agent that did not write it, and verified on the stack with the full check.

| Stack | Branch | PR | What | Full check on the stack | State |
| --- | --- | --- | --- | --- | --- |
| 37 | `refactor/cv-37-dead-sessions` | #286 | An hourly job removes session rows that can no longer sign anyone in; removed rows also leave the account export (#240). | unit-be=1267 unit-fe=1420 e2e=380 browser=68 | merged 29 Nov as 6ccd5b4, approved by Dũng |
| 38 | `refactor/cv-38-lint-leftovers` | #287 | The lint script loses an unused export and a second ratchet loop. No rule changes. | unit-be=1267 unit-fe=1420 e2e=380 browser=68 | merged 29 Nov as 028f451, approved by Dũng |
| 39 | `refactor/cv-39-backend-single-owners` | #288 | Four small backend copies get one owner each. | unit-be=1267 unit-fe=1420 e2e=380 browser=68 | merged 29 Nov as feddd72, approved by Dũng |
| 40 | `refactor/cv-40-unknown-error-log` | #289 | An unexpected error in a request is logged once by its kind and route, never by its message. The answer to the client is unchanged. | unit-be=1272 unit-fe=1420 e2e=380 browser=68 | merged 29 Nov as ff87bac, approved by Dũng |
| 41 | `refactor/cv-41-field-error-codes` | #290 | A rejected request body also answers a `fieldErrors` list (field, rule, values); the admin screens word each rule in the page language. Additive contract change. Part of #154. | unit-be=1310 unit-fe=1447 e2e=381 browser=68 | merged 29 Nov as ad816a6, approved by Thắng |
| 42 | `refactor/cv-42-admin-checks-and-logs` | #291 | In the admin forms each "is this form unchanged?" check means "its list of changes is empty"; seven admin catch blocks log through the shared `reportFailure`. Nothing changes on screen. | unit-be=1310 unit-fe=1450 e2e=381 browser=68 | merged 29 Nov as fbbff70, approved by Thắng |
| 43 | `refactor/cv-43-count-field` | #292 | One decorator, `WholeNumberFieldFromZero`, for the eight period fields; `CreditTotalField` moves to `common/`; onboarding uses `MAX_INTEGER`. `openapi.json` byte-identical. | unit-be=1311 unit-fe=1450 e2e=381 browser=68 | merged 29 Nov as 25ccbc1, approved by Thắng |
| 44 | `refactor/cv-44-service-field-errors` | #293 | The validation answers that a service or a path pipe writes itself also carry `fieldErrors`, and the admin screens word them. Additive contract change. Part of #154. | unit-be=1314 unit-fe=1462 e2e=383 browser=68 | merged 29 Nov as 7561057, approved by Thắng |
| 45 | `refactor/cv-45-admin-parts-nits` | #295 | Follow-up to Dũng's two optional remarks on #281: `close` and `cancel` in one statement; the two style rules of `RequirementGroups.vue` no longer lean on the parent's class. Computed styles identical before and after. | unit-be=1314 unit-fe=1462 e2e=383 browser=68 | merged 30 Nov as 03e96ea, approved by Dũng |
| 46 | `refactor/cv-46-r2-exempt-term-load` | #311 | Rule decision R2 (#309): exempt courses are left out of the term load, for both caps; new `loadCredits`; the planner leaves out a course whose every row in that term is exempt. | unit-be=1326 unit-fe=1464 e2e=383 browser=76 | merged 30 Nov as 75f966e, approved by Dũng |
| 47 | `refactor/cv-47-r3-term-passed-credits` | #312 | Rule decision R3 (#310): a term's passed credits count the term's passing curriculum courses, each at the smaller of transcript and curriculum credits. | unit-be=1334 unit-fe=1465 e2e=383 browser=76 | merged 30 Nov as 3380098, approved by Dũng |
| 48 | `refactor/cv-48-r1-past-term-plan-course` | #313 | Rule decision R1 (#308): a course placed in a past plan term with no attempt in that term or later is not assumed passed; new flag `past_term_no_attempt`. | unit-be=1345 unit-fe=1467 e2e=383 browser=76 | merged 30 Nov as 9bb4d02, approved by Dũng |
| 49 | `refactor/cv-49-reviewer-wording` | #315 | Follow-up to Thắng's reviews of #290 and #293: five Vietnamese sentences for admin form errors as he wrote them; a wording function is told whether a rule applies to each value. Part of #154. | unit-be=1345 unit-fe=1467 e2e=383 browser=76 | merged 30 Nov as 18e67f9, approved by Dũng |

All round 3 pieces are on the stack as drafts (29 Nov 2026, 02:10 UTC), and CI is green on each. The last one, stack 44, was built on an older tip and moved onto the stack; its one conflict (`creditTotalMismatch`) was resolved by hand and checked by a second reviewer (`converge/reviews/42-service-field-errors/review-3-conflict.md`). After #290 and #293, #154 has one part left that this work does not touch: the import screen shows the server's English sentence for a CSV row error (its template is Hoà's, #270 and #272).

**Question for Lâm (asked 29 Nov, 01:26 UTC, thread "Questions for Lâm"; answered by Dũng at Lâm's delegation on 29 Nov, 09:45 UTC: "A", the fix stays in the stack):** may the #154 fix go in through this stack? It is more than a refactor: it adds to the API contract (new schemas, a backend minor version) and adds Vietnamese admin wording that only a model has read. Recommended: keep it in the stack as drafts and ask the reviewer to read the Vietnamese strings. Until the answer came, #290 and the pieces above stayed drafts. Nothing on record authorises #154 beyond the issue's own "Fix" paragraph and "build to stack on top".

**Round 3 stopped building (29 Nov).** All eight agent-doable items of the round 3 survey are on the stack, and the reviews of the last pieces found only one-line remarks. What is left is waiting for approvals, restacking after each merge, and the records. A new survey is not planned: the findings have shrunk to one export or one decorator at a time.

One small point for a person, from the review of stack 43: the period fields and the credit totals check "integer" and "not less than 0" in opposite order, so their two validation sentences come in opposite order. Making them the same would change an answer; a test now pins both orders.

As it was on 29 Nov, waiting on people: #280 (bottom of the stack, ready, auto-merge on) needed one approval; every pull request above it was a draft until the one below it merged. All merged by 30 Nov. Approvals are asked for through the Discord session, as Lâm said.

Not built without a person's letter: the F12 warnings (R4), the academic-rule questions R1 to R3 (asked of Dũng at Lâm's word; on 29 Nov he first answered with the articles of QĐ 1175 and no letter; later that day he chose R1 B, R2 B, R3 B, and the three were built as #311 to #313), anything in the student-facing frontend or the dashboard, and the survey's "needs a person" points (a blank period on create against the CSV import, the refresh that re-reads the token, the "counted in the group" figure).

## Next

### Now (30 Nov 2026, 06:25 UTC)

**Done. Every pull request of this work is merged, and nothing is open.**

- Round 1: 24 pull requests (28 Nov), then #166, #263, #269.
- Round 2 (decisions Lâm opened up): #274 to #283 and #285.
- Round 3 (built on top while no reviewer was free): #286 to #293, #295, #315.
- Issue #265 finished by #304; #266 closed.
- Three academic-rule decisions, made by Dũng at Lâm's delegation on 29 and 30 Nov, built as #311 (R2), #312 (R3) and #313 (R1); issues #308, #309, #310 are closed.
- Reviews: Dũng approved 15 of the pull requests of 29 and 30 Nov, Thắng 4. Releases v0.8.0, v0.8.1 and v0.9.0 were cut in between by the Discord session.
- **The full check passes on `main`** (18e67f9, 30 Nov 2026): unit-be=1349 unit-fe=1468 e2e=383 browser=76; typecheck, lint, build, openapi and contract pass; no failed run on `main`. At the start of the work the counts were 1132, 1246, 364 and 68. The release commit after it (40d9def, v0.9.0) changes only versions, changelogs and consumed changeset files; CI, Release and the production Deploy on it are green.
- Closing notes went to the progress thread and to Lâm ("Questions for Lâm", 30 Nov 06:26 UTC), where the clean-up question was asked (answered "A"). #240 has its finished items ticked with their pull requests; #154 has a status comment.

**Running.** Nothing. No loop, no build, no open pull request. The last one, **#317** (a spec that ties the admin screens' error codes and the term month table to the backend's; named code constants; no behaviour or contract change), was approved by Dũng and merged on 30 Nov at 07:04 UTC as 880886f. It was the one item the final audit named as still doable without a decision. The full check passed on its branch, whose tree is the tree of `main` after the squash (unit-be=1349 unit-fe=1472 e2e=383 browser=76), and CI, Release and Deploy on 880886f are green.

**Left for people (nothing here is agent work without a person's word):**

1. **#240**, Lâm: the points not yet decided (see the issue; the rule questions R1 to R3 and their sub-points are decided and built; R5 and R6 stay as they are; R4, warnings on the admin screens, is a product choice not yet asked).
2. **#241**, Hoà: the frontend points. **#316** (new): the hint of the audit's "Passed" column is only a tooltip; Dũng suggests a visible note.
3. **#242**: follow-ups that wait on #77 or on an answer in #241.
4. **#154** stays open for one part: the import screen shows the server's English sentence for a CSV row error (its template is Hoà's). Thắng's optional point, option labels instead of raw codes in the "must be one of" sentence, is also not done.
5. Open points the deciders chose to keep as built: five on #309 (Dũng: "Keep all five as built. Open an issue for any of them if a student report shows they matter."), three on #313, and the grace period after a term ends ("If students complain, we revisit it with a grace period as its own decision.").
6. Dũng's optional smoother Vietnamese sentence for the past-term flag (review of #313) was not taken, and he agreed on 30 Nov: "Keep the current sentence (\"lần xếp này\"): mine is false when the transcript already has a pass of the course in an earlier term. No separate PR needed." If a later change touches that sentence, adding "được" before "xếp" is enough.
7. Small points from reviews, not taken: the period fields and the credit totals give their two validation sentences in opposite order (a test pins both); `ApiErrorDto.message` shows as `type: object` in the contract; `PATTERN_FIELDS` is keyed by field name only; one blank line between two tests in `forms.spec.ts`.
8. **Local leftovers of rounds 2 and 3: removed on 30 Nov 2026 (07:09 UTC) at Lâm's word** ("A", thread "Questions for Lâm", 06:31 UTC, checked on Discord). Removed: the worktrees `cv-stack`, `cv-build-be`, `cv-build-bc`, `cv-build-bd`, `cv-build-fa`, `cv-build-fb`; 53 local branches `refactor/cv-*` and `cvb/*` (their tips are kept in `converge/local-branch-tips.txt`); the databases `omnicourse_cv_bc`, `_bd`, `_be`, `_fa`, `_fb`, `_stack`. Kept: the records worktree `converge` with this branch, and the databases `omnicourse` and `omnicourse_converge`. No `refactor/cv-*` branch is left on the remote.
9. **The independent audit of 30 Nov** (`converge/goal-audit-final.md`) found the goal reached, except for items that need a person. It also found that #286, #279 and #276 shipped with a teammate's approval but with no recorded decision by the person they had been put to. This is now stated on #240 and #241, and Lâm was told. Its one agent-doable item, a test that ties the frontend's error codes and term table to the backend's, is being built as a last small pull request.

### How rounds 2 and 3 went (29 and 30 Nov 2026), as it was written at the time (older than "Now" above; its present tense is of that time)

**Done.** Round 1: 24 pull requests merged on 28 Nov, then #166, #263 and #269. Round 2 is fully merged (#274 to #283 and #285). Round 3: #286 to #289 are merged; #290 to #293 and #295 are built, reviewed and open as drafts. The full check at the top of the stack passes (unit-be=1314 unit-fe=1462 e2e=383 browser=68).

**Held at #290 since 29 Nov, 05:11 UTC.** Nine pull requests merged on 29 Nov, all approved by Dũng: #280, #281, #282, #283, #285, #286, #287, #288, #289. Release v0.8.0 was cut in between (#284, 40946ab; the stack paused for it from 04:17 to 04:34 UTC). When #289 merged, the loop stopped as planned: #290 is not made ready before Lâm answers the #154 question. Left open: #290, #291, #292, #293, #295, all drafts with auto-merge off, kept up to date with `main`. Notes from the day: merging `main` into #286 after #285 conflicted in `auth.service.spec.ts` (`main`'s tree equalled the layer below, so the branch's side was kept and the tree is unchanged); Dũng's review of #285 found its description said "no removals" although `NotSharedDto.error` was removed (the changeset says so; the description is corrected).

**Issues #265 and #266 are closed (29 Nov).** #266 was done by #282. #265 had one scope item left after #280 and #285: six 400 answers had no body in the contract. Pull request **#304** (base `main`, separate from the stack) typed them with `ApiErrorDto` and added a test that fails when any 4xx response in `openapi.json` has no JSON body schema. It was reviewed independently in two rounds (`converge/reviews/46-4xx-bodies-documented/`), approved by Dũng and merged at 06:45 UTC as 2e500f5: the tenth merge of the day. Afterwards `main` was merged into the five held drafts. Two conflicts came up as expected, where #290 and #293 retype one of those lines with `ValidationFailedDto`: the stack's type was kept and the contract regenerated. The full check passes on #290's branch (unit-be=1311 unit-fe=1447 e2e=381 browser=68) and at the top (unit-be=1315 unit-fe=1462 e2e=383 browser=68). A point the reviewer of #304 raised for a person: `ApiErrorDto.message` is a string or a list of strings in the code but shows as `type: object` in the contract; making it exact changes a documented type.

**The hold at #290 is released (29 Nov, 09:46 UTC).** Lâm delegated the open questions to Dũng (progress thread, 09:09 UTC: "for question, can you please ask Dino (aka Dung)"; checked on Discord, from Lâm himself). Dũng answered the #154 question with "A" (his thread, 09:45 UTC; checked on Discord, from Dũng himself): the fix stays in the stack. `main` (e3cefd39, with release v0.8.1) is merged into #290 and carried up to #295; #290 is ready with auto-merge on and its reviewer is asked to read the Vietnamese admin wording. #291, #292, #293 and #295 follow one at a time.

**Running (30 Nov, 05:45 UTC).** The merge loop watches #312 (`runStack('47', 100)`), which is ready and needs one approval. Merged: fourteen on 29 Nov, then #295 and #311 on 30 Nov (both approved by Dũng); #311 closed #309. In his review of #311 Dũng decided its five open points: "Keep all five as built. Open an issue for any of them if a student report shows they matter." Merging `main` into #312 after #311 conflicted in four audit files; `main`'s tree equalled the layer below, so the branch's side was kept and its tree is unchanged. Open: #312 (R3, ready), then the drafts #313 (R1) and #315 (wording follow-up, now also with Dũng's plural for the exempt note). No hold. Nothing is building.

**Next.**

1. On each merge the loop merges `main` into the next branch, runs the full check, pushes, marks that pull request ready, asks the four reviewers, turns auto-merge on and carries the merge up the stack. Approvals are asked for through the Discord session.
2. The hold at #290 ended on 29 Nov 2026: Dũng chose A at Lâm's delegation (see above). Nothing in the stack is held now.
   **The hold at #311 ended on 30 Nov 2026, 04:58 UTC.** Thắng's pre-review found two cases the rule decisions did not settle; Dũng answered them on 30 Nov (04:40 UTC, his thread, checked on Discord): "R2.4 A / R1.7 A". R1.7 A keeps #313 as built (a student with no transcript still gets the past-term flag). R2.4 A changed #311: the audit leaves a course out of the term load only when every row of it in that term is exempt, the planner's rule, defined once (`everyRowExempt`). Built and reviewed independently (`converge/reviews/51-r24-audit-every-row-exempt/`), then put on #311's branch and carried up; full check at the top: unit-be=1349 unit-fe=1468 e2e=383 browser=76. Nothing in the stack is held now.
3. The academic-rule questions R1 to R3 are decided: **R1 B, R2 B, R3 B**, by Dũng on 29 Nov 2026 (09:44 UTC, his thread), at Lâm's delegation ("for question, can you please ask Dino (aka Dung)", 09:09 UTC). His note on R3: the per-term count follows the curriculum's own rules, such as the APCS overflow from Computer Science (A) to (C). Recorded in #240; Lâm was told in "Questions for Lâm" before any change. The three are filed with full specs as #308 (R1), #309 (R2) and #310 (R3), label `needs-info` (specs also in `converge/rule-specs/`). Each spec ends with "Open points for a person": twelve small choices the letters do not settle (for example whether the new plan warning is a flag or a violation, and whether the minimum load also ignores exempt courses). Dũng answered them on 29 Nov (10:15 UTC, his thread; checked on Discord): "defaults, but R1.2 (b), R2.1 B, R2.2 both caps, R2.3 exclude". The answers are written out on each issue, and the three now carry `ready-for-agent`. They were built one after the other (R2, then R3, then R1) with a stricter brief: the decision is the only behaviour that changes, and a case the decision does not settle stays as it is and is listed for a person. Each was reviewed independently at high effort with an engine run at the base and at the new commit. They are draft pull requests at the top of the stack: **#311** (R2, closes #309), **#312** (R3, closes #310), **#313** (R1, closes #308). The reviews found and fixed: in R2 the implementer had applied the audit's row deduplication in the planner, which the decision does not say; in R3 and R1 a missing test direction each. Open points kept as today and listed in the pull requests for a person: five for R2, three for R1, none for R3. Wording for a person to read: the note under the audit load column (R2), the hint on the "Passed" column (R3), the sentences of the new plan flag (R1; changed from the spec's proposal so that they are true when the transcript has an earlier attempt). The rule engine is unchanged until those merge.
4. When the last pull request merges: run the full check on `main`, mark the threads done, post the last progress note. The local worktrees (`cv-stack`, `cv-build-*`), their branches (`cvb/*`) and databases (`omnicourse_cv_*`) are leftovers of this work; Lâm approved their removal on 30 Nov ("A"), not done yet.
5. No new survey and no new batches (see "Round 3 has stopped building").

### How round 1 ended (as it was on 28 Nov 2026)

All 24 pull requests of round 1 were merged (#220 to #239, #243, #244, #252, #253), each approved by a teammate (Dũng) and merged by GitHub's auto-merge on 28 Nov 2026. CI, release and the production deploy of the last merge (7df67b1) were green, and at that time no stack branch was left on the remote.

Where the mission stands against `goal.txt`: an independent audit of every section of the goal (`converge/goal-audit.md`, 28 Nov) found the code converged, the contract preserved, and two things still actionable without a decision; both were done. The audit also judged an earlier "stopping conditions reached" line premature: at that time configuration, dependencies and deploy had not been surveyed. They have been since (`converge/survey/config-deploy-ci.md`); what an agent could do became stack 22 (#244). After the audit an outside review brought five more agent-doable points: three became stacks 23 and 24, one joined an item of #240, one was judged too small (see "An outside review").

After the stack, #166 merged (28 Nov) and unblocked the first item of #242: one DTO file per admin service. It was done as pull request #263 (stack table, row 25): reviewed independently, approved by Dũng and merged on 28 Nov (f3479ac). The full verify passes on `main` after it (unit-be=1234 unit-fe=1407 e2e=372 browser=68).

When round 1 ended, no other item was known that an agent could do without a person. Round 2 (above) takes what Lâm then opened up. What is left for people:

- **#240**, decisions for the Project Lead: error codes on every 4xx, graduation-condition ids in the contract, a stale contract sentence, limits without a contract number, the session cap, notifications created on read, `class-model.md`, an unused CI step, the deploy and CI points (AI settings on the host, a migration error printed into the public deploy log, environment facts in four files, the repeated CI setup), five questions from the first surveys (purge date, offered cohorts, "unlocks" in the browser, a figure the dashboard sums, test guides in the build), and from the outside review five academic-rule questions and six other points. Four of these (error codes on every 4xx, the two ADR statuses, the contract sentence with the limits, the session cap) were also put to Lâm as a prompt in the session on 28 Nov. The prompt was withdrawn with no answer; each of the four carries its recommended answer in #240, which is now the only place they are asked.
- **#241**, points for the frontend owner: shared page against editor, the import screen and grant changes, three reference wordings, menu labels, the strict test mock, the dashboard findings and questions, four weak dashboard-spec assertions, two helpers the dashboard borrows, indexing of the shared page, and from the outside review the two large views, a "page not found" screen, fonts from Google and an automated accessibility check. Nothing in `dashboard/` is changed without Hoà's word.
- **#242**, follow-ups blocked by #166 and #77 (among them the one table the schema-drift check leaves out), or by an answer in #241.
- Too little benefit to do (the audit agrees): a handful of one-line helpers that would not pass a deletion test on their own (`platformImports`, three one-liners in `sharing/view.ts`, `database/seed-options.ts`), and a test that compares the README feature table with the contract.

The structural decisions of the stack, with alternatives and accepted exceptions, are in ADR 0020 (merged with #243; an independent check corrected nine statements before it was opened; #253 added the schema-drift rule). Lâm accepted it on 28 Nov 2026 ("oke accept", in the thread "Questions for Lâm"); #269 (bf11801, approved by Dũng) set its status. The audit notes one cost to weigh there: `scripts/layers.mjs` is a file every cross-folder import must edit, and a PR that was green can turn `main` red when another lands first (it happened once, with #214).

The "Tests" extra: all 139 specs changed since the last test clean-up were read; 25 tests rewritten in 25 spec files, 23 of them after a mutation of the code showed the old test still passing; 5 removals listed in #239. Stack 23 and 24 added checks that could not fail before (coverage gate, fetch mocks, schema drift). The "Comments" extra removed one line; the 76 comment lines in migrations stay, because applied migrations are never edited.

On 28 Nov the Version Packages PR (#211) was open and not part of this work (it has merged since, as v0.7.0). Every changeset of the stack is empty: nothing in it is visible to a user.

Local leftovers on 28 Nov 2026: removed at Lâm's word (rounds 2 and 3 then built six worktrees again, see "Now"). As first written: removed on 28 Nov 2026 at Lâm's word (see "Authorization"): the worktrees `cv-stack` and `cv-build-{be,fa,fb}`, the 49 local branches `refactor/cv-*` and `cvb/*` (their tips are kept in `converge/local-branch-tips.txt`; every stack branch was also pushed and merged), and the test databases `omnicourse_cv_*`. Still there: this branch (`refactor/converge`) with its worktree, which holds the records and is not meant to merge, and the database `omnicourse_converge`.
