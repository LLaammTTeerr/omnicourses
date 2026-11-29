# Review of the conflict resolution: 42-service-field-errors moved onto the stack (29 Nov 2026)

Verdict: approve. No findings.

1. `creditTotalMismatch` and `WRONG_TOTAL` in `src/backend/src/curriculum-admin/curriculum-admin.service.ts`: for every kind with each total null, 0 or a number (18 cases, run as a temporary spec and deleted) the resolution returns the same field, rule, each, values and message as the batch's version, and the same message string as the stack tip's version. That includes groups where both totals are set.
2. Only that function and constant differ from a clean move of the file.
3. `git range-diff`: the first moved commit differs only in that function; the other four are identical.
4. eca2cc9f changes only a description in `common/api-errors.ts` and the regenerated `openapi.json`. Nothing in the backend, the admin frontend, the docs or the contract still calls the rule `courseCode`.
5. No comments added; names are clear.
