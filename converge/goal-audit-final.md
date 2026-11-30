# Goal audit, final (30 Nov 2026)

Auditor: independent, read-only. Code: `main` at 40d9def (v0.9.0), compared with 3c4da22d. Records: `converge/PROGRESS.md` at 0d84e54 (pushed to `origin/refactor/converge`). The range holds 78 commits; about a third are outside the mission (#214, #245, #257, #258, #166, docs).

## Checks I ran

- `node scripts/lint.mjs`: passed; CI runs it with 45 lint tests (`ci.yml:151`).
- `gh run list`: CI, Release, Deploy green on 40d9def (CI on 18e67f9 was cancelled, superseded).
- depgraph, backend: one folder cycle, `auth <-> users`, and one file cycle, the three curriculum entities. Frontend: `fileCycles: []`. The 19-folder frontend "cycle" is an artefact of `(root)` holding kernel and composition files; `frontend-layers` rules at file level (ADR 0020).
- No operation added or removed; `@Public()` 7 before and after; `deploy/` and `.github/` changed only by #283.

## A. Section 13

| # | Bullet | Verdict | Evidence / missing |
|---|---|---|---|
| 1 | One owner per concept | partly met | **Credit caps:** `rules/credit-caps.ts:21-25`; two identical frontend `CreditCaps` types (`audit/api.ts:112`, `plans/api.ts:113`). **Passing grade** (`rules/grades.ts:7`) and **session cap** (`auth.service.ts:20`): one definition each. **Plan issue codes** (`rules/types.ts:223`) and **permissions** (`admin-grant.entities.ts:5`): frontend copies contract-checked (`plans/api.spec.ts:116`, `admin/api.spec.ts:269`). **Term:** the ADR 0009 month table is written in both `terms/term.ts:13-15` and frontend `terms.ts:10-12`, with no test tying them; plus a dashboard copy (#241). **API error codes: gap.** `admin/errors.ts:5,108-124` compares about 12 code strings by hand; `ApiErrorDto.code` is a plain string; no test ties them. architecture.md:270 promises one code constant per feature; curriculum-admin has none. |
| 2 | Coherent modules, discoverable contract | partly met | The architecture.md module table is enforced by rule `module-index`. Still large: `PlanEditorView.vue` (962 lines) and `DashboardView.vue` (906)., held for the owner (#241). |
| 3 | No unexplained competing implementations | met | The `CapMeter` and `IssueCard` variants are explained in ADR 0020. `everyRowExempt` is defined once. Graduation `id` kept on purpose (#266); nothing parses it now. |
| 4 | Explicit dependency directions | met | `scripts/layers.mjs` (`backendEdges`, kernel, composition, feature edges), enforced by lint, and ADR 0020. |
| 5 | Unapproved cycles removed | met | Every remaining cycle is listed in ADR 0020 "Accepted exceptions". Not enforced: a new file cycle inside one folder. Lint checks folder edges only. |
| 6 | Logic decoupled from UI, frameworks, storage | met | The purity test is `rules/rules.service.spec.ts:153` ("imports no framework … not even as a type"). Two derivations in the browser (explorer "unlocks", the dashboard's credit sum) are open questions in #240. |
| 7 | State ownership understandable | met | Eight Pinia stores, one per file in their owner (`auth/store.ts`, `admin/access.ts`, `notifications/store.ts` …); `users/account-state.ts` owns deletion state; `auth` owns sessions. Transitions not audited in depth. |
| 8 | Changes stay local | partly met | `layers.mjs`, `features.ts` (14 changes in November) and `router.ts` (18) are shared hot spots. `layers.mjs` turned `main` red once (#214). |
| 9 | Features built and verified within boundaries | met | Feature folders, a `routes.ts` per feature, tests beside the code, and `npm run verify`. |
| 10 | Agents need little coordination | partly met | PROGRESS records restack conflicts and `layers.mjs` collisions. |
| 11 | Automated enforcement | partly met | Twelve lint checks, schema drift (`test/schema-drift.e2e-spec.ts`), contract specs, the purity spec and `repo-config.spec.ts`. Claimed but not enforced: (a) cross-tier error codes; (b) "never log an error message": `curriculum-admin/bootstrap-cli.ts:14` prints `error.message`; (c) "applied migrations are never edited": `migrations/index.spec.ts` checks only names and listing; (d) file cycles inside a folder. |
| 12 | Legacy retired | met | Gone: `AdminErrorDto`, id parsing, the six per-feature drift tests (#253) and the known-gap list (#276). Leftovers: production exports used only by specs: `flattenErrors` (`common/api-requests.ts:57`), `normalizePrintedCode` (`common/course-code.ts:10`) and frontend `previewPlanIssues` (`plans/api.ts:198`, older than the mission). `advisor/`, `streamChat` and `AiUnavailableDto` wait for #77. |
| 13 | Function, data, security and contracts preserved | partly met | See B. Four behaviour changes have no recorded decision by a person. |
| 14 | Exceptions intentional and bounded | met | ADR 0020 lists seven exceptions; `frontendLayerExceptions = []`. |

Count: met 8, partly met 6, not met 0, cannot tell 0.

## B. Section 9

**Contract diff, 3c4da22d..HEAD.**
- Added: schemas `ApiErrorDto`, `FieldErrorDto`, `FieldErrorValuesDto`, `ValidationFailedDto` and three `Term*CoverageDto`. Fields `fieldErrors`, `kind`/`subjectId`, `loadCredits` and the enum value `past_term_no_attempt`. New 4xx responses on four auth routes. Limits (`maxItems` and others).
- Removed or changed in meaning: `AdminErrorDto` was renamed. `NotSharedDto.error` became `code`, and every 4xx body drops Nest's `error` field (#285).
- Behaviour: rules #311-#313; session cap #277; migration log #278; session delete #286; error log #289.

**Who authorised what:**
- #280, #282, #285: Lâm, 28 Nov (issue #240 comment, #265, #266).
- #277, #278, #275, #283: Lâm, S1A to S4A, 28 Nov 16:32 UTC, as recorded in PROGRESS.
- #290, #293: Dũng, "A", 29 Nov, at Lâm's delegation.
- #311 to #313: Dũng, 29 to 30 Nov. Corroborated by his own account in the PR approvals ("This is R1 as I answered it").
- "Decided by Lâm" lines are posted from the account the mission uses; they name person and date but GitHub cannot corroborate them.

**No person's decision found for:**
1. **#286** deletes expired, over-age and revoked session rows every hour, which also changes the account export. #240 asked "Wanted?". The box is ticked "Done: #286" with no "Decided by". Dũng approved the PR; the question was the Project Lead's.
2. **#276** reloads the import screen on a grant change and adds wording for three reference sentences. Both were questions to Hoà (#241), still unticked.
3. **#279** puts the limits in the contract. Additive; PROGRESS says its prompt was withdrawn unanswered.
4. **#289** stops logging the message and stack of unexpected errors. Grounded in AGENTS.md hard rule 3; acceptable.

#285 and #282 landed after tag B2, as the decisions required. **Migrations:** no migration file was modified (`--diff-filter=MD` lists only `index.ts`, one append). The one new migration comes from #257, which is not a mission PR.

**Tests:** 1748 to 2075 titles. All 33 vanished titles are explained: six replaced by schema drift (#253), three listed in #239, one retired by #277, the rest renamed or removed by feature PRs #214, #245, #166.

Large deletions were moves (#231, #224, #233). Sampled weakenings are explained: #285 drops a 413-without-code case (the filter now always codes it); #279 swaps "no upper limit" for the documented column maximum (docs only, `onboarding.dto.ts` +1 line); #282 swaps an `id` assertion for `kind`. Only one `expect` line left `rules/*.spec.ts` before #311. I did not read every assertion.

## C. Section 11, records

- Architecture map: `architecture.md` (updated 29 Nov; module table lint-enforced). **Met.**
- ADRs: 0020 is accepted. Decisions are written into ADR 0002 (dead sessions), 0012/0013 (R2, R3) and 0014 (R1). **Met.**
- Task pool: PROGRESS plus #240, #241 and #242, with Rejected and Deferred lists. **Met.**
- Resume from PROGRESS alone: yes from "Now (30 Nov)", which matches Git; older sections contradict it. **Partly met.**

**False or stale in PROGRESS:**
- The header still says "State on 28 Nov … 24 pull requests".
- "Boundaries" still says the contract, rule results and openapi.json are fixed, although rounds 2 and 3 changed them.
- "How to resume" says the worktrees were removed on 28 Nov. Six exist again.
- The "Needs a decision" list keeps items 1, 2, 3, 5, 7, 8, 8b and 11 as open, but they are done.
- "Deferred BA-4" is done (#263).
- "#295 (draft, top of the stack)" is stale.

**Stale on GitHub:**
- #241 still lists two items that #276 did, unticked.
- #242 carries `ready-for-agent` but its body says "Blocked by: #77".
- #240 still says ADR 0019's PR #264 "waits for one approval"; it merged on 28 Nov.

## D. Section 14, what is left

| Candidate | Where | Value | Needs a person? |
|---|---|---|---|
| Tie API error codes (and term months) across tiers | `admin/errors.ts:5,108-124`, backend helpers. The misleading example `referenced_item` sits on `ValidationFailedDto`, `PermissionRequiredDto`, `PrerequisiteCycleDto` and `ImportRejectedDto` | Medium. #285 made codes the client contract; a renamed code breaks a screen silently | No, as a spec that imports the backend constants (pattern: `references.spec.ts`) plus a curriculum-admin code constant. An enum in openapi.json would be a contract edit |
| Split `PlanEditorView.vue` | 962 lines | Medium-high | Ownership, not product; deferring is defensible (Hoà fixed it on 29 Nov, #300, #303) |
| Lint for logging messages | `bootstrap-cli.ts:14` | Low-medium | No |
| Pin applied migrations by hash | `migrations/index.spec.ts` | Low-medium | No |
| Production exports used only by specs | `flattenErrors`, `normalizePrintedCode`, `previewPlanIssues` | Low | No (the backend route stays) |
| `ApiErrorDto.message` typed `object` | contract | Low | Yes (type change) |

Judgement: the high-value structural work has largely converged. One medium item, the error-code tie, is actionable with no decision. The rest is low value or owner-held.

## E. Open ends

- **Local worktrees, branches, `omnicourse_cv_*` databases:** rightly wait for the owner (sections 9, 10).
- **#154 remainder:** rightly deferred. The CSV row wording needs the `ImportAdmin.vue` template, and Hoà's open issues #270 and #272 touch it.
- **#240 open items**: each is product, schema, CI or deploy work. Rightly a person's.
- **#241:** owner questions; the code-quality ones sit in Hoà's area. Rightly held.
- **#242:** blocked by #77 (the owner's open PR).
- **#316:** a screen choice for the frontend owner. Rightly held.

## Verdict

**goal reached except for the listed items that need a person**
- The code meets section 13 in substance: explicit, enforced boundaries; only approved cycles; owners for the sampled concepts; legacy retired; no migration edited; no test silently dropped.
- Contract and rule changes trace to Lâm or Dũng with dates, except #286, #276 and #279 (and #289, which an existing rule justifies). They are approved by teammates but have no recorded decider.
- PROGRESS's "Now" section is accurate, but its older sections and three issue bodies are stale.
- What is left is records work and one medium item; section 14 stops on high-value work, so none of it makes the goal "not reached".

### Do before stopping
1. Bring PROGRESS.md in line with "Now": the header, Boundaries, How to resume, Needs a decision, Deferred, and #295.
2. Tick the two #241 items done by #276. Fix #242's label. Correct #240's #264 line.
3. On #240 and #241, state plainly that #286, #276 and #279 shipped without a recorded decision by the person asked, so Lâm and Hoà can confirm them or ask for a revert.
4. Not blocking: a test that ties the frontend error codes (and the term month table) to backend constants, with a curriculum-admin code constant as architecture.md:270 states.
