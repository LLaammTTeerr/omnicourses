# Review round 2: 52-error-codes-tied

Verdict: approve. No blocking findings.

## Round 1 finding
- AccessAdmin.vue literal codes: fixed in 3167db45. The script imports COMMON_ERROR_CODES, CURRICULUM_ADMIN_ERROR_CODES and ADMIN_ACCESS_ERROR_CODES from './error-codes.js'. Lines 93-95 assign codes from the lists, line 237 compares duplicateCode through the list, and the template uses a new computed `lookupMissing` (line 88). Each value is the same literal as before, so data-code, class and icon render the same. AccessAdmin.spec.ts checks data-code 'not_found', 'validation_failed' and 'permission_required', and it passes. The 'refused' marker stays a literal. It is a local UI marker, not a backend code, and nothing compares it.
- Round 1 non-blocking file name: admin-access-errors.ts is renamed to admin-access-error-codes.ts (100% similarity). The import in admin-write.service.ts and in error-codes.spec.ts is updated, and no reference to the old name remains in src, scripts, docs, .github, AGENTS.md or README.md.

## Non-blocking
- AccessAdmin.vue:88: `lookupMissing` is declared above `lookupRefusal`, which it reads. This works because a computed is evaluated lazily, but declaring it after `lookupRefusal` reads more naturally.
- The round 1 import-order nit still stands (cosmetic).

## Checked
1. Behaviour of the new commit: compared the 3167db45 diff line by line. The values are identical and the template output is the same.
2. Contract: the earlier check that openapi.json, migrations and lockfile have no diff still holds, and the new commit does not touch them.
3. Tests: the new commit changes only the spec's import path. No it/expect is lost.
4. Completeness: no remaining reference to admin-access-errors.
5/7. Structure and scope: one file rename plus the AccessAdmin script and template. Nothing in the off-limits paths.
6. Rules: all 4 commits are signed (G) with Conventional subjects. There is one empty changeset. `node scripts/lint.mjs` passes, `npm run typecheck` passes, and the frontend tests in src/admin plus terms.spec.ts pass (19 files, 429 tests).
8. Mutations, each run then restored, with the worktree left clean: backend accountDeletionPending changed to 'account_deletion_waiting' fails the "admin-access" case; frontend duplicateCode mistyped as 'duplicat_code' fails the "curriculum-admin" case.
10. Literal codes left in src/frontend/src outside specs: only the plan load-issue codes (plans/, sharing/). These are not error codes and are out of scope, as in round 1.
11. The cross-tier mechanism is unchanged and the lint layer check passes.
