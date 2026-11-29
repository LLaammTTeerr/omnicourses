## Summary

Admin forms now decide "did my save land" by asking the change list, not by re-typing its field rules. Seven admin catch blocks now call `reportFailure` instead of re-typing "keep a 401 quiet, otherwise log". Behaviour does not change: the logged text is the same string.

```
src/frontend/src/admin/forms.ts            group, program, cohort and calendar "matches" = "no changes"; textMatches and the hand-written calendar comparison removed
src/frontend/src/admin/forms.spec.ts       + table test: "matches" equals "no changes" for 13 cases
src/frontend/src/admin/CatalogAdmin.vue    3 catch blocks call reportFailure
src/frontend/src/admin/AccessAdmin.vue     reloadStale calls reportFailure
src/frontend/src/admin/saved-document.ts   reload catch calls reportFailure
src/frontend/src/admin/store.ts            program list catch calls reportFailure
src/frontend/src/admin/program-dialogs.ts  details-to-edit catch calls reportFailure
src/frontend/src/admin/store.spec.ts       + spec: a 401 logs nothing, a 503 logs once
.changeset/43-admin-checks-and-logs.md     empty changeset
```

This is a PR of round 3 of the codebase-convergence work, stacked on the one below. It stays a draft until the PR below it has merged. Its base is `refactor/cv-41-field-error-codes`, so the diff shows only this PR.

Task: https://discord.com/channels/1556599748763320410/1576412082625052812

## Why this design (required)

- **Decision:** A "matches" function returns `Object.keys(changes).length === 0` through one helper, `noChanges`. The identity checks a new record needs (`withCode`, `withIdentity`) stay in front of it. The catch blocks call `reportFailure` with the same words as before.
- **Alternatives considered:** Leave it: a rule changed in the change list could drift from its "matches" twin. Drop `withCode`: it needs an edit to `forms.spec.ts:155`, which still passes `true`. Make `AccessAdmin.vue` use `programMatches`: its rows hold only id, code and nameVi, so it would compare fields they lack. Convert the sites that log only when the server gave no answer: a different rule on purpose, left alone (`AccessAdmin.vue`, `ImportAdmin.vue`, `write.ts`, `saved-document.ts` read path).
- **Evidence:** `textMatches` and the 13-line `calendarEventMatches` are deleted; the diff is 59 insertions and 40 deletions in 9 files. `reportFailure` (`src/frontend/src/async-load.ts`) already keeps a 401 quiet and logs "<what> failed:". `readFailure` imports are removed from `store.ts` and `program-dialogs.ts`.

## Evidence it works

- **Before:** Each "matches" held its own copy of the field rules. Seven catch blocks held their own copy of the 401 rule. No test pinned that a 401 logs nothing.
- **After:**
  - `forms.spec.ts`: "says a saved record matches exactly when the entered form would change nothing". It needs both matching and non-matching cases. No existing line of the spec changed.
  - `store.spec.ts`: "a failed read of the program list" (401 logs 0 times, 503 logs once).
  - Independent reviewer:
    - Old and new "matches" agree field by field, including the trimming, the `endsOn` fallback and blank-to-null.
    - Every converted catch block logs the same string as before and keeps its control flow.
    - The sites meant to stay untouched are untouched. No diff in the backend, `openapi.json`, migrations or the lockfile.
    - Admin unit specs (402 tests) and the admin browser spec (17) passed.
  - Verification on the integrated branch: unit-be=1310 unit-fe=1450 e2e=381 browser=68. On the layer below this one (#290): unit-be=1310 unit-fe=1447 e2e=381 browser=68.

## Merge danger

- **Door:** Two-way. No migration, no contract change.
- **Blast radius:** Frontend admin screens only: catalog, access, programs and cohorts, calendar. If a "matches" were wrong, a save that landed could show as unsaved, or the reverse. If a catch were wrong, a 401 would log or a failure would go silent.

## Checklist

- [x] Every commit is signed (`git log --show-signature`)
- [ ] CI is green
- [x] I can explain every line in this diff without the AI that wrote it
- [ ] Discord task moved to **Doing** and tagged with this PR number

🤖 Generated with [Claude Code](https://claude.com/claude-code)
