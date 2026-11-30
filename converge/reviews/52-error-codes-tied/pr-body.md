## Summary

The admin screens compared error-code strings typed by hand, and the frontend repeated the ADR 0009 term month table. No test failed when the backend renamed a code or changed a month. The backend codes are now named constants, the screens read them from one list, and two specs fail when the frontend and backend differ. Behaviour does not change.

```
src/backend/src/common/error-codes.ts                       new: validation_failed, not_found, payload_too_large
src/backend/src/curriculum-admin/admin-error-codes.ts       new: the curriculum-admin codes
src/backend/src/admin-access/admin-access-error-codes.ts    new: permission_required, account_deletion_pending
src/backend, services and error helpers                     literals replaced by the constants
src/backend/src/terms/term.ts, src/frontend/src/terms.ts    the three first-month constants are exported
src/frontend/src/admin/error-codes.ts                       new: the same three objects for the screens
src/frontend/src/admin (errors, problem, course-links,
  program-dialogs, AccessAdmin.vue)                         codes come from that list
src/frontend/src/admin/error-codes.spec.ts                  new: frontend lists equal backend constants
src/frontend/src/terms.spec.ts                              new case: months and TERM_NUMBERS equal the backend's
docs/analysis-and-design/architecture.md                    error answers and term encoding rows name the constants and specs
.changeset/52-error-codes-tied.md                           empty changeset
```

This pull request is separate from the stack: its base is `main`. It is the one improvement an independent final audit of the convergence work named as still doable without a decision.

Task: https://discord.com/channels/1556599748763320410/1576855809399459960

## Why this design (required)

- **Decision:** Backend constants sit in small files without Nest imports, so the frontend spec can import them. The spec compares whole objects with `toEqual`. This is the mechanism of `admin/references.spec.ts`: a relative import of backend source from a frontend spec.
- **Alternatives considered:** Leave it (rejected: a rename passes every test). An enum for `code` in `openapi.json` (rejected: a contract change, which this pull request must not make). A new cross-tier mechanism (rejected: the existing import reaches the constants).
- **Evidence:** `architecture.md` says each feature names its error codes as constants, and `curriculum-admin` had none. The term table was written in `terms/term.ts` and `terms.ts` with no test between them. Round 1 of the review found `AccessAdmin.vue` still comparing literals; it is fixed.

## Evidence it works

- **Before:** Renaming a backend code or mistyping a frontend code failed no test. Changing a backend term month failed no test.
- **After:** `error-codes.spec.ts` ("are the codes the server answers for %s", one case per feature) and the new case in `terms.spec.ts` ("has the same first months and term numbers") pin the values.
  - Mutations, each restored afterwards: renaming a backend code, mistyping a frontend code and changing a backend term month each fail the new specs and name the value.
  - Review: round 1 found error-code literals still typed in `AccessAdmin.vue`. A fix commit moved them to the list and renamed `admin-access-errors.ts` to `admin-access-error-codes.ts`. Round 2 approved.
  - The reviewer compared every changed backend throw site with the base: each constant equals the literal it replaced, and status, message and extra fields are unchanged.
  - The reviewer found no diff in `openapi.json`, the migrations or the lockfile, and no test lost.
  - Integrated branch: COUNTS unit-be=1349 unit-fe=1472 e2e=383 browser=76. On `main` before this pull request (40d9def): unit-be=1349 unit-fe=1468 e2e=383 browser=76. e2e=383 browser=76.
- **Not covered:** code comparisons outside the admin screens (auth, account, plans), and an enum for `code` in the contract, which would be a contract change.

## Merge danger

- **Door:** two-way. No migration, no contract change: `openapi.json` is untouched.
- **Blast radius:** small. The curriculum-admin, admin-access and academic-calendar answers and the admin screens (curriculum, access, import, calendar) could break if a constant had a wrong value. The reviewer checked each value against the literal it replaced.

## Checklist

- [x] Every commit is signed (`git log --show-signature`)
- [ ] CI is green
- [x] I can explain every line in this diff without the AI that wrote it
- [ ] Discord task moved to **Doing** and tagged with this PR number

🤖 Generated with [Claude Code](https://claude.com/claude-code)
