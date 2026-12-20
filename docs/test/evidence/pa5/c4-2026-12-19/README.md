# Records of the c.4 run of 19 December 2026

The records behind every result table of [AutomatedTestReport.tex](../../../../../report/assignments/PA5/AutomatedTestReport.tex). `node docs/test/evidence/pa5/c4-tables.mjs` reads them and writes the three CSV files next to this folder and the report's result tables.

| File | What it holds | Written by |
| --- | --- | --- |
| `unit-backend.json`, `unit-frontend.json` | Every unit case: script, name, result (`passed`, `failed`, `skipped` or `expected failure`) and the first line of its error | [c4-vitest-reporter.mjs](../c4-vitest-reporter.mjs) |
| `browser.json` | Every browser-mode case once per browser (`project`) | the same reporter |
| `browser-rerun.json` | The browser-mode spec file with failed runs, rerun alone in the browser that failed | the same reporter |
| `system.json`, `system-rerun.json` | Every scenario run: script, scenario, project, result and the first line of its error, for the first run and for the rerun of its failed runs | `c4-tables.mjs extract`, from Playwright's JSON report |
| `coverage-*.json` | The per-file statement, branch and function counts of each coverage report | `c4-tables.mjs extract`, from each report's `coverage-summary.json` |

Playwright's own JSON report also holds each run's output and attachments. The extract keeps the fields above and drops the rest.

## Record a new run

Change `RUN_DATE` in `c4-tables.mjs`, then from the repository root, with `RAW` a scratch folder outside the repository and `REPORTER=docs/test/evidence/pa5/c4-vitest-reporter.mjs`:

```bash
C4_RESULTS_FILE=$RAW/unit-backend.json npm run test -w src/backend -- --reporter=dot --reporter=$PWD/$REPORTER
cp -r src/backend/coverage $RAW/cov-unit-backend
C4_RESULTS_FILE=$RAW/unit-frontend.json npm run test -w src/frontend -- --reporter=dot --reporter=$PWD/$REPORTER
cp -r src/frontend/coverage $RAW/cov-unit-frontend
C4_RESULTS_FILE=$RAW/browser.json npm run test:browser -w src/frontend -- --reporter=dot --reporter=$PWD/$REPORTER
(cd src/frontend && C4_RESULTS_FILE=$RAW/browser-rerun.json npx vitest run --config vitest.browser.config.ts --project <browser> <failed spec file> --reporter=dot --reporter=$OLDPWD/$REPORTER)
npm run build -w src/backend
PLAYWRIGHT_JSON_OUTPUT_FILE=$RAW/playwright-system.json npm run test:system -w src/frontend -- --reporter=dot,json,html
npm run coverage:system -w src/frontend
(cd src/frontend && node system/report.mjs --include-unloaded)
for scope in backend frontend backend-including-unloaded; do cp -r coverage/system/$scope $RAW/cov-system-$scope; done
PLAYWRIGHT_JSON_OUTPUT_FILE=$RAW/playwright-system-rerun.json npm run test:system -w src/frontend -- --last-failed --reporter=dot,json,html
node docs/test/evidence/pa5/c4-tables.mjs extract $RAW
```

Run the coverage reports before the rerun: the rerun replaces the raw coverage of the first run.
