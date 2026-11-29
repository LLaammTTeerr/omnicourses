# Review round 1: 46-4xx-bodies-documented (cvb/46-4xx-bodies-documented, ff87baca..ac4691ce)

Verdict: changes requested (1 blocking finding).

## Blocking
1. .changeset/46-4xx-bodies-documented.md:1-2. The changeset is empty (`---\n---`). The brief says this batch changes the published contract and so needs a real changeset: `"@omnicourse/backend": patch` and one sentence.
   Fix: replace it with something like:
   ---
   "@omnicourse/backend": patch
   ---

   The API contract now documents the `{ statusCode, code, message }` body of the 400 answer of GET /academic-calendar, GET /notifications, PATCH /users/me, GET /users/me/audit, PUT /users/me/onboarding and PUT /users/me/transcript. The answers themselves do not change.

## Non-blocking
- notifications.controller.ts:8, onboarding.controller.ts:8, transcript.controller.ts:7, users.controller.ts:8: the new `import { ApiErrorDto } from '../common/api-errors.js'` goes after the local imports. Every other controller sorts its imports by path (see plans.controller.ts:4, guides.controller.ts:4). Move it after the '../auth/...' import. Lint passes either way.
- openapi-document.spec.ts:28: this is the third copy of `readFileSync(join(__dirname, '..', 'openapi.json'), 'utf8')` in the file (lines 9 and 14 are older). A file-level `const committedContract = () => readFileSync(...)` would remove the repetition.
- The new test does not check a `default` response (none exists today), and it accepts an empty `schema: {}`. Neither matters now. It does catch a 4XX wildcard key (startsWith('4')) and a response whose only content is another media type.
- Already true before this batch: ApiErrorDto.message is `string | string[]` in TypeScript, but it renders as `type: object` in the contract. The real bodies carry a string or a list of strings. A future batch could declare it with oneOf. Out of scope here.

## What I checked
1. Behaviour: the only runtime-file changes are the six `@ApiBadRequestResponse` decorators (`type: ApiErrorDto` added, every description byte for byte the same) and four new imports. No logic changed.
2. Contract: the openapi.json diff touches exactly the six 400 responses. Each one gains a content block with application/json and $ref ApiErrorDto, and the descriptions are unchanged. No change to migrations, package-lock.json, routes, DTO fields, class names or codes.
3. Tests: one `it` added to src/backend/src/openapi-document.spec.ts. No other test file changed, and no assertion was lost.
4. Completeness: nothing was retired.
5. Structure: the backend controllers already import ApiErrorDto from common, so this adds no new cross-folder edge. This is the smallest change that does the job.
6. Repo rules: no comments, .js suffixes, no new dependency. Both commits are signed (G) and have Conventional subjects. There is exactly one new .changeset file, but it is empty (blocking 1).
7. Scope: no change under rules/, ai/, advisor/ or the frontend.
8. Real bodies: I used a throwaway e2e probe in the scratchpad (probe/bodies.probe.ts, booting via test/support/app.ts) and did not touch the worktree. Results:
   - academic-calendar: `to` before `from` gives a string message; a bad date or academicYear gives a list.
   - notifications: a bad limit, kind or before gives a list.
   - PATCH users/me: a bad studentId or an unknown field gives a list.
   - audit: only asOfYear, or asOfNumber=9, gives a list.
   - onboarding `{}` gives a list.
   - transcript `{rows:[{}]}` and `{}` give a list.
   Every body has exactly the keys statusCode, code ('validation_failed') and message. That matches ApiErrorDto, whose message is string | string[]. No route answers a wider 400 shape.
9. New test logic, replayed: on the base commit's openapi.json it lists exactly the six "METHOD path 400" entries; on HEAD it lists none. `vitest run src/openapi-document.spec.ts` on HEAD: 5 passed.
10. `CV_OPENAPI_CHANGE=1 verify.sh ... openapi` printed RESULT: ALL PASS.
11. Also passed: typecheck-be (exit 0), `npm run lint` (exit 0), and `verify.sh unit-fe unit-be` with ALL PASS (unit-be 1273, unit-fe 1420). The frontend contract specs need no change.
12. The implementer's report.md does not exist at the given path, so I could not compare against its stated omissions.
