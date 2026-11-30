# Goal audit, re-check of six bullets (30 Nov 2026)

Auditor: independent, read-only. Code: `main` at 78b8e8b, compared with 40d9def. Two commits since: #317 (880886f) and #318 (78b8e8b). CI, Release and Deploy are green on 78b8e8b (`gh run list`). `node scripts/lint.mjs` runs without installed packages: "Lint passed". `node --test scripts/lint.test.mjs`: 51 pass. No local Vitest. The CI log of run 46432624168 shows `admin/error-codes.spec.ts` (3 tests), `terms.spec.ts` (12) and `database/migration-pins.spec.ts` (36) passing.

## Bullet 1: one owner per concept. Now: partly met

- Earlier gap: admin error codes and the term month table were copied by hand with no test; `CreditCaps` was declared twice.
- Error codes: the backend now has `COMMON_ERROR_CODES` (`common/error-codes.ts`), `CURRICULUM_ADMIN_ERROR_CODES` and `ADMIN_ACCESS_ERROR_CODES`. `src/frontend/src/admin/error-codes.spec.ts` imports them and expects `toEqual` on each frontend copy. A rename on either side fails it. Every swapped literal kept its string (diff checked).
- Term table: `terms.spec.ts` compares the three first months and `TERM_NUMBERS` with `backend/src/terms/term.ts`. It ties the constants, not the `currentTerm` logic.
- `CreditCaps`: declared once (`audit/api.ts:112`); `plans/api.ts:114` re-exports it.
- I took every value of the six backend `*_ERROR_CODES`/`*_ERRORS` constants and searched non-spec frontend files. Outside `admin/`, only `curriculum_not_found` appears (`audit/api.ts:200`). It is checked against the contract enum (`audit/api.spec.ts:138`). The other hits are status kinds (`api.ts:97`), not codes.
- Still there: `dashboard/dashboard.ts:99` copies `compareTerms` (`plans/board.ts:18`). ADR 0020 does not list it as an exception. #241 asks Hoà about it ("two helpers the dashboard takes"). Also, codes the filter derives from the status name are not the constant. The spec cannot see them.
- Who: the owner of `dashboard/` (Hoà). One line; minor under section 3.1.

## Bullet 2: coherent modules. Now: partly met

- Earlier gap: `PlanEditorView.vue` 962 lines, `DashboardView.vue` 906.
- Now: 961 and 905 lines (`wc -l`). #241 says "`PlanEditorView.vue` is untouched and stays your call" (Hoà).
- PROGRESS claims Lâm chose the small points and then a stop ("B", 30 Nov 09:10 UTC). I cannot check Discord; it is the record's claim.
- Who: the frontend owner. An agent could split the file, but the owner holds it.

## Bullets 8 and 10: locality, little coordination. Now: partly met (unchanged)

- Earlier gap: `layers.mjs`, `features.ts` and `router.ts` are shared hot spots.
- Nothing structural changed. Adding a feature means: `features.ts` (44 lines), 2 lines (import, list entry); `router.ts` (118 lines), 2 lines (import, spread). The routes themselves live in a per-feature `routes.ts` (16 files). `layers.mjs` (162 lines): one line per new cross-folder edge; existing backend features have 2 to 8. #318 added two more lists (`fileCycleExceptions`, `failureLogHomes`). Plus one architecture.md table row.
- This is the composition root ADR 0020 intends. It chose explicit lists over globs, with reasons (lines 20, 25, 26). Line 47 accepts that a green PR can turn `main` red.
- Who: nobody, by design. The edits are appends of one or two lines. Section 12 forbids raising coordination cost for uniformity, and the last bullet of section 13 allows an intentional, justified, bounded exception. The one lever is the Project Lead's: require branches to be up to date, or a merge queue.

## Bullet 11: enforcement. Now: met

- (a) Cross-tier error codes: `admin/error-codes.spec.ts`. Cannot catch status-derived codes or a new code the frontend never learns.
- (b) Error text in logs: lint rule `no-logged-error-text`. Per ADR 0020 it misses a whole error object, a stringified error, a message copied first, and the frontend. `bootstrap-cli.ts:14` no longer prints `error.message`.
- (c) Applied migrations: `database/migration-pins.spec.ts`. I recomputed all 17 SHA-256 values (LF); all match. It cannot tell an applied migration from an unapplied one; a pin edited in the same PR passes, though a reviewer sees it.
- (d) File cycles: lint rule `file-cycle`; one listed exception (the curriculum entities). Type-only cycles are not counted (ADR 0020 line 28). The depgraph tool agrees: backend one file cycle (listed), frontend none.

## Bullet 13: preserved. Now: met

- Earlier gap: #286, #279 and #276 had no recorded decision.
- #240 body and a comment of 30 Nov 07:16 UTC say Lâm confirmed #286 and #279 ("AA", 07:15 UTC). #241 says Hoà confirmed #276 ("A", 09:08 UTC). Every confirmation is posted by the `LLaammTTeerr` account, which the mission uses. GitHub cannot corroborate it. This is the standard the earlier audit accepted for the other "Decided by Lâm" lines.
- `git diff 40d9def..HEAD -- src/backend/openapi.json src/backend/src/database/migrations` is empty.
- One small behaviour change: `bootstrap-cli.ts` now prints a failure kind and stack frames for an unexpected error, not its message. Operator script, justified by hard rule 3; untested.

## The eight earlier "met" bullets

Not broken: lint, cycles, contract and CI as before. Bullet 12 keeps the same leftovers: `flattenErrors`, `normalizePrintedCode` and `previewPlanIssues` are still used only by specs.

## Verdict now

Met 10, partly met 4 (bullets 1, 2, 8, 10), not met 0.

What remains:
- Bullet 1: the dashboard's `compare` copy. Owner: Hoà (#241).
- Bullet 2: `PlanEditorView.vue` and `DashboardView.vue`. Owner: Hoà; the Project Lead chose to stop (record's claim).
- Bullets 8 and 10: shared append-only lists. By design (ADR 0020); only the Project Lead can change the ruleset.
- Low value: the misleading `referenced_item` example on `ApiErrorDto` (`common/api-errors.ts:9`) is contract text, so a person decides.

Concrete items an agent could still do: remove the three exports used only by specs (`flattenErrors`, `normalizePrintedCode`, `previewPlanIssues`). They are low value; PROGRESS chose to leave them, and section 14 allows that.
