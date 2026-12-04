# ADR 0021: System tests and coverage of the running app

- Status: proposed
- Date: 2026-12-04
- Deciders: Lâm (Project Lead)
- Issue: [#356](https://github.com/LLaammTTeerr/omnicourses/issues/356)

## Context

PA5 asks for system tests that drive the whole app (browser, API, database) and for coverage figures of what those tests reach, kept apart from the unit coverage. The unit suites already exist: the backend reports V8 coverage, the frontend reported none. [ADR 0008](0008-browser-testing.md) chose Vitest browser mode for component tests with mocked HTTP; it rejected a separate Playwright Test runner because it would duplicate Vitest for that job. System tests are a different job: they need a real backend and database, which Vitest browser mode does not start.

## Decisions

| Decision | Alternatives considered | Evidence |
| --- | --- | --- |
| Run system tests with `@playwright/test` 1.64.1, the same version as the `playwright` package ADR 0008 pinned. | Vitest browser mode: runs the page inside Vitest's own iframe and has no way to boot the API. Cypress: another browser stack and runner next to Playwright. A newer `@playwright/test` (1.65.2): two copies of Playwright and two `playwright` binaries, and the required frontend job runs `playwright install` through that binary. | Playwright Test's [`webServer`](https://playwright.dev/docs/test-webserver) starts several servers before the tests and stops them after. `npm ls playwright playwright-core` shows a single 1.64.1. |
| Keep the suite in the frontend workspace, in `src/frontend/system/` with `src/frontend/playwright.config.ts`, outside `src/frontend/src`. | A third workspace: the root scripts run `--workspaces` and would need it to have every script, Changesets would version it, and CI's version-bump check lists only the two packages. `src/frontend/src`: the lint rules and Vitest's `src/**/*.spec.ts` glob would pick the files up. | The suite drives the frontend, and Playwright and the Vite plugin are already frontend dependencies. `tsconfig.system.json` typechecks it as part of `npm run typecheck`. |
| Boot the stack against a private database (`pa5_system` by default, `SYSTEM_DATABASE_URL` to change it), on ports 3310 and 4310, and refuse `omnicourse` or `postgres` as the database. AI keys are blanked. | The default database: an e2e boot can wipe sessions there, and a run would leave accounts in a teammate's data. Reusing a running dev server: it may point at the default database. | `assertPrivateDatabase` in `system/environment.mjs`; `reuseExistingServer: false` in the config. Accounts are random `@example.com` addresses, so reruns against the same database do not collide. |
| Frontend system coverage: Istanbul instrumentation of the production Vite build (`vite-plugin-istanbul` 9.0.1, only when `SYSTEM_COVERAGE=true`), read from `window.__coverage__` after each test and before each page unload, reported by `nyc report` 18.0.0. | V8 coverage from Chromium (`page.coverage`): it measures the minified bundle and needs a source-map remapping step of our own. Instrumenting the dev server: it measures a different build from the one we ship. | The plugin's peer range is `vite >=7` (we pin Vite 8.3.4). Without the flag the build is byte-for-byte the normal one. |
| Backend system coverage: run `node dist/main.js` with `NODE_V8_COVERAGE` and turn the dumps into a report with `c8 report` 11.0.0, mapped back to `src/**/*.ts` through the build's source maps, with the unit run's excludes. | Wrapping the server with `c8 node …`: Playwright stops the web servers by signalling their process group, so the wrapper dies with the server before it writes a report. Instrumenting the TypeScript with Istanbul: a second build of the backend. | Node writes V8 coverage only on a normal exit; Nest re-raises SIGTERM, so a preload (`system/flush-coverage-on-signal.mjs`) exits cleanly on SIGTERM or SIGINT, and the config asks Playwright for a graceful SIGTERM shutdown. |
| Frontend unit coverage with `@vitest/coverage-v8` 5.0.4 in the existing `npm test`, reporting statements, branches and functions; no thresholds. | Istanbul for unit coverage: slower and a second instrumentation path. A separate coverage command: CI would never run it. | Measured locally: 35.7 s without coverage, 41.0 s with it, for 1,493 tests. |
| One root command, `npm run test:all`, a Node script (`scripts/test-all.mjs`) that runs the unit suites, the system suite and both reports, then prints each report's figures and path. | A chain of `VAR=x cmd && …` in `package.json`: it does not run in Windows shells, which teammates use. | The script runs every step even after a failure, so the reports still appear, and exits non-zero if any step failed. |

## Consequences

- The system suite is not part of the required CI jobs: it needs the database and two servers and takes about a minute and a half. It runs locally with `npm run test:all` or `npm run test:system`.
- The frontend system figure counts only the code that was loaded: a route whose chunk no scenario opens is missing from the denominator, so the percentage is higher than the share of the whole app. The backend figure counts every file under `src/`, loaded or not.
- c8 counts a backend statement as a line, so the backend system statement figure does not compare one to one with Vitest's unit statement figure.
- Playwright does not stop web servers gracefully on Windows, so the backend system report is empty there; the frontend report still works.
- The fixture waits for the network to go quiet before it reads `window.__coverage__`, so a screen still loading data at the end of a test does not make the figures differ from run to run.
- System coverage is written to `coverage/system/frontend` and `coverage/system/backend`; unit coverage stays in `src/backend/coverage` and `src/frontend/coverage`. All are git-ignored.
