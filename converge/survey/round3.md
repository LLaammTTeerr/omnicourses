# Survey, round 3 (read-only)

Read on 29 Nov 2026 in `.claude/worktrees/cv-build-fa` at commit `b867cd0a` (main 2feb825 plus stack layers 32 to 36). Every file:line below refers to that commit. Nothing was run; only read, grep and git show.

Checked against: PROGRESS.md ("The stack", "Round 2", "Round 3", "Deferred", "Rejected"), goal-audit.md, final-read.md, tests-scan.md, the nine first surveys, and issues #240, #241, #242. Items already done, rejected or filed are not repeated.

Scope 1 (non-refactor work on main since 27 Nov) was: #245 credit totals, #257 refresh grace, #258 one audit per dashboard load, #166 blank CSV periods. #211 (version), #264 and #260 (ADR status) carry no code. #214, #207 and older were in the base the first surveys read.

## Agent-doable now (best first)

### 1. The admin "did it land" checks re-derive the change lists by hand
- Fact: in `src/frontend/src/admin/forms.ts`, each `xMatches` rewrites the same field rules as `xChanges`: `textMatches` (:58) against `textChanges` (:51), `groupMatches` (:77) against `groupChanges` (:71), and most clearly `calendarEventMatches` (:268-282) against `calendarEventChanges` (:248-266). Both calendar functions spell out trimming, blank-to-null and "an empty end date means the start date", each in its own code. The `withCode` and `withIdentity` options (:181, :202) differ. `withIdentity` is used once (`program-dialogs.ts:158`). `withCode` is used only by `forms.spec.ts:155`. `AccessAdmin.vue` has its own check instead (`programListed`, which compares the code and the Vietnamese name).
- Cost today: change how one field is read (say, trimming the URL) in `xChanges` but not in `xMatches`, and the "saved after all" check (`CalendarAdmin.vue:101,110`, `CurriculumAdmin.vue:131,138`, `program-dialogs.ts:127,145,158`) gives the wrong answer after a lost reply. No test ties the two together.
- Smallest change: make each `xMatches` "the change list is empty" (`Object.keys(xChanges(saved, values)).length === 0`), plus the identity check for a new record. Delete `textMatches`. Either drop `withCode` or have `AccessAdmin.vue` use it.
- Proof: `forms.spec.ts` stays as it is and passes. Add one table test: for every case in that spec, `xMatches` equals "`xChanges` is empty". The admin browser and screen specs pass unchanged.
- Size: S, about 40 lines removed. API contract: unchanged.
- Note: `forms.ts` also holds the `*_FIELDS` lists that `describeProblem` reads. The round-3 build of per-field validation codes (#154) may touch the same file, so do this item after #154 or in the same layer.

### 2. Six admin catch blocks re-type `reportFailure`
- Fact: `reportFailure(what, e)` (`src/frontend/src/async-load.ts:23-27`) logs `"<what> failed:"` unless the answer is 401. Six admin sites write the same thing by hand: "`readFailure(e).kind === 'signed_out'` then return, else `console.error('<what> failed:', e)`". They are `CatalogAdmin.vue:60-61`, `:100`, `:108-109`, `saved-document.ts:62-63`, `store.ts:29-30` and `AccessAdmin.vue:171`. `signed_out` means exactly status 401 (`admin/errors.ts` `readFailure`, with `api.ts:97` mapping 401 to `unauthorized`).
- Cost today: whether a 401 stays quiet is written six more times, and the first surveys counted 23 such sites before #230. The kernel helper exists, and admin screens may import kernel files.
- Smallest change: call `reportFailure('<same words>', e)` at those six sites. Leave alone the sites that log only when the server gave no answer (`AccessAdmin.vue:81`, `ImportAdmin.vue:145-146`, `write.ts:27-30,38-40`, `saved-document.ts:48-51`): that is a different rule, on purpose.
- Proof: the logged text is the same string, so the specs that spy on `console.error` still match. Add one admin spec that a 401 logs nothing.
- Size: S. API contract: unchanged.

### 3. One decorator for "a whole number from 0, or null" and one owner for the int4 maximum
- Fact: `catalog-admin.dto.ts` stacks the same five decorators eight times, for the four period fields of create (:27-53) and of update (:74-100): `ApiProperty`, `ifSet`, `IsInt`, `Min(0)`, `StorableInteger`. #245 built the same stack once as `CreditTotalField` (`curriculum-admin.dto.ts:12-19`), which `program-admin.dto.ts:10` imports from a sibling DTO file. Separately, `onboarding.dto.ts:11` keeps `MAX_STORED_CREDITS = 2_147_483_647`, a copy of `common/column-limits.ts:3` `MAX_INTEGER`.
- Cost today: a change to how a count is checked (its message, its upper bound) has to be made in nine places across three files.
- Smallest change: move the composite to `common/field-validators.ts` beside `StorableInteger`. It takes the `ApiProperty` options, because the period fields say `type: Number` and the totals say `'integer'`. Use it for the 8 period fields and the 6 total fields. Import `MAX_INTEGER` in `onboarding.dto.ts`.
- Proof: `openapi.json` stays byte-identical. The DTO specs (`catalog-admin.dto.spec.ts`, `curriculum-admin.dto.spec.ts`, `program-admin.dto.spec.ts`, `onboarding.dto.spec.ts`) pass unchanged. Their own `INT4_MAX` literals are deliberate independent pins: keep them.
- Size: S to M, about 60 lines removed. API contract: unchanged, as long as each field keeps its `type`. Merging `Number` into `'integer'` would change `openapi.json` and needs a person.
- Note: this touches admin validation, so check for overlap with the #154 build.

### 4. `scripts/lint.mjs`: an export nothing uses, and one ratchet written twice
- Fact: `observedLayerData` (`lint.mjs:629-642`) is exported and imported by nothing. It also repeats the edge rules of the check functions (the feature-edge filter of :475-477, the edge format of :428). It was used once, by the stack-01 review, to compare with `layers.mjs`. `checkFrontendLayers` (:443-468) has its own copy of the "listed but no longer seen" loop that `checkEdgeRatchet` (:397-420) already holds. Five checks each read the file and mask comments again (:117, :139, :162, :505, :564), and two of them repeat the same `.vue` masking line (:132, :167).
- Cost today: a change to how an edge is named must be made in two or three places, and the copy in `observedLayerData` has no test.
- Smallest change: delete `observedLayerData`. Optionally, give `checkEdgeRatchet` a message function and let `checkFrontendLayers` use it. Leave the per-file reading alone unless lint gets slow.
- Proof: `scripts/lint.test.mjs` (43 tests) passes unchanged, and `node scripts/lint.mjs` prints the same result on the tree and on a planted violation of each rule. No rule accepts or refuses anything new. Lint is a CI gate, so the Project Lead may want a word, but what passes and fails does not change.
- Size: S. API contract: unchanged.

### 5. Test helpers copied instead of imported
- Fact (backend e2e): `test/text-fields.e2e-spec.ts:10` re-declares `Account`, `:20-28` re-writes `authed` (from `support/admin.ts:13-27`), and `:30` re-writes `runSuffix` (`support/admin.ts:11`). `authed` is a general helper but lives in a file named `admin.ts`.
- Fact (admin specs): `BOTH_PROGRAMS` and `NO_PROGRAM_PERMISSION` are the same in `CalendarAdmin.spec.ts:17-18` and `CurriculumAdmin.spec.ts:41,57`. The cohort path is in `CurriculumAdmin.spec.ts:34` and `Admin.browser.spec.ts:21`. Program and cohort details are in `CurriculumAdmin.spec.ts:44-56` and `Admin.browser.spec.ts:296-297`. All of these could live in `admin/testing/fixtures.ts`.
- Cost today: when a response shape changes (as #245 did, adding `trainingType` and `totalCreditsMin`), every copy has to be edited.
- Smallest change: `text-fields.e2e-spec.ts` imports `authed`, `Account` and `runSuffix`. Optionally rename `support/admin.ts` to `support/http.ts`, or move `authed` into `support/users.ts`. Move the admin constants into `admin/testing/fixtures.ts`. Do not rewrite the 51 hand-written `Authorization` headers in other specs: that is churn with no gain.
- Proof: the same tests pass with the same counts. Test-only.
- Size: S. API contract: unchanged.

### 6. Constraint names copied from the entities into the service
- Fact: since #253, the entities declare the constraint names: `requirement-group.entity.ts:99,103`, `combined-minimum.entity.ts:66`, `plan-placement.entity.ts:56`. `curriculum-admin.service.ts:299-302` keeps its own four string copies to tell refusals apart. `curriculum-admin.service.spec.ts:8,107,109` keeps a third copy. The same 64-character sentence is also written twice (:123, :134).
- Cost today: the schema-drift e2e test checks the entity names against the database, but not the service copies. A renamed key would leave the service catching nothing, and its unit spec would still pass.
- Smallest change: export the three curriculum key names from their entity files and import them in the service and its spec. That edge (`curriculum-admin -> curriculum`) already exists. The plan-slot key lives in `plans/`: importing it adds a new edge, `curriculum-admin -> plans`, in `layers.mjs`, so leave that one where it is or put the question to the owner. Name the repeated sentence once.
- Proof: `plans.e2e-spec.ts:248` and `curriculum-admin.e2e-spec.ts:291` (refusal paths) and the service spec pass.
- Size: S. API contract: unchanged.

### 7. Which credit column belongs to which group kind is known in three places
- Fact: "a compulsory group stores `creditsTotal`, an elective group stores `creditsTotalMin`" (ADR 0005) is written in `curriculum-admin.service.ts:31-35` (`creditTotalMismatch`, new in #245), `rules/coverage.ts:39` (the engine reads the required credits) and `curriculum/seeds/clc-2025-shared.ts:52-53`. It is also in the test fixtures.
- Cost today: if one side changes (a new kind, say), the admin screen could accept a total the engine never reads, or the reverse.
- Smallest change: one helper in `curriculum/curriculum-rules.ts` (the vocabulary owner), such as `totalFieldOf(kind)`, used by the admin check and the seed builder. Switching `rules/coverage.ts:39` to it is a one-line change that leaves every result the same, but it is in `rules/`: ask the rule-engine owner first, or leave that line.
- Proof: `curriculum-admin.service.spec.ts` (`creditTotalMismatch`), `curriculum-seeds.spec.ts` and the rules specs pass unchanged.
- Size: S. API contract: unchanged.

### 8. A design document still describes the call that #258 removed
- Fact: `docs/analysis-and-design/design-differences.md:30` says the dashboard reads a past term with `fetchAuditAsOf` in `DashboardView.vue`. #258 removed that function. The dashboard now reads past terms from `terms[].cumulativeGroups` of the one audit (ADR 0013:133).
- Cost today: a reader is sent to code that does not exist.
- Smallest change: rewrite the cell to match ADR 0013:133.
- Proof: none needed (doc only). `grep fetchAuditAsOf` finds nothing in `src/`.
- Size: XS. API contract: unchanged.

## For the frontend owner

Nothing to propose. Facts only:
- `dashboard/dashboard.ts:170` adds `passedCredits + overflowInCredits`. The engine computes the same sum for plans (`rules/plan-issues.ts:317`, `projectedCredits`). This is new evidence for the #240 question "a figure the dashboard sums itself" (see "Needs a person").
- #258 left `src/frontend/src/audit/api.ts` with no newline at the end of the file. Cosmetic.
- `onboarding/answers.ts:26` `CREDITS_COLUMN_INT32_MAX` is a frontend copy, but `onboarding/api.spec.ts:38` pins it to the contract. Fine.
- Everything else in the dashboard is already in #241.

## Needs a person

1. **A blank period count is stored two ways on create** (Project Lead, owner of ADR 0011; the builder can then do the cleanup).
   - Creating a course in the form with a period box left empty saves 0: `forms.ts:132` leaves the field out, and `catalog-admin.service.ts:128-131` turns a missing value into 0 (`?? 0` turns null into 0 too).
   - The CSV import saves null (`csv-import.service.ts:101-107`, `withBlankPeriodsKept`, from #166).
   - Emptying a box when editing saves null.
   - ADR 0011:154 says the CSV "does as an emptied period box of the course form does". That holds for editing, not for creating.
   - Question: should a blank always mean "not recorded" (null)? If yes, `newCourseValues` keeps null, the CSV wrapper and its private `PERIOD_FIELDS` list go, and a form-created course with an empty box stores null. That is a behaviour change, so it needs the answer first.
2. **The refresh route re-reads the token the guard already checked** (Project Lead; auth).
   - `auth.controller.ts:59-60` passes the raw `Authorization` header to `auth.service.ts:111`.
   - `:117` parses and hashes the token again to find out whether it was the previous one. The guard found that out a moment before (`authenticate` with `acceptsPrevious`).
   - Option: have `authenticate` say which token matched, so `refresh` takes that flag instead of the header.
   - This is a structure point only. Auth changes are the Project Lead's call.
3. **The figure "counted in the group"** (rule-engine owner Dũng, and Project Lead for the contract).
   - The engine already computes passed plus overflow-in for plans (`plan-issues.ts:317`) and returns it as `PlanGroupCoverage.credits`.
   - The audit does not return it, so the dashboard adds it itself (`dashboard.ts:170`).
   - Adding the same field to `GroupCoverage` and `TermGroupCoverage` would remove the browser's sum. It is an additive change to `openapi.json`.
   - This adds evidence to the existing #240 item. It is not a new item.
4. (Withdrawn after a second look: the new error filter answers exactly what the framework answered before, plus the code. What remains is older: an unexpected error in a request is logged by the framework with its message. That became batch 41 of round 3.)

## Section 13 of goal-audit.md, rows marked "partly met": actionable now?

- Essential complexity kept, accidental reduced (variants, `codedError`): no. The `variant` props wait for #241. `codedError` is now one module (`common/api-errors.ts`), and stack 36 (#285) builds on it.
- Cognitive cost, `layers.mjs` hub; 3.5 Locality; "Modify without coordinating"; "Coordination costs raised" (partly violated): no. It is the price of the lint gate, recorded in ADR 0020, and changing it is a CI-gate decision.
- 3.1 Single source of truth: the remaining copies are in #240 (`class-model.md`). New copies found this round: items 3, 6 and 7 above.
- 3.3 Deep modules (`platformImports`, `seed-options.ts` and others): no. PROGRESS "Next" judged them too small to be worth it, and the audit agrees.
- 3.6 Deletion before addition: items 1, 3 and 4 above delete code.
- Understand a module without the whole repo (PlanEditorView 956 lines, DashboardView): frontend owner, already in #241. CurriculumAdmin is split by stack 33 (#281).
- Know which files are yours: no. An ownership file is not needed for five people.
- Validation and serialization: examined in this round (items 3 and 5 above, and "Looked at and fine"). No second path from an entity to a DTO was found.
- Logging: examined in this round (item 2, private point 4). Backend helpers are one family in `common/failure-kind.ts`.
- Blocked items recorded, optimisation task pool, progress and recovery state, rolled back at the stop: records only, nothing in code.
- Independently reversible: no. It is inherent to stacked pull requests.
- Business logic decoupled from UI (the dashboard sum): needs a person (item 3 above).

## Looked at and fine

- Entity to DTO: every module maps with a plain function next to its service (`groupDto`, `courseDto`, `programDto`, `notificationDto`). `UserDto.from` is the one static method, with 4 callers. Each DTO has a fixed return type, so a missing or extra field fails to compile. There is no second route to the same DTO, no `ClassSerializerInterceptor` and no `@Exclude`.
- class-transformer is used only for `@Transform` (trimming) and `@Type` (nested DTOs). `plainToInstance` appears in specs only.
- `audit.dto.ts` classes `implements` the engine types, so a new engine field without a DTO field fails to compile. The engine object is returned as it is.
- `CourseDto` is reused by the catalog admin and the CSV import (`csv-import.dto.ts:45`). The CSV rows are validated through `CreateCourseDto` (`validateStrict`). One rule.
- Backend logging: `logFailure`, `failureKind` and `logWithStack` in `common/failure-kind.ts`. The rate-limited logger in `notifications.service.ts:123` adds behaviour and is not a copy (first survey). `ai/` loggers belong to #77.
- `src/backend/test/support/`: no duplication besides item 5. `coded-errors.ts` and `setup.ts` (stack 36) fail every e2e test on an uncoded 4xx, so the check can fail.
- `src/frontend/src/testing/`: `contract.ts`, `fetch.ts` and `signed-in.ts` each have one job, and `contract.spec.ts` tests the route matcher.
- The #245 tests: the DTO bounds and the kind check (`creditTotalMismatch`) are pinned both ways, and the e2e tests cover both programs and groups. The new descriptions repeat in pairs between the create and update DTOs: too small to matter.
- The #257 tests: the guard spec checks the flag passed through. The service spec checks the grace query and that revocation still wins. `auth.e2e-spec.ts` adds 88 lines of route-level checks.
- The #258 tests: `rules/audit.spec.ts` compares every term with the as-of audit over three transcripts. `audit.e2e-spec.ts:346-367` does the same over HTTP. Its loop cannot pass on an empty list, because `:344` pins five terms and `:365` reads `terms[0]`.
- The as-of query (`asOfYear`, `asOfNumber`) has had no client in `src/` since #258. ADR 0013:133 keeps it on purpose "for other clients". Leave it unless a person decides otherwise.
- The #166 tests: the unit and e2e tests cover blank, 0 and mixed cells (the open question is item 1 of "Needs a person").
- Spec-local `INT4_MAX` (`catalog-admin.dto.spec.ts:7`, `curriculum-admin.dto.spec.ts:9`): an independent pin, set on purpose by tests-scan. Keep.
- `rules/plan-issues.ts` (365 lines): one check per function, and the projected audit reuses `degreeAudit`. Rule content is not reviewed here (hard rule 1).
- `curriculum-admin.service.ts` (332 lines): one method per route, with raw SQL in small named helpers. `insertLink` is public on purpose for the CSV import (`csv-import.service.ts:273`).
- `AccessAdmin.vue` (441 lines): lookup, grant and revoke, plus the program dialog. Its program-create flow is not a copy of `program-dialogs.ts` (that file handles editing and cohorts).
- `admin/errors.ts` `readFailure` is the one place an admin screen turns an HTTP error into a kind.
