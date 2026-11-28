# Review round 1: 32-migration-failure-log (cd39d81)

Verdict: changes requested (one blocking doc gap). The code fix itself is correct.

## Blocking
1. docs/analysis-and-design/architecture.md:283 (decision log, 2026-11-26) says a log line names a failure by class and SQLSTATE, and only "for a failure that is not a database error" also holds the "at" frames. failure-kind.spec.ts:41 pins that rule ("the class and the SQLSTATE are all it may log"). The batch adds stackFrames() precisely to bypass that rule: migrate.ts and seed.ts now print frames for a QueryFailedError. The brief asks for that, and frames hold no values (checked), but the recorded rule now contradicts the code and nobody updated it. The implementer's report flags the divergence but leaves it unrecorded.
   Fix: add a dated line to the decision log (or amend line 283): the migrate and seed scripts print the class, the SQLSTATE and the "at" frames for every error, including database errors, because the frames hold no value and show which migration failed. The deploy log no longer holds the statement, parameters, message or detail.

## Non-blocking
- Check 8: with base migrate.ts restored and failure-report.ts kept, every test in src/database still passes (4 files, 11 tests). Nothing pins the wiring: reverting migrate.ts or seed.ts to console.error(error) slips through. The new test "fails on untouched code" only because the module does not exist yet. Suggestion: move the whole catch handler (print failureReport, exit 1) into failure-report.ts as one exported function, and test it with spies on console.error and process.exit. Both scripts then use .catch(thatFunction), which also pins the exit code.
- failure-kind.ts stackFrames: an Error whose stack is not a string (for example stack = 12) throws "split is not a function". This was already true of failureStack. In the scripts, the rejection then goes unhandled: Node prints the new TypeError (no secret) and still exits non-zero. Fix: typeof error.stack === 'string' ? error.stack : ''.
- stackFrames keeps any message line that starts with whitespace and "at ". A message holding "\n    at <value>" leaks that line (probe: new Error('first\n    at leaked secret') prints "at leaked secret"). This was already true; PostgreSQL messages are single-line in practice.
- Frames are capped at V8's default of 10, so an async migration frame may not show up. Optional.
- seed.ts change is justified: it printed error.message, and a PostgreSQL message can quote a value (for example invalid input syntax ... "value"). The report says so.

## Checked
- Behaviour: failureStack old vs new is equivalent (non-Error -> undefined, QFE -> undefined, else the frames). failureKind is unchanged. migrate.ts: the success path, the console.log text and process.exit(1) are unchanged. seed.ts: only the printed text changed.
- Contract: openapi.json, migrations, package-lock.json, deploy/ and docs are untouched. No route, DTO or class name changed.
- Tests: only one new spec (4 its); failure-kind.spec.ts is untouched and passes.
- Probe (check 9): a plain Error with password=secret, a QFE with parameters, query and detail, a QFE-like object, null, undefined, a number and a symbol all print no secret and none throw. The two edge cases are listed above.
- Check 8: done, and the working tree is restored clean.
- Completeness: no name was retired. failureStack is still used by notifications.service and logFailure.
- Structure: database -> common is an existing edge, and lint (layers) passes. Small change.
- Rules: no comments, .js suffixes, one commit with signature G and a Conventional subject, one empty changeset. typecheck, lint and the backend unit tests pass.
- Scope: no off-limits files are touched. deploy/server/omnicourse-deploy is untouched and still runs migrate.js && seed.js, relying on a non-zero exit.
