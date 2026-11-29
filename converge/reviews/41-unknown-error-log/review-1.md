# Review round 1: 41-unknown-error-log (cvb/41-unknown-error-log, 67efd3d5)

Verdict: changes requested (2 blocking, both in the same 20 lines of the filter).

## Blocking

1. src/backend/src/common/coded-error.filter.ts:9-20 and 49-50, with the spec: the branch that keeps a shaped 5xx's status and message has no test.
   Problem: a shaped 5xx is an http-errors error or a plain object with statusCode 5xx, e.g. `{ expose: false, statusCode: 503, status: 503 }`. The client gets that status and message only because `LoggedFailure` mimics the http-errors shape that Nest's private `isHttpError` looks for (the `expose` boolean, `status === statusCode`, an Error instance). I removed `readonly expose = false;` and all 12 filter specs still pass, but the client bodies change. Base and HEAD both answer the http-errors 503 with `[{statusCode:503,message:"svc secret"},503]`; the mutant answers 500 "Internal server error". A plain `{statusCode:502,message}` object also changes, from 502 to 500. If Nest changes `isHttpError` later, this regression would go unnoticed too.
   Fix: in the spec, add "keeps the status and message of a shaped 5xx": an http-errors 503 and a plain `{ statusCode: 502, message }` object. Assert the reply equals the base reply, and that each is logged once by its kind with no message.

2. src/backend/src/common/coded-error.filter.ts:9-20: a simpler design does the same job without imitating a Nest internal.
   Problem: `LoggedFailure` (an IntrinsicException with the fields `expose`, `status` and `statusCode`) exists only to pass Nest's duck-typed `isHttpError` check and skip its log. The base filter replies to an `HttpException` with `getResponse()` and `getStatus()` and never logs it.
   Fix: return `new HttpException({ statusCode, message }, statusCode)` from `loggedAndAnswered`. Use (exception.statusCode, exception.message) when the error is shaped, otherwise (500, UNKNOWN_ERROR_MESSAGE). Then delete `LoggedFailure` and the `IntrinsicException` import. I fed the filter by hand and it shows the reply is byte for byte the same: same body object, same status, and no second log line. The new test from finding 1 still guards it.

## Non-blocking

- coded-error.filter.ts:55: `'unknown method'` is an inline string literal, while its sibling `UNMATCHED_ROUTE` is a named constant. Name it too, or drop the fallback: on HTTP, `method` is always set.
- The 4xx test covers an HttpException 404 and an http-errors 413. A plain-object 4xx (non-Error `{statusCode: 404, message}`) goes down the same branch and is not covered. Optional.
- The implementer's report (scratchpad/batches/41-unknown-error-log/report.md) does not exist, so I could not check its stated omissions. Item 5 of the brief needs a report that lists the e2e output and says what an operator now sees.

## What I checked

1. Behaviour, by feeding the filter by hand (a temporary spec, now removed) on HEAD and on the base filter. I compared client bodies and log calls:
   - plain Error "value secret-123": body is the same (500 Internal server error). Log: base had the message; HEAD has "Unhandled error in PATCH /api/plans/:id: Error" plus the "at" frames only.
   - QueryFailedError with a statement, parameters, code 23505 and a detail: body is the same. Log: "…: QueryFailedError, SQLSTATE 23505", with no stack, statement, parameters, message or detail.
   - thrown string: body is the same. Log: "…: string". The base logged the string itself.
   - HttpException 500: body is the same ("boom secret" is passed through, as before) and nothing is logged, as before.
   - NotFoundException: body is the same (coded 404) and nothing is logged.
   - http-errors 503 and plain object 502: bodies are the same. Log by kind ("Error" with frames, "object").
   - null: body is the same. Log "…: object".
   - In every case there is exactly one log line: IntrinsicException stops the base class from logging again.
2. Contract: the diff touches no openapi.json, migrations or package-lock.json. `verify.sh … contract` passes, and `CV_OPENAPI_CHANGE=1 verify.sh … openapi` prints RESULT: ALL PASS. No route, DTO, status or code changed.
3. Tests: only coded-error.filter.spec.ts changed. Every existing it() and expect() is kept. The Logger spy moved from inside replyTo to module scope, which does not weaken any assertion. The 4 new tests check: the exact log line, one call, no value, URL, query string or header in the log, the plain 500 body, SQLSTATE, the "no route" fallback, and that a 4xx is not logged. On the base filter, 3 of the new tests fail; on HEAD, all 12 pass. Gap: finding 1.
4. Completeness: nothing was retired. bootstrap.ts still creates the filter the same way. The e2e output now shows "ERROR [ExceptionsHandler] Unhandled error in PUT /api/users/me/transcript: Error" and "… DELETE /api/users/me: Error" with frames only. The route pattern carries the /api prefix. No test depends on the old log text: notifications.e2e-spec's error spy counts only its own lines, and its request answers 200.
5. Structure: the new import is common/failure-kind.js, in the same folder, so there is no new cross-folder edge and no cycle. The added complexity is LoggedFailure (finding 2).
6. Repo rules: no comments, no dependency, .js suffixes. One signed commit (G) with a Conventional subject. Exactly one new, empty changeset. The architecture.md decision-log line is dated 2026-11-29 and written in the existing style.
7. Scope: 4 files, none off limits (no ai/, advisor/, frontend, csv-import or PR #166 files).
8. On the base filter, the new tests fail (3/12). The worktree was restored and git status is clean.
9. The hand feed is in item 1.
10. The route comes from req.route.path (the pattern), with "no route" when there is none. The spec asserts that a raw URL with ?token=…, a Bearer header and a body never appear in the log. e2e confirms the pattern carries the prefix.

Verification: `verify.sh <wt> omnicourse_cv_fa typecheck lint unit-be build e2e contract` → RESULT: ALL PASS (unit-be 1266, e2e 379). `CV_OPENAPI_CHANGE=1 verify.sh … openapi` → RESULT: ALL PASS.
