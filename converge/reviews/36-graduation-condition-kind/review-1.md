# Review round 1: 36-graduation-condition-kind (cvb/36-graduation-condition-kind, 9a65989..62e559c)

Verdict: approve. No blocking findings.

## Checked
1. Behaviour. rules/graduation.ts only adds `kind` and `subjectId` to each condition literal; ids, descriptions, citations, statuses, order and the done/not_yet logic are unchanged. present.ts: conditionFor matches kind+subjectId (same result as the old id match, since the engine builds id from exactly those); conditionLabel and conditionAnchor give the same output for every kind the engine emits. Only edge difference: conditionAnchor with a group/combined kind and a null subjectId now returns '#graduation' instead of '#group-undefined' (unreachable under the contract).
2. Differential check (temporary script in scratchpad/diff36, outside the repo): base and HEAD src/backend/src compiled with tsc, 14 audits from audit.spec.ts fixtures (graduating, missing ZZB1, empty, rising, cohort 2020, exempt, PE, fail, in progress, unmatched, no total, standard training type, as-of term 2024/2) plus a direct graduationStatus call. All 14 are JSON-identical once kind and subjectId are removed from the graduation conditions (key order included). In every HEAD condition, subjectId null means id === kind, and otherwise id === 'group:'/'combined:' + subjectId.
3. Contract. The openapi.json diff adds only GraduationConditionDto.kind (an enum of 8 values) and subjectId (["string","null"], uuid), and adds both to required. No migration or package-lock change. `CV_OPENAPI_CHANGE=1 verify.sh ... openapi`: RESULT: ALL PASS.
4. Tests. No it/test/expect removed or loosened. Each changed spec only adds the fields to fixtures or adds assertions. New: graduation.spec asserts kind/subjectId for every kind and that the emitted kinds equal GRADUATION_CONDITION_KINDS. present.spec (new) uses an opaque id, so a regression to id parsing fails. api.spec adds contractEnum for kind, plus contractNullable for GraduationConditionDto. EXPECTED_NOT_CHECKED_CONDITIONS carries the fields, so audit.e2e checks them through the API.
5. verify.sh typecheck lint unit-be unit-fe build e2e contract browser: ALL PASS (unit-be 1235, unit-fe 1413, e2e 372, browser 68).
6. Coverage. The backend test script already runs with --coverage: src/rules is at 98.69 % statements, and the threshold passed.
7. Frontend: `git grep` for group:/combined:/startsWith/split(':') in src/frontend/src/audit finds only fixtures that build ids. Nothing under dashboard/ changed.
8. Repo rules. All 3 commits are signed (G) with Conventional subjects. Exactly one new changeset (backend minor, frontend patch; config.json makes the two packages a fixed group, so both get the minor bump). No comments, no dependency, .js suffixes kept. No off-limits file touched. The import graph is unchanged, as no new cross-folder import was added.
9. Docs. The ADR 0013 amendment (29 Nov, #266) and the class-model.md value set and diagram describe the two fields.

## Dashboard lines that still parse the id (for the frontend owner)
- src/frontend/src/dashboard/DashboardView.vue:43 `const LANGUAGE_CONDITION = 'foreign_language_standard';` (compared to c.id)
- src/frontend/src/dashboard/DashboardView.vue:44 `const CHECKED_ELSEWHERE = /^(group|combined):|^total_credits$/;`
- src/frontend/src/dashboard/DashboardView.vue:320 `.find((c) => c.id === LANGUAGE_CONDITION)`
- src/frontend/src/dashboard/DashboardView.vue:325 `c.id !== LANGUAGE_CONDITION && !CHECKED_ELSEWHERE.test(c.id)`

## Non-blocking
- src/frontend/src/audit/messages.ts:100 `conditions: Record<string, string>` is still keyed by string, and present.ts now indexes it by kind. `Partial<Record<GraduationConditionKind, string>>` would let the type checker catch a misspelled key.
- src/frontend/src/audit/AuditView.spec.ts:184 casts 'zz_new_condition' to GraduationConditionKind to test the fallback for an unknown kind. The cast is the honest way to simulate a newer server, but a short name such as UNKNOWN_KIND would make the intent clearer.
- src/backend/src/rules/audit.spec.ts:73, 89, 271 assert the condition ids but not kind/subjectId. graduation.spec covers every kind, so this is optional.
- The implementer's report.md did not exist when this review was written, so I could not check its stated omissions.
