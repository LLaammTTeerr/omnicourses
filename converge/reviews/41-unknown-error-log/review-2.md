# Review round 2: 41-unknown-error-log (cvb/41-unknown-error-log, b867cd0a..c92780ca)

Verdict: approve. No blocking findings.

## Round 1 fixes
1. Shaped 5xx test: done. New spec "keeps the status and message of a shaped 5xx and logs each once by its kind" (http-errors 503 'svc secret', plain {statusCode:502,message:'objmsg'}). It asserts the exact base reply (503/502 with {statusCode,message}), two log calls, and no message text. Mutation: forcing the non-shaped branch fails exactly this test.
2. Simpler design: done. LoggedFailure and the IntrinsicException import are gone; loggedAndAnswered returns serverError(statusCode, message) = new HttpException({ statusCode, message }, statusCode) (new helper in api-errors.ts). BaseExceptionFilter.catch replies to an HttpException with getResponse()/getStatus() and never logs it, so one log line. Mutation: returning the raw exception (base logs it again) fails 3 specs on the call count.

## Behaviour (compared with Nest 12 BaseExceptionFilter source in node_modules)
- Unknown error: base body {statusCode:500,message:'Internal server error'} at 500, logged by ExceptionsHandler with message+stack. Now: same body/status via the HttpException path, logged once through logFailure.
- isHttpError value: base body {statusCode: e.statusCode, message: e.message} at e.statusCode. Now identical (object response kept as is by the HttpException path).
- HttpException 500 / 5xx: returned unchanged as before; neither base nor HEAD logs it (pre-existing, unchanged).
- 4xx (HttpException or http-errors): unchanged path, not logged (spec "is not logged for a 4xx").
- Headers already sent: both paths call end(); HEAD still logs via logFailure.
- Route: request.route.path pattern or 'no route'; method or 'unknown method'. No url, header, body, query. Mutation using request.url fails 3 specs.

## Contract
- Batch diff touches no openapi.json, migration or package-lock. The default openapi step of verify.sh fails only because the stack base (b867cd0a) already differs from origin/main's merge-base by the lower layers (same 1156-line stat for merge-base..b867cd0a); CV_OPENAPI_CHANGE=1 openapi: RESULT: ALL PASS.

## Tests
- Spec file only grows: 5 new it() in "an unexpected error"; no it/expect removed or loosened.
- Base filter with the new spec: 4 of 13 fail (logged-once, query error, shaped 5xx, no-route).

## Verify run
typecheck-be/fe, lint, unit-be (1267), build-be/fe, e2e (379), contract: PASS. e2e log now prints only "ERROR [ExceptionsHandler] Unhandled error in PUT /api/users/me/transcript: Error" and "... DELETE /api/users/me: Error" (plus at-frames). No test depends on the old text.

## Repo rules
Both commits signed (G), Conventional subjects, no comments, .js suffixes, named constants (UNKNOWN_ERROR_MESSAGE, UNMATCHED_ROUTE, UNKNOWN_METHOD), one empty changeset, dated decision-log line in architecture.md in its style. No off-limits file touched. New import common/coded-error.filter -> common/failure-kind stays inside common/.

## Non-blocking
- A deliberately thrown 5xx HttpException (e.g. InternalServerErrorException) is still logged by nobody, as before. Out of scope; could be a follow-up if operators want those visible.
- serverError lives in api-errors.ts with one caller; acceptable as it sits with the other error builders.
