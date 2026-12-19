# ADR 0023: Mutation testing of the rule engine

- Status: proposed
- Date: 2026-12-11
- Deciders: Triết (rule engine) and Thắng (test automation)
- Reviewers: Dũng (backend)

## Context

AGENTS.md hard rule 1 makes the rule engine (`src/backend/src/rules`, [ADR 0013](0013-rule-engine-and-degree-audit.md)) the only place OmniCourse decides an academic rule, and the Vision asks it to keep at least 80 % statement coverage. It has 99.6 %. Coverage says a line ran during a test; it does not say a test would fail if that line gave a wrong answer.

Mutation testing measures that. The tool makes one small change to the code at a time (a `<` becomes `<=`, a condition becomes `true`, a `false` becomes `true`), runs the tests that reach it, and counts the change as killed when a test fails. The mutation score is the share of changes killed.

A first run on `main` at `aca27e5` (11 December 2026, Stryker 10.1.1 with the Vitest runner, installed without saving) scored **92.26 %**: 1,705 mutants, 1,573 killed, 123 survived and 9 not reached by any test. Each of the 132 left alive was classified by hand:

- **53 gaps**: a wrong answer no test notices. One of them: a compulsory group without a recorded `creditsTotal` drops out of the graduation conditions, so graduation can read `done` with a compulsory course unpassed, and every test still passes.
- **51 equivalent**: the change cannot alter any result, mostly because the API already rejects the input that would tell the two apart (a `graded` transcript row always has a grade, a `course` placement always has a course code).
- **28 trivial**: the change alters only a message's wording, which tests should not pin.

Without the equivalent mutants the score is 95.1 %. Tests that pin the gaps came in a separate change (#543), which killed 52 of the 53 and brought the score to 95.31 % on its branch.

A second run on this branch with `main` at `1741f79a` merged in (19 December 2026, after #543 and the stricter TypeScript flags) scored **95.33 %**: 1,724 mutants, 1,632 killed, 80 survived, none unreached, and 12 runtime errors (mutants in `audit.ts` that crash the rules specs while Vitest collects them; Stryker leaves them out of the score). The 80 survivors were not classified again by hand.

PA5 (the testing assignment, presented on 29 December 2026) reports coverage only.

## Decisions

| Decision | Alternatives considered | Evidence |
| --- | --- | --- |
| **Tool:** StrykerJS 10.1.1 (`@stryker-mutator/core` and `@stryker-mutator/vitest-runner`, exact dev dependencies of `src/backend`). | Writing our own mutator: months of work for a worse tool. Stryker's Jest runner: the backend tests run on Vitest 5.0.4. | Stryker's Vitest runner supports Vitest 5 and per-test coverage; the first run above used it unchanged. |
| **Scope:** `src/rules/**/*.ts` except the specs and `src/rules/testing/`, killed only by the rule engine's own specs (`src/rules/**/*.spec.ts`). | The whole backend: see below. Letting every backend spec kill a rules mutant: a test in another module that happens to catch a rule change would hide a gap in the engine's own suite. | The engine is pure functions with no I/O (ADR 0013), so its specs need no database. |
| **How it runs:** `npm run test:mutation -w src/backend` reads `src/backend/stryker.config.json`, with `coverageAnalysis: perTest` (each mutant runs only the tests that reach it), and Vitest through `vitest.mutation.config.mts`, the base config with only the rules specs included. Reports: `html` and `json` in `src/backend/reports/mutation/` (git-ignored), and `clear-text` and `progress` on the terminal. | Stryker's own `testFiles` option, with no second Vitest config: with Stryker 10.1.1 it reports static mutants (a change to a module-level constant; 828 of the 1,705) as survivors even when the rules specs kill them. Measured: 86.98 % instead of 92.26 %; 98 static mutants the specs kill came out as survivors. Stryker's `vitest.dir`: Vitest reads the `include` glob relative to that folder, finds no spec, and the run stops. | `credit-caps.ts` lines 26–28 alone: `testFiles` 0 of 3 killed, the Vitest config 3 of 3. |
| **When it runs:** by hand, before a change to the rule engine is merged and before PA5 figures are taken. No CI job. | A CI gate on every PR: see below. | |
| **Threshold:** `break: 93` (the command fails below 93 %), `low: 93`, `high: 97`. | `break` at today's score: any new equivalent mutant would fail the run. No `break`: a drop would pass unnoticed. | Equivalent mutants count against the score and cannot be killed: 51 of 1,705 (3 points) in the first run, so the score tops out near 97 %, which is `high`. 93 % leaves 2.33 points of room under the 95.33 % of 19 December, about 40 of 1,712 scored mutants: enough for new code that brings its own equivalents, not enough for a lost spec file. The first version set 90 % against 92.26 %, the same room; it was raised once #543 landed (review of 15 December 2026). |

## Alternatives rejected

- **Coverage only.** Already met (99.6 %), and blind to 53 known gaps.
- **The whole backend.** Most modules are controllers, DTOs and TypeORM queries whose behaviour the e2e tests check against a database; Stryker would need that database for every mutant, and the run would take hours. Hard rule 1 puts the academic decisions in `rules` alone.
- **A CI gate on every PR.** The run takes minutes on top of `npm run verify`, most PRs do not touch `rules`, and a survivor needs a person to decide whether it is a gap or equivalent. A failed gate would teach people to lower the threshold.
- **Property-based tests (fast-check) instead.** They generate inputs to test a stated property; they do not measure how good the existing tests are. They could kill some gaps later, and Stryker would show which.

## Consequences

- Two dev dependencies, adding 124 entries (84 distinct packages, 19 December 2026) to `package-lock.json`, none with an install script. Nothing ships to production.
- `npm audit` counts 4 more moderate advisories, all in dev dependencies and none reachable here: `qs` 6.15.1, pinned by `typed-rest-client` 2.3.1, which Stryker loads only for its dashboard reporter (not configured), and `minimatch` through Stryker core, an advisory `main` already has through `glob`. No high or critical one.
- A run takes 3 to 5 minutes on a 10-core Linux machine shared with other jobs: 172 s on 11 December 2026 for 1,705 mutants and 252 tests, and 179 s on 19 December 2026 for 1,724 mutants and 293 tests, each after a 5 s first run of the specs.
- Survivors are reviewed by hand: a gap gets a test, an equivalent mutant gets nothing. Stryker's `// Stryker disable` comments are not used: the code carries no comments (AGENTS.md).
- No CI gate yet. One is worth adding when the survivors left are all equivalent and the run fits in a CI job's time, for example as a job that runs only when `src/backend/src/rules/**` changes, with Stryker's incremental mode.
