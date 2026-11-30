# Review round 1: 52-error-codes-tied

Verdict: changes requested (one blocking finding).

## Blocking
1. src/frontend/src/admin/AccessAdmin.vue:234, 280, 281 (and the assigned codes at 90-92) still compare error codes typed as string literals at the comparison:
   - 234: `problem.code === 'duplicate_code'` (the same check that program-dialogs.ts:180 now makes through `CURRICULUM_ADMIN_ERROR_CODES.duplicateCode`).
   - 280/281: `lookupRefusal.code !== 'not_found'` / `=== 'not_found'`, where lookupRefusal.code is set at 90-92 to the literals 'not_found', 'validation_failed', 'permission_required'.
   Task item 2 ("each code a screen compares against comes from one list") and review check 10 are not met: a mistype or rename here passes every test. AccessAdmin.vue is not on the do-not-touch list (only AdminView.vue and ImportAdmin.vue's template are).
   Fix: import COMMON_ERROR_CODES, CURRICULUM_ADMIN_ERROR_CODES and ADMIN_ACCESS_ERROR_CODES from './error-codes.js' in AccessAdmin.vue's script, use them at 90-92 and 234, and in the template at 280-281 (or expose a computed such as `lookupMissing = lookupRefusal.value?.code === COMMON_ERROR_CODES.notFound`). The rendered output and data-code stay the same.

## Non-blocking
- File names do not match: backend curriculum-admin/admin-error-codes.ts vs admin-access/admin-access-errors.ts, both holding only a codes constant. Pick one pattern, e.g. admin-access/admin-access-error-codes.ts.
- Import order: several curriculum-admin services put `./admin-error-codes.js` between '../common' imports (access-admin.service.ts:4, admin-lookups.ts:3, program-admin.service.ts:3). Cosmetic.
- error-codes.spec.ts uses toEqual on whole objects, so adding a backend code the screens never compare also fails the spec and forces a frontend copy. That is stricter than needed, but it is acceptable and keeps the lists simple.
- The 'client_error' fallback (FALLBACK_CLIENT_ERROR_CODE) stays outside COMMON_ERROR_CODES. Fine, since no screen compares it.

## Checked
1. Behaviour: compared every backend throw site in the diff line by line with the base: admin-write.service.ts (2), api-errors.ts (notFound, validationFailed, fieldValidationFailed, fieldProblemFailed, clientErrorCode), admin-errors.ts (prerequisiteCycle, importRejected, payloadTooLarge, compressedBody, referencedItem), access-admin, admin-lookups, catalog-admin (3), csv-import, curriculum-admin, program-admin (3). Every constant's value is the literal it replaced; status, message and extra fields are unchanged. Frontend errors.ts, problem.ts, course-links.ts and program-dialogs.ts: every replacement has the same value. CONFLICT_CODES keeps the same order and the same literal type. terms.ts and term.ts: only `export` added.
2. Contract: no diff in openapi.json, the migrations, package-lock.json or the package.json files.
3. Tests: two spec files changed. Both only add a test; terms.spec.ts changes only its import line. No it/expect lost.
4. Completeness: VALIDATION_FAILED is retired and nothing refers to it anywhere (src, scripts, test, docs). The only leftovers are the AccessAdmin.vue literals above. The academic-calendar module uses only the common helpers (notFound, fieldProblemFailed), which now use COMMON_ERROR_CODES.
5. Structure: no new folder edges in the backend (curriculum-admin to common and admin-access to common already existed). The frontend specs import backend source exactly as admin/references.spec.ts does. The backend code constants sit in decorator-free files so the frontend spec can import them, which explains the separate files.
6. Repo rules: no comments added, .js suffixes present, every commit signed (G), Conventional subjects, exactly one empty changeset. `node scripts/lint.mjs` passes. `npm run typecheck` passes. Frontend admin, error-codes and terms specs: 19 files, 429 tests pass.
7. Scope: nothing touched in rules/, ai/, advisor/, dashboard/, AdminView.vue, csv-file.ts or ImportAdmin.vue.
8. Mutations, each run and then restored with git checkout; the worktree is clean:
   - backend impactChanged changed to 'impact_was_changed': the spec fails on "curriculum-admin" and shows the key and both values.
   - frontend permissionRequired mistyped as 'permision_required': the spec fails on "admin-access" and names it.
   - backend TERM_3_FIRST_MONTH changed to 7: terms.spec fails and shows the diff.
9. Every request gets the same answer (see 1). The openapi.json diff is empty.
10. Literal codes left in src/frontend/src outside specs: AccessAdmin.vue (blocking, above). Out of scope: plan issue codes ('load_not_checked', 'load_above_maximum', 'load_below_minimum' in plans/ and sharing/), which are not error codes and are already contract-checked. The `case` strings in problem.ts are Failure kinds, not codes.
11. The cross-tier spec reuses the references.spec.ts mechanism (a relative import of backend source from a frontend spec). The lint layer check passes.
