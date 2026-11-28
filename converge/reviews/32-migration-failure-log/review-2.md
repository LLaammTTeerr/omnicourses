# Review round 2 — 32-migration-failure-log

Verdict: approve.

## Round 1 finding
- docs/analysis-and-design/architecture.md:284 — FIXED. A dated 2026-11-28 line now says migrate and seed print the error class, SQLSTATE and "at" frames for every error, database errors included, that frames hold no value and show which migration failed, that it amends the 2026-11-26 line for these two scripts only, and that the deploy log no longer holds the statement, parameters, message or driver detail.

## New commit 6bea17d reviewed
- failure-report.ts: shared reportFailureAndExit (console.error once, exit FAILURE_EXIT_CODE = 1). migrate.ts and seed.ts use it via .catch. Exit 1 on failure, 0 on success unchanged; deploy/server/omnicourse-deploy untouched (it relies on non-zero exit through &&).
- failure-kind.ts: stackFrames now treats a non-string stack as empty. Before, a non-string stack made failureStack throw on .split; now it returns undefined. This is a safe change in failureStack (notifications.service), covered via failureReport spec "error whose stack is not text".
- Spec: new reportFailureAndExit test pins printed-once, kind in output, exit(1). No test lost; failure-kind.spec.ts untouched.
- Checks: vitest database+common 46/46 pass; tsc clean; npm run lint: see below; contract diff (openapi, migrations, lockfile, deploy, advisor, ai) empty; signed G commits, Conventional subjects; one empty changeset.

## Non-blocking
- migrate.ts:1 import of ./failure-report.js placed before ./data-source.js; seed.ts keeps alphabetical order. Swap for consistency.
- seed.ts: for a plain Error the operator now sees only the class name and frames, not the message (before, seed printed the message). Intended by the decision; the PR text should say so.
- stackFrames has no direct spec in failure-kind.spec.ts; covered only through failureReport.

lint output:
    1..2
ok 11 - module-index
  ---
  duration_ms: 3.867373
  type: 'suite'
  ...
1..11
# tests 43
# suites 11
# pass 43
# fail 0
# cancelled 0
# skipped 0
# todo 0
# duration_ms 606.882206
