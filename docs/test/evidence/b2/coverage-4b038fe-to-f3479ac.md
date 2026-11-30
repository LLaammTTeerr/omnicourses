# What covers the `src/` changes between `4b038fe` and the B2 tag, 30 November 2026

B2 report §6 item 1 carried the 28 November results to staging `4b038fe` and left one step: "When B2 is tagged, repeat for the `src/` changes after `4b038fe`." B2 is tagged at `f3479ac`. This note names, for each of those changes, the run that covers it, or why no staging run can show it (#325). Written by Dũng with Claude Code.

**Method.** `git log --reverse --oneline 4b038fe..f3479ac -- src/` lists 14 commits. For each one, its non-test files (`git show --name-only`, leaving out `*.spec.ts`, `test/`, `testing/` and `openapi.json`) and whether it changed `src/backend/openapi.json`. `git merge-base --is-ancestor` shows which tested build holds it:

| Build | Holds |
| --- | --- |
| `7e56426` (28 Nov, [`results-2026-11-28-7e56426.md`](results-2026-11-28-7e56426.md)) | every commit below except #166 and #263 |
| `f3479ac`, the tag (28–29 Nov: [admin screens](results-2026-11-28-admin-screens.md), [ADM-07a–j](results-2026-11-29-f3479ac.md), [A11Y-01a–h](results-2026-11-29-a11y.md)) | all 14 |
| `27803eb` (29 Nov, [`results-2026-11-29-27803eb.md`](results-2026-11-29-27803eb.md)) and `40d9def` (30 Nov: [DEP-01e, GUIDE-01o](results-b1-regression-2026-11-30.md), [PLAN-01m](results-2026-11-30-retest-117.md)) | all 14 |

`openapi.json` changed only in #257 and #258, so no other commit changed a route, a request or an answer.

| Commit | What it changed outside the tests | Covered by |
| --- | --- | --- |
| `9677598` #233 | Frontend: each feature's `routes.ts`, `router.ts`, `App.vue`, `shell/nav.ts`, the notification store's effects | A11Y-01a on `f3479ac` (29 Nov) opened every route: `/sign-in`, `/sign-up`, `/onboarding`, `/dashboard`, `/audit`, `/explorer`, `/calendar`, `/guides`, `/plans`, `/plans/all`, `/transcript`, `/notifications`, `/settings`, `/privacy`, `/shared/…`, `/admin`, `/admin/import`, `/admin/calendar`. The administration screens run (28 Nov) and PLAN-01m (30 Nov) used the same routes again. |
| `09cb69a` #234 | Backend: the admin write check moved from `curriculum-admin/` to `admin-access/`; the other files change import lines only | ADM-07a–j on `f3479ac`: every write goes through the moved `AdminWriteService`. 07a checks a signed-out caller, a student and per-program grants, and 07i revokes a grant through `DELETE /api/admin/access/…`. `openapi.json` is unchanged. |
| `89d088f` #235 | Seed: each CLC 2025 course written once, with no value changed | No staging effect. The seed inserts only missing rows (`ON CONFLICT … DO NOTHING`, `seed-curricula.ts`), and staging's CLC 2025 curricula were seeded before. The values are pinned by `clc-2025-courses.spec.ts` and the curriculum seed e2e, green on the tag (CI run 46150225509, report §3). |
| `69917fa` #236 | `common/seed-options.ts` renamed `seeder.ts`; `COUNTED_REFERENCES` exported | No behaviour change: a file name and an export, no route (`openapi.json` unchanged). |
| `07c0220` #237 | The dashboard screen moved into `dashboard/` | RETEST-254, RETEST-261 and B1 PERF-01b–h on `7e56426` (28 Nov) loaded the dashboard; A11Y-01a on `f3479ac` opened `/dashboard`. |
| `3b0c704` #238, `9af7944` #239, `53d426a` #252 | Tests only | Nothing to run on staging. |
| `689b034` #244 | `failure-kind.ts` gains `logWithStack`; `notifications.service.ts` calls it | No behaviour change: the same log line, with or without the stack, as before. Pinned by `failure-kind.spec.ts`. |
| `7df67b1` #253 | Entities declare the checks, keys and index the migrations already create; no migration | No behaviour change: the database is the same. The schema-drift e2e compares entities and migrations, green on the tag. |
| `613f9f9` #257 | Fix: a reload during the session refresh keeps the session | RETEST-255 on `7e56426` (28 Nov): 18 of 18 reloads stayed signed in. DEP-01e on `40d9def` (30 Nov) signed in through the same route. |
| `713b7e2` #258 | Fix: one audit request per dashboard load | RETEST-254 on `7e56426` (28 Nov): 1 audit request per dashboard load. |
| `9574502` #166 | Fix: an empty CSV period cell is saved as blank, not 0 | ADM-07a–i rerun on `f3479ac` (29 Nov), with cases v0.16's wording for 07e and 07h. |
| `f3479ac` #263 | The catalog and access DTOs moved beside their services; import lines elsewhere | ADM-07a–j on `f3479ac` (CSV import DTOs, and the access route of 07i). The moved DTO tests (`catalog-admin.dto.spec.ts`) are unchanged, and `openapi.json` is unchanged. |

**Result:** every change is covered, and no case needs a rerun.
