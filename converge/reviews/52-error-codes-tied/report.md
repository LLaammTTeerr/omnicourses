
## Review round
- Blocking (AccessAdmin.vue typed code literals): right. Now imports COMMON/CURRICULUM_ADMIN/ADMIN_ACCESS code lists from ./error-codes.js; lookup refusal codes, the duplicate_code check and the template's not_found test (new computed lookupMissing) use them. Rendered output and data-code unchanged.
- Non-blocking taken: admin-access-errors.ts renamed to admin-access-error-codes.ts (imports and spec updated).
- Not taken: import order, strict toEqual in the spec (accepted by reviewer).
- Commit 3167db45. Verify: RESULT: ALL PASS; COUNTS unit-be=1349 unit-fe=1472 e2e=383 browser=76.
