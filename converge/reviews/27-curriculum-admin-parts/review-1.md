# Review round 1: batch 27, curriculum admin screen in parts

Verdict: approve. No blocking findings.

Branch cvb/27-curriculum-admin-parts, base 9a65989148420a6952cece326f010991036fcba5, commits ea08342, 1c04abe, a3163c1 (all signed G, Conventional subjects).

## What I checked
1. Behaviour, line by line against the old CurriculumAdmin.vue:
   - course-links.ts: Scope, linkWrites, late, stayWhileBusy, dropLinkProblem, recheckLink, linkCode, link (incl. late-callout branch, nextTick focus on #link-code), linkProblem: verbatim.
   - program-dialogs.ts: ProgramAsk, programForm, detailsFailed, opening, readProgram, openProgramDialog, editProgram, addCohort, editCohort, finishProgram, saveProgramDetails, saveCohort, recheckProgram, programProblem, cohortProblem: verbatim.
   - Setup order kept: watch(groups) -> useAdminDialog(asking) -> useWrites(link) + stayWhileBusy -> useAdminDialog(program) -> cohort watcher (immediate) -> openId watcher. Route-leave guards register in the same order.
   - Templates of CurriculumBanner, RequirementGroups, GroupCourses: same markup; handlers now emit with $event synchronously, so rememberOpener still sees currentTarget.
   - aria-controls: old `openGroup ? 'group-panel' : undefined`, new `hasOpenGroup` = groups.some(id === openId): equivalent.
   - Dropped `expanded.value = new Set()` from the cohort watcher: verified equivalent. load() (saved-document.ts) sets document = null and status = 'loading' synchronously, so the v-else-if="curriculum" block, and RequirementGroups with it, unmounts on every cohort change. load() is only called from that watcher and the failed-state retry (only reachable after a load that already reset). showSaved() never nulls the document, so notes stay expanded after a save, as before. Non-quiet loadPrograms (retry) nulls cohort and fires the watcher anyway.
   - v-model:link-code via defineModel: parent ref updated by the native v-model listener before the @input -> code-input -> dropLinkProblem, as before.
   - No new request paths; nothing fires twice (composables are called once in setup).
2. Contract: diff of openapi.json, migrations, package-lock.json, backend: empty.
3. Tests: `git diff --stat -- '*.spec.ts' '*.e2e-spec.ts' '*.test.mjs'`: empty. CurriculumAdmin.spec.ts untouched.
4. Completeness: no name retired; class-model.md lists the new parts and composables.
5. Structure: depgraph base vs head: no file or folder cycles, admin folder dependsOn/usedBy unchanged; +5 files, +41 edges, all inside admin/. CurriculumAdmin.vue 795 -> 382 lines.
6. Repo rules: no comments in new files, no magic numbers added, no dependency, lint passes (incl. vue-style-scoped), one empty changeset (matches other refactor batches, e.g. 25-dto-files).
7. Scope / off-limits: AdminView.vue, ImportAdmin.vue, csv-file.ts, admin/messages/, dashboard/, backend: untouched.
8. Ran: `vitest run src/admin` 17 files / 365 tests pass; browser `Admin.browser.spec.ts` 17 pass; `vue-tsc` clean; `node scripts/lint.mjs` passes.
9. Scoped CSS: every rule sits in the file that holds the element its last selector matches (banner, groups, panel/courses, admin-late stays in parent); @media blocks split accordingly. Specificities unchanged.
10. My own DOM comparison (jsdom, mockApi, base archive vs HEAD archive in scratchpad, data-v-* stripped): 12 states identical byte for byte: nothing chosen, loaded, second group open, note state, group edit, prerequisites editor, offering terms, group save failed (409 duplicate_name), link failed (404 not_found), program dialog, add cohort, delete confirm. No screenshots of my own; the implementer reports pixel/computed-style matches.
11. Nothing changed in the protected files.

## Non-blocking
- course-links.ts:11 owns `export interface Scope`, which is the whole screen's scope; program-dialogs.ts and CurriculumAdmin.vue import it from the link composable. Consider housing it where the screen defines scope (e.g. keep it in CurriculumAdmin's sibling, or next to useSavedDocument usage) in a follow-up.
- RequirementGroups.vue:17 `hasOpenGroup` re-derives what the parent's openGroup already knows; a boolean prop (or passing openGroup) would avoid the duplicated lookup.
- useCourseLinks returns linkWrites whole so the parent can call clear() and read busy; fine for a move, but a narrower return would make the boundary clearer later.
- docs/analysis-and-design/sequence-diagrams/UC-11-maintain-curriculum.md:4 "drawn from" file list does not name the new files; acceptable since the participant is still CurriculumAdmin.
- Implementer's finding (a): pre-existing stylesheet-order specificity tie between AdminView's :deep(.admin-section .table th[scope='row']) and .admin-section .admin-groups tr.noted > * in dev mode. Worth its own issue; not caused here.

## Implementer's stated omissions (read after writing the above)
UC-11 doc left as is, no new spec (pure move), expanded reset relying on unmount: all agree with my findings.
