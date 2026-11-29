## Summary

Eight period fields in the catalog admin DTOs repeated the same five decorators. They now use one decorator, `WholeNumberFieldFromZero`, in `common/field-validators.ts`. The credit total decorator moves there too, and onboarding reads `MAX_INTEGER` instead of keeping its own copy. Behaviour does not change.

```
src/backend/src/common/field-validators.ts            + WholeNumberFieldFromZero, CreditTotalField (moved here)
src/backend/src/common/field-errors.spec.ts           + one case: sentence order of the credit totals
src/backend/src/curriculum-admin/catalog-admin.dto.ts 8 stacks of decorators replaced by the shared one
src/backend/src/curriculum-admin/curriculum-admin.dto.ts  imports CreditTotalField from common/
src/backend/src/curriculum-admin/program-admin.dto.ts imports it from common/, not from a sibling DTO file
src/backend/src/onboarding/onboarding.dto.ts          local copy of the maximum removed, uses MAX_INTEGER
.changeset/44-count-field.md                          empty changeset
```

This is a PR of round 3 of the codebase-convergence work, stacked on the one below. It stays a draft until the PR below it has merged. Its base is `refactor/cv-42-admin-checks-and-logs`, so the diff shows only this PR.

Task: https://discord.com/channels/1556599748763320410/1576414576654688501

## Why this design (required)

- **Decision:** One decorator for the eight period fields (four in the create DTO, four in the update DTO). `CreditTotalField` keeps its own body but lives in `common/` beside it. `onboarding.dto.ts` imports `MAX_INTEGER` from `common/column-limits`, which is now the only definition of the maximum in production code. The decorators apply in the same order as before.
- **Alternatives considered:**
  - Leave it: the same five-decorator stack stays in eight places, and `program-admin.dto.ts` keeps importing from a sibling DTO file. Rejected.
  - One shared decorator for both groups: rejected. The period fields register "must not be less than 0" before "must be an integer number". The credit totals register them in the opposite order. One body would change the order of the validation sentences of one group. Whether to unify the two orders is left for a person to decide.
- **Evidence:**
  - Order difference, checked by running both: `creditsTotal: 'x'` gives "must be an integer number" then "must not be less than 0". `theoryPeriods: 'x'` gives the reverse.
  - `src/backend/openapi.json`, migrations and `package-lock.json` are unchanged against the layer below.
  - The diff is 33 insertions and 61 deletions in 7 files.

## Evidence it works

- **Before:** The period fields' sentence order was pinned by `common/field-errors.spec.ts`. The credit totals' order was pinned by nothing. Reordering `CreditTotalField` would have passed CI.
- **After:**
  - Pinning tests: `common/field-errors.spec.ts` (the period order, and a new case for the credit totals that fails when the two validators are swapped), plus the unchanged `catalog-admin.dto.spec.ts`, `curriculum-admin.dto.spec.ts`, `program-admin.dto.spec.ts` and the onboarding DTO spec.
  - Independent reviewer, who approved with no blocking remarks:
    - Ran base and HEAD side by side with 14 values through all 14 fields, one body with every field at once, and the onboarding credits field. The refusal bodies (message and `fieldErrors`) are byte-identical.
    - Regenerated the OpenAPI contract: no difference from the base.
    - Confirmed `MAX_INTEGER` in `common/column-limits.ts` is the only production definition and nothing imports `CreditTotalField` from `curriculum-admin.dto.ts` any more. The dependency graph has no new cycle.
    - Confirmed `rules/`, `ai/`, `advisor/` and the frontend are untouched.
  - A second commit, `8b11dbd0`, applied the reviewer's three remarks: the new order case, `WholeNumberFieldFromZero` takes the description directly instead of an options interface, and one import list is back in alphabetical order.
  - Verification on the integrated branch: unit-be=1311, unit-fe=1450, e2e=381, browser=68. On the layer below this one (#291): unit-be=1310 unit-fe=1450 e2e=381 browser=68.

## Merge danger

- **Door:** two-way. No migration or contract changes.
- **Blast radius:** low. The create and update DTOs for catalog periods, the credit totals of requirement groups and programs, and the onboarding credits-per-term field. A wrong order would change validation messages on those admin and onboarding forms.

## Checklist

- [x] Every commit is signed (`git log --show-signature`)
- [ ] CI is green
- [x] I can explain every line in this diff without the AI that wrote it
- [ ] Discord task moved to **Doing** and tagged with this PR number

🤖 Generated with [Claude Code](https://claude.com/claude-code)
