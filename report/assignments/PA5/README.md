# Project Assignment 5 (PA5) -- Testing and presentation

- **Course:** Elements of Software Engineering (HCMUS)
- **Presentation:** 29/12/2026 13:00
- **Submission:** 31/12/2026
- **Tracking issue:** [#356](https://github.com/LLaammTTeerr/omnicourses/issues/356)

## Deliverables checklist

| Part | What the assignment asks for | Pts | Where it is |
| :---: | --- | :---: | --- |
| **a** | **Implementation**: every feature working before the tests | graded in f | [What is built](../../../README.md#what-is-built), the live app at https://omnicourses.lamter.cc |
| **b** | **Test cases, execution and test report**: at least 3 cases per use case | 15 | [ManualTestCases.tex](ManualTestCases.tex), [ManualTestReport.tex](ManualTestReport.tex) (section 5) |
| **c** | **Automated testing**: testing agents, system scenarios, coverage, one report | 30 | [AutomatedTestReport.tex](AutomatedTestReport.tex) (section 6), [testing-agents.md](testing-agents.md), [feature-map.md](feature-map.md), commands in section 1 |
| **d** | **Project execution and tracking** | 20 | GitHub pull requests, issues and CI, the Discord task board, [weekly reports](../../weekly/README.md) |
| **e** | **Weekly reports** up to the presentation | 5 | [Week 9](../../weekly/WeeklyReport-Week09.tex), [10](../../weekly/WeeklyReport-Week10.tex), [11](../../weekly/WeeklyReport-Week11.tex), [12](../../weekly/WeeklyReport-Week12.tex), [13](../../weekly/WeeklyReport-Week13.tex) |
| **f** | **Presentation and oral exam** | 100 | Given on 29 December 2026; the slides go into the package |

### Submission package

`./build.sh pa5-package` in `report/` (Windows: `.\build.ps1 -Package pa5`) builds `report/dist/PA5-Group<ID>.zip`. It needs the real `report/shared/meta.tex` and the slides at `report/assignments/PA5/Slides.pdf` or `Slides.pptx`; both are git-ignored. Over 10 MB, the assignment asks for a text file with a Google Drive link instead, and the script warns about it.

```text
PA5-Group<ID>/
├── ManualTestCases.pdf              # b
├── ManualTestReport.pdf             # b
├── AutomatedTestReport.pdf          # c
├── unit-results-2026-12-29.csv      # c: every unit case with its script and result
├── browser-results-2026-12-29.csv   # c: every browser-mode case
├── system-results-2026-12-29.csv    # c: every system scenario
├── testing-agents.md                # c.1
├── WeeklyReport-Week09.pdf to WeeklyReport-Week13.pdf   # e
├── Slides.pdf or Slides.pptx        # f
└── README.md                        # features, install and run
```

## 1. Run every test and every coverage report

The unit tests alone, backend and frontend, need no database and no browser:

```bash
npm install
npm test
```

Everything, from the repository root:

```bash
npm install
npm exec -w src/frontend -- playwright install chromium firefox webkit   # once per Playwright version
npm run db:up                                                # PostgreSQL 18.6 on localhost:5432
npm run test:all
```

`npm run test:all` runs, in order: the backend unit tests with coverage, the frontend unit tests with coverage, the backend build, the Playwright system tests, and the system coverage reports. It then prints statements, branches and functions for each report, and where it is:

| Report | Where | How it is measured |
| --- | --- | --- |
| Unit, backend | `src/backend/coverage/index.html` | Vitest, V8 |
| Unit, frontend | `src/frontend/coverage/index.html` | Vitest, V8 |
| System, backend | `coverage/system/backend/index.html` | The real server under `NODE_V8_COVERAGE`, reported by c8 |
| System, frontend | `coverage/system/frontend/index.html` | The Istanbul-instrumented Vite build, reported by nyc |
| Playwright run | `src/frontend/test-artifacts/system/report/index.html` | Pass or fail per scenario, with a trace for each failure |

The system tests boot their own backend and frontend on two ports that belong to the checkout, against the checkout's own database `pa5_system_<id>`, which the backend launcher creates anew for each run. `DATABASE_URL` in the environment names another database server; the suite never touches the database in it. The launcher seeds the synthetic guide fixtures and raises the request limit on its own backend so independent browser sessions can share a loopback address. Account fixtures use synthetic `@example.com` addresses. The test API listens on loopback. Access-management scenarios use the real bootstrap command and clear any bootstrap grants left by this suite’s synthetic manager accounts before creating a new one. The other admin scenarios receive their grants in the private database. Why it is built this way: [ADR 0021](../../../docs/analysis-and-design/adr/0021-system-tests-and-coverage-of-the-running-app.md).

To run only the system tests and their reports: `npm run build -w src/backend && npm run test:system && npm run coverage:system -w src/frontend`.

Every scenario runs in five projects, for the Vision's compatibility requirement, which names desktop and mobile browsers ([#400](https://github.com/LLaammTTeerr/omnicourses/issues/400)): three desktop browsers, `chromium` (Playwright's Chromium with the Desktop Chrome device, which also covers Edge's engine), `firefox` (Playwright's Firefox) and `webkit` (Playwright's WebKit with the Desktop Safari device: Safari's engine, not Safari itself), and two phones, `phone-chromium` (Chromium with the Pixel 7 device) and `phone-webkit` (WebKit with the iPhone 15 device). The phones run in Chromium and WebKit, so the install command above covers them. Playwright cannot emulate a phone in Firefox. The suite lists 144 scenarios and 720 runs. On 14 December 2026, `npm run test:all` took 41.8 minutes on a 10-core Linux machine, against 26.5 with the three desktop projects ([ADR 0021](../../../docs/analysis-and-design/adr/0021-system-tests-and-coverage-of-the-running-app.md), note of 2026-12-14). For a quick pass in one browser, run `npm run test:system -w src/frontend -- --project=chromium`.

`accessibility.scenario.ts` scans every screen and dialog with axe-core against the WCAG 2.0 and 2.1 A and AA rules and eight best-practice rules on headings, roles and landmarks, in the two Chromium projects only (`chromium` and `phone-chromium`), and fails on any violation ([ADR 0024](../../../docs/analysis-and-design/adr/0024-accessibility-checks-in-the-system-scenarios.md)).

`planner-touch.scenario.ts` moves a course by touch in the `phone-chromium` project only: Playwright's `page.touchscreen` only taps, so the scenario presses, holds and slides the finger through Chromium's DevTools protocol (`Input.dispatchTouchEvent`), and a desktop project has no touch screen to slide on.

Known failures are marked in the scenario with `test.fail(browserName === '…', 'Known failure #N: …')`, never deleted or loosened. Playwright counts the expected failure as passed and fails the run once the scenario starts passing, so the mark is removed together with the fix. None is marked today. The first one, [#401](https://github.com/LLaammTTeerr/omnicourses/issues/401), was in WebKit: closing the course drawer left focus nowhere. It was fixed in the app, and its mark was removed in the same change.

### Mutation score of the rule engine

Coverage says a line ran; the mutation score says whether a test fails when that line gives a wrong answer. `npm run test:all` does not run it. From the repository root, with no database (3 to 5 minutes):

```bash
npm run test:mutation -w src/backend
```

| Report | Where | How it is measured |
| --- | --- | --- |
| Mutation, rule engine | `src/backend/reports/mutation/mutation.html` | Stryker 10.1.1 changes `src/rules` one mutant at a time and runs the rules specs; the command fails below 93 % |

Equivalent mutants (a change no input can tell apart) count against the score, so it never reaches 100 %. On 19 December 2026 (`main` at `1741f79a` merged into this change) it was 95.33 %: 1,724 mutants, 1,632 killed, 80 survived, every one reached by a test, and 12 runtime errors left out of the score. The first run, on 11 December (`aca27e5`, before the gap tests of #543), was 92.26 %. Why it is built this way: [ADR 0023](../../../docs/analysis-and-design/adr/0023-mutation-testing-of-the-rule-engine.md).

## 2. Verified figures (4 December 2026, Chromium only)

On a clean Linux checkout and a fresh system database, `npm run test:all` passed all 105 Playwright scenarios in Chromium, the only browser project at the time. The coverage figures below are from that run; later `test:all` figures are the union of every project: three browsers, and two phones since 14 December 2026. Each of the 15 use cases has at least five passing scenarios. See the [scenario-to-feature map](feature-map.md).

Figures are statements / branches / functions, in percent.

| Report | Two-scenario baseline | 105-scenario run |
| --- | --- | --- |
| Unit, backend | 82.16 / 81.34 / 77.27 | 82.16 / 81.34 / 77.24 |
| Unit, frontend | 94.64 / 87.01 / 95.91 | 94.64 / 87.03 / 95.91 |
| System, backend | 38.50 / 60.91 / 31.45 | 50.08 / 72.32 / 63.11 |
| System, frontend | 66.82 / 42.03 / 56.39 | 80.03 / 59.31 / 72.76 |

How to read them:

- The frontend system figure counts only the code that the scenarios loaded. The default backend report uses the scope in [section 3](#3-backend-system-coverage-scope), which also explains how to generate the wider report.
- c8 counts a backend "statement" as a line, so the backend system statement figure is a line figure and does not compare one to one with Vitest's unit statement figure.
- The backend report leaves out the seed code (`SEED_CODE` in `src/frontend/system/report.mjs`): the seed routines (`database/seed.ts`, `database/seed-options.ts`, `common/seeder.ts`, `curriculum/seed-curricula.ts`, `guides/seed-guides.ts`), the curriculum seed data (`curriculum/seeds/**`) and the guide content (`guides/content/**`). This code ships: every deploy runs `node dist/database/seed.js` (`deploy/server/omnicourse-deploy`). The system tests cannot measure it, because the launcher runs the seeder as a separate child process without `NODE_V8_COVERAGE`, before the measured server starts (`src/frontend/system/backend-server.mjs`). Its tests are the unit tests (`curriculum-seeds.spec.ts`, `clc-2025-courses.spec.ts`, `seed-options.spec.ts`, `seed-guides.spec.ts`, `content.spec.ts`), whose report still counts it, and the backend e2e tests that seed a real database (`curriculum-seed.e2e-spec.ts`, `guide-seed.e2e-spec.ts`). The figures in the table above still include it. One local run by Thắng on 7 December 2026 (CachyOS Linux, kernel 6.18, Node 22.23.4, PostgreSQL 18.6 from `npm run db:up`), with the 106 scenarios in Chromium only (`npx playwright test --project=chromium`), reported both ways:

  | Report | Seed code counted | Seed code left out |
  | --- | --- | --- |
  | System, backend | 49.90 / 72.30 / 62.05 (21,208 lines) | 63.50 / 73.64 / 63.85 (16,665 lines) |

  An earlier run on 6 December gave 73.47 % branch coverage with the same statement and function figures. The single-run verification in [section 3](#single-run-verification) reaches the 80 % backend statement target under the agreed scope.
- The fixture waits for the network to go quiet before the final capture. Coverage can vary slightly with browser timing.
- The backend writes its coverage when the tests end, before Playwright stops the servers: a teardown step asks a loopback-only endpoint in the test server to call `v8.takeCoverage()`. This works the same on Windows, where Playwright stops servers without a signal. If no coverage was written, the backend line says "skipped" and why, never a figure.

## 3. Backend system coverage scope

The [7 December decision on #357](https://github.com/LLaammTTeerr/omnicourses/issues/357#issuecomment-7476622930) also leaves out named files the measured server never loads. Seed exclusions apply to both views of the report. To reproduce the wider backend figure from the same run, use `npm run coverage:system -w src/frontend -- --include-unloaded`. That writes `coverage/system/backend-including-unloaded/index.html` and leaves the scoped backend report in place.

| Source under `src/backend/src` | Why the measured server does not load it | Separate check |
| --- | --- | --- |
| `advisor/regulations/regulation-document.ts` | The retrieval corpus imports its types. The label parser is used in tests. | `regulation-document.spec.ts` |
| `advisor/handbook/handbook-document.ts` | The handbook loader and clause index import its types. | `handbook-document.spec.ts` checks the handbook document and its source data. |
| `guides/validate-guide.ts` | The guide seeder imports it. The launcher runs that seeder before the measured server starts. | `validate-guide.spec.ts`, `guide-fixtures.spec.ts`, `content.spec.ts` |
| `openapi-document.ts` | Imported by the OpenAPI generation command and its spec. | `openapi-document.spec.ts` |
| `openapi.ts` | Standalone entry point for `npm run openapi -w src/backend`. | `openapi-document.spec.ts` checks the generated document against the committed contract. |

Test data is left out of both views, because `report.mjs` skips every `testing/` folder. The RT77 cases, the red-team cases and the labelled questions moved into such folders after 19 December, so the wider report of that day still lists them under `advisor/rt77/`, `advisor/red-team/` and `advisor/retrieval/`.

The earlier `regulation.ts` and `handbook.ts` files were replaced by the document modules above. The old `ai/sse.ts` and `advisor/course-descriptions/course-description-files.ts` are absent from the current tree.

The system advisor tests use synthetic OpenRouter-format replies inside the test server's process. They exercise the gateway, rule-engine tools, answer checks and browser rendering without network calls to the provider or a real API key. The routes still read the synthetic student's own data through the running API and database.

### Single-run verification

| System statement coverage | Linux Chromium run |
| --- | --- |
| Backend, scoped | **80.51% (13,576 / 16,861)** |
| Backend, including unloaded files | 75.36% (13,576 / 18,013) |
| Frontend | **81.54% (7,582 / 9,298)** |

During the #607 review, all 135 scenarios passed in one Linux Chromium run against a fresh PostgreSQL 18.6 database. The reviewer combined PR head `cd5948a0` with main at `f4219859`, built the backend, ran `npm run test:system -w src/frontend -- --project=chromium`, and generated both report scopes from that capture. [Review evidence](https://github.com/LLaammTTeerr/omnicourses/pull/607#pullrequestreview-6320742112)

## 4. Add a scenario

1. Copy `src/frontend/system/degree-audit.scenario.ts` to `src/frontend/system/<name>.scenario.ts`. Import `test` and `expect` from `./fixtures.ts`, never from `@playwright/test`: the fixture is what saves the frontend coverage and fails the scenario on any error a page throws that nothing catches (`page-errors.scenario.ts` checks the check).
2. Reuse the steps in `system/journeys.ts` (`signUpAndOnboard` gives a fresh onboarded student). The page runs in English. Find elements by role and label, or by `data-test` with `page.getByTestId`. The scenario also runs on the two phones, where the sidebar is hidden: open a screen with `page.goto`, or take the sidebar entry or the phone's own control, as `degreeAuditLink` does.
3. Use synthetic data only: made-up names, `@example.com` emails, made-up grades.
4. Run `npm run test:all` and check that the screens you touched now show up in `coverage/system/frontend`.
5. Add a row to [feature-map.md](feature-map.md).

## 5. Manual test cases (#359)

- [ManualTestCases.tex](ManualTestCases.tex): 117 manual system test cases for the 17 use cases that the [use-case index](../../../docs/requirements/use-cases/README.md) marks Built, at least four for each. Each case lists its Actual result, Status, Tester and Date tested.
- [ManualTestReport.tex](ManualTestReport.tex): the summary sheet (17 of 17 built use cases, 117 cases, 117 passed, 0 failed, 0 blocked, 3 defects found: #375 and #376 fixed, #845 open), the environment, the defect list and screenshots ([shots/](shots/)).
- All runs were on staging with synthetic `@example.com` accounts. The scripts, their output and the notes of each run are in `docs/test/evidence/pa5/`:

| Run | Build | Cases | Result |
| --- | --- | --- | --- |
| [4 December](../../../docs/test/evidence/pa5/results-2026-12-04.md) | v0.11.1, `4ecb524` | the first 99 | 94 passed, 1 failed (#375), 4 blocked (no AI key on staging) |
| [26 and 27 December](../../../docs/test/evidence/pa5/results-2026-12-27.md) | `c36f82d`, `280e90a` | the 5 that had not passed | 5 passed |
| [29 December](../../../docs/test/evidence/pa5/results-2026-12-29.md) | `1bb3d0c` | 18 new: UC-07 and the screen of UC-08 | 18 passed |

## 6. Automated test report (c.4, #361)

- [AutomatedTestReport.tex](AutomatedTestReport.tex): the testing agents, every unit, browser-mode and system test case with its result, the feature and use-case map with functional coverage, and the coverage screenshots ([shots/](shots/)), from one run on 19 December 2026.
- Each case with its script and result: [unit-results-2026-12-19.csv](../../../docs/test/evidence/pa5/unit-results-2026-12-19.csv), [browser-results-2026-12-19.csv](../../../docs/test/evidence/pa5/browser-results-2026-12-19.csv) and [system-results-2026-12-19.csv](../../../docs/test/evidence/pa5/system-results-2026-12-19.csv).
- No figure in the report's result tables is typed by hand; the test setup and testing agents tables are. [c4-vitest-reporter.mjs](../../../docs/test/evidence/pa5/c4-vitest-reporter.mjs) records each Vitest case, [c4-tables.mjs](../../../docs/test/evidence/pa5/c4-tables.mjs) turns the run's records in [c4-2026-12-19/](../../../docs/test/evidence/pa5/c4-2026-12-19/) into the three CSV files and those result tables: `node docs/test/evidence/pa5/c4-tables.mjs`. To record a new run, see that folder's [README](../../../docs/test/evidence/pa5/c4-2026-12-19/README.md).

## 7. Presentation evidence

- The 19 December report records 137 scenarios with at least five for each of the 17 built use cases. It reports 91.7% functional coverage across the Vision and 80.46% scoped backend and 80.06% frontend system statement coverage.
- The report preserves four original phone failures in the notification scenarios and records the successful five-project notification rerun after [#719](https://github.com/LLaammTTeerr/omnicourses/pull/719). On 21 December, all seven notification scenarios passed again in each phone project on `d2b6dc85`. Reproduce with `npm run test:system -w src/frontend -- notifications.scenario.ts --project=phone-chromium --project=phone-webkit` after building the backend.
- [The planner prerequisite scenario](../../../src/frontend/system/planner.scenario.ts) gives the demo a reproducible starting point. Onboard a synthetic APCS 2024 student, place CS470 without CS469, and show the rule engine's prerequisite issue in Plan check.
- The presentation was given on 29 December 2026 ([#361](https://github.com/LLaammTTeerr/omnicourses/issues/361), closed).
