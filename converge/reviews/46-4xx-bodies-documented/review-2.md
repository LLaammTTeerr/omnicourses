# Review round 2: 46-4xx-bodies-documented (ff87baca..ceb0ddb3)

Verdict: approve. No blocking findings.

## Round 1 fix
- .changeset/46-4xx-bodies-documented.md now holds '"@omnicourse/backend": patch' and one sentence naming the six 400 answers and saying the answers do not change. It is the only new file under .changeset/. Fixed.

## New commit ceb0ddb3 (signed G, Conventional subject)
- Changes only the changeset and moves the ApiErrorDto import after the '../auth/...' import in four controllers (round 1 nit). Import order only; no runtime change.

## Non-blocking (carried over, not taken; fine)
- openapi-document.spec.ts: third copy of readFileSync(join(__dirname, '..', 'openapi.json')); a shared helper would remove it.
- The new test ignores a 'default' response (none today) and accepts an empty schema {}.
- ApiErrorDto.message is string | string[] but renders as type object (pre-existing).

## What I checked
1. Whole diff ff87baca..HEAD: six @ApiBadRequestResponse decorators gain type: ApiErrorDto, descriptions byte for byte; imports; one new it() in openapi-document.spec.ts; changeset; openapi.json.
2. openapi.json diff: only the six 400 responses gain an application/json $ref ApiErrorDto; no migration or lockfile change.
3. Tests: no test lost; spec unchanged since round 1 (where it failed on the base file naming the six and passed on HEAD). vitest openapi-document.spec.ts on HEAD: 5 passed.
4. CV_OPENAPI_CHANGE=1 verify.sh ... openapi: RESULT: ALL PASS.
5. npm run lint: exit 0. Backend typecheck: exit 0.
6. git log: three commits, all G, Conventional subjects. No off-limits files touched.
7. Real 400 bodies were probed in round 1 ({statusCode, code, message}, message a string or list), which matches ApiErrorDto; the new commit does not change runtime code.
8. Implementer report.md read after these findings: its stated omissions (helper, oneOf) match the non-blocking items above.
