# Review round 1: 28-admin-fixes (cvb/28-admin-fixes, 9a65989..8120c05)

Verdict: approve. No blocking findings.

## What I checked
1. Behaviour: ImportAdmin.vue only names the picker and calls reloadProgramsOnGrantChange(picker), the same two lines CalendarAdmin.vue and CurriculumAdmin.vue use. The destructured names, the type watcher and the template are unchanged. errors.ts adds three regexes before the generic count regex; no existing case changed order or output.
2. Contract: diff touches nothing in openapi.json, migrations, package-lock.json or the backend.
3. Tests: ImportAdmin.spec.ts and errors.spec.ts only add tests. references.spec.ts removes KNOWN_UNPARSED and the "still shows %s as plain text" it.each. That test only pinned the known gap (it asserted the gap still existed), and the brief asked for it to go once the list was empty. The positive it.each now covers all builders. Nothing was weakened.
4. Completeness: no KNOWN_UNPARSED left anywhere. reloadProgramsOnGrantChange is now used by all three picker screens.
5. Structure: no new cross-folder import in production code. The spec imports auth/testing/fixtures.js (test-only).
6. Rules: no comments, no dependency or lockfile change. Both commits are G with Conventional subjects. Exactly one new changeset: "@omnicourse/frontend": patch, not empty.
7. Scope: 7 files, all under src/frontend/src/admin plus the changeset. AdminView.vue, csv-file.ts, CurriculumAdmin.vue, the backend and dashboard/ are untouched. The ImportAdmin.vue template is untouched (#270).
8. Fail-before: base ImportAdmin.vue makes the new import test fail (1 failed). Base errors.ts plus shared.ts make 9 tests fail (5 readReference cases, the wording test, and the 3 references.spec cases). All pass at HEAD.
9. Sentences: backend REFERENCES.groupOverflows(n|null) = "${n} overflow rules name it" / "overflow rules name it"; groupCombinedMinimums the same with "combined-minimum"; countingRule = "counting_rule:${code}". Callers: curriculum-admin.service.ts:118-119 (counted, n can be 1, which still gives "1 overflow rules"), 313/316 (null), 168 (counting rule). The patterns /^(?:(\d+) )?overflow rules name it$/, /^(?:(\d+) )?combined-minimum rules name it$/ and /^counting_rule:(\S+)$/ match every form, and references.spec.ts checks them against the real builders.
10. Wording: vi and en exist for all three. English plurals follow group_plans. Vietnamese "tối thiểu chung" matches audit/messages.ts. messages.spec.ts passes, and so does vue-tsc on tsconfig.app.json, node scripts/lint.mjs, and the 5 specs (143 tests).
11. Stat: as in 7.

## Non-blocking
- errors.spec.ts: the English singular forms ("1 overflow rule names", "1 combined-minimum rule names") and the Vietnamese null form are never asserted. A mutation that drops the singular branch would slip through. Fix: add say('en', '1 overflow rules name it') and say('vi', 'overflow rules name it') expectations.
- errors.ts:103-106: three copies of `count: match[1] === undefined ? null : Number(match[1])` (four with group_plans). This brushes against "no repeated logic". Fix: an optionalCount(match) helper, or a small table of {pattern, kind} for the optional-count kinds.
- shared.ts:141 vi overflow wording "quy tắc chuyển tín chỉ vượt" differs from audit/messages.ts, which says "TC dư ... từ nhóm khác" / "Chuyển từ nhóm khác". Consider "quy tắc chuyển tín chỉ dư" for consistency.
- Issue #154 (per-field validation messages in English) stays open; the batch rightly does not touch it.

## Implementer report
report.md does not exist at the brief's path, so I could not check the implementer's stated omissions (including whether it says #154 stays open).
