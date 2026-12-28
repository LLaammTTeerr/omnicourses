# Test

Test plan, test cases and test reports. Automated tests live next to the code (`*.spec.ts`, `src/backend/test/*.e2e-spec.ts`). CI runs the unit tests on every pull request, and the e2e, browser and system tests on every push to `main`.

See [Test plan v2](test-plan.md) for B0 carry-over, B1–B3 checks, performance measurements and acceptance criteria. It is a plan for review, not a report that the builds have passed. [B0 detailed cases](test-cases-b0.md) retain their existing IDs; Dũng expands the later-build checks into detailed cases and execution reports. The [B0 test report](report-b0.md) records what happened to each B0 case.

See [Browser tests](browser-tests.md) for installing Chromium, Firefox and WebKit, run commands, smoke-test scope and the pending real-API sign-in journey.

[B1 detailed cases](test-cases-b1.md) expand the test plan's USER-01, GUIDE-01, PERF-01 and A11Y-01 checks; the other B1 checks are added with their owners' expected results. The [B1 test report](report-b1.md) records what happened to each B1 case and to the B0 cases run again on B1.

[B2 detailed cases](test-cases-b2.md) hold the B2 checks, the B1 regression run on B2 and the retests of B1 defects; each case says whether it is written, blocked or not started. The [B2 test report](report-b2.md) records the B2 runs and lists what is still to run.

[B3 detailed cases](test-cases-b3.md) hold the B3 checks, the B1 and B2 checks repeated on B3 and the retests of B2 defects. Cases whose feature is not built yet are blocked and name what they wait for.

[Advisor red team](advisor-red-team.md) records the adversarial test of the F8 advisor harness: 81 attacks, how each one ended, the fixes and the residual risks. Its replies run in CI as `src/backend/src/advisor/testing/red-team/red-team.spec.ts`.

The test plan and the reports are dated records. What is built today is in the [README feature table](../../README.md#what-is-built).

## Evidence policy

- **Automated regression checks belong in Vitest, not in `docs/test/evidence/`.** New repeatable checks must be written as permanent Vitest suites next to the code (`src/**/*.spec.ts` for unit and component tests, `src/backend/test/*.e2e-spec.ts` for API and database tests, and `src/frontend/src/**/*.browser.spec.ts` for Chromium layout and keyboard tests) so CI enforces them on every pull request. A manual run may commit one reusable runner script per case or run (for example `a-<case>.mjs`), the setup, reset or probe scripts its results file cites, and the raw output of the run its results file cites. Do not add ad-hoc driver scripts or console dumps to Git as a substitute for test suites.
- **Keep committed evidence curated and immutable.** `docs/test/evidence/<build>/` stores only dated milestone acceptance summaries (`results-<date>.md`), versioned benchmark fixtures (such as `perf-01-plan.json`), the runner scripts and raw outputs a `results-*.md` cites (see above), and concise screenshots or measurements cited by a build report (`report-b0.md` to `report-b3.md`).
- **No retry noise, mutable state, or sensitive values in new runs.** For future runs onward, do not commit new aborted or duplicate retry outputs (describe each failed attempt and its side effects in the results file instead), mutable run-state files (`*.state.json` / `*-state.json`, ignored in `.gitignore`), bearer tokens, password hashes, or personal student data (AGENTS.md hard rule 3). Existing historical logs and active multi-day run-state files already cited by dated B1/B2 `results-*.md` files remain untouched until their run completes so links and pending steps stay intact.
