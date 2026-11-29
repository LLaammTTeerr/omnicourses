# Review round 2: 43-admin-checks-and-logs (cvb/43-admin-checks-and-logs, 0f87a088..9ef3d8cd)

Verdict: approve. No blocking findings.

## Round 1 blocking item
- withCode (forms.ts:179-180): settled. It is kept, and the reason is written in the body of 9ef3d8cd and in report.md: dropping it would edit forms.spec.ts:155, which still passes `true` as the third argument, and AccessAdmin's rows (AccessProgram: id, code, nameVi) have no nameEn or faculty. That matches what I found in round 1. Done.

## New commit 9ef3d8cd (program-dialogs.ts)
- The catch that loads the details to edit now runs `if (!reportFailure('Loading the details to edit', e)) return;`. It logs the same string as the base ('Loading the details to edit failed:'). A 401 still returns early without setting detailsFailed, and any other failure still sets detailsFailed, so control flow is the same. readFailure is no longer used in that file, and its import was removed. The admin layer already imported ../async-load.js, so this adds no new edge. It is a seventh site beyond the brief's six. Round 1 suggested it, the logic is the same, and it is in its own commit, so it is in scope.

## Non-blocking
- 9ef3d8cd: the withCode decision belongs to item 1 (d48494d6), but its reason is recorded in a catch-block commit. Squash merge makes this moot. Optional.
- program-dialogs.ts:3: the '../async-load.js' import sits after '../curriculum/api.js'. The neighbouring imports are in alphabetical order. Lint does not flag it. Optional.
- forms.spec.ts table test: the call pairs are repeated by hand (carried over from round 1). Optional.

## Checked
- Everything from round 1 (see review-1.md) still holds for d48494d6 and 13f43294. I re-read the full diff.
- Runs on HEAD 9ef3d8cd: frontend vitest src/admin, 17 files, 402 passed. Browser config src/admin, 17 passed. vue-tsc typecheck clean. node scripts/lint.mjs passed. The implementer reports verify.sh ALL PASS; I did not re-run it.
- grep: `signed_out` checks remain only at the sites the survey says to leave alone (saved-document.ts:49, AccessAdmin.vue:79, ImportAdmin.vue:144, write.ts) and in errors.ts/problem.ts.
- Signatures: all 3 commits are G, with Conventional subjects. One empty changeset.
- Scope: nothing changed in the backend, AdminView.vue, ImportAdmin.vue, dashboard/ or package-lock.json. forms.spec.ts and store.spec.ts only gain lines.
