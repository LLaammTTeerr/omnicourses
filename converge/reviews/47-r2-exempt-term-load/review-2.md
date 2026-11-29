# Review round 2: 47-r2-exempt-term-load (cvb/47-r2-exempt-term-load, 47a3cba0..38399f83)

Verdict: changes requested (1 blocking finding: the report with the open points still does not exist). The code is right.

## Round-1 fixes, one by one
1. Planner dedupe (plan-issues.ts:117-121): FIXED. `exemptSittings` now groups the transcript by course and term and keeps a sitting only when every row in it is exempt. `deduplicateTermRows` is no longer exported from audit.ts (that line is back to the base) and plan-issues.ts no longer imports it. The test "counts it when the term holds another row of it beside the exempt one, in either order" checks graded+exempt, in_progress+exempt and pass+exempt, both orders, as counted (12). Base-against-HEAD run: p03 (graded+exempt), p04 (in_progress+exempt), p15/p16 (pass+exempt, both orders), p17 (exempt then graded), p18 (fail+exempt) are all identical to the base.
2. Plan load descriptions: FIXED. plan-issues.dto.ts:80 and sharing.dto.ts:95 now add "except a course the transcript records as exempt in that term (Điều 7.1.b; decision R2)"; openapi.json lines 9083 and 10052 regenerated (verify openapi step passes with CV_OPENAPI_CHANGE=1).
3. report.md: NOT FIXED. /tmp/claude-1000/-home-lamter-omnicourses/ee2891ec-152a-4592-ad64-6ac8f4460668/scratchpad/batches/47-r2-exempt-term-load/report.md still does not exist (checked after writing the findings above). Whether the content went into the implementer's structured result cannot be checked from here. 22 of the 47 batch folders hold a report.md, so implementers can write there.

## 1. Behaviour, base against HEAD (new run)
Re-extracted HEAD (git archive 38399f83) to /tmp/claude-1000/-home-lamter-omnicourses/ee2891ec-152a-4592-ad64-6ac8f4460668/scratchpad/batches/47-r2-exempt-term-load/cmp/head2 and reran the round-1 harness (zz-compare.spec.ts, ZZ codes only) at the base and HEAD, with 8 new plan cases (p15-p22). Outputs: cmp/base2.json, cmp/head2.json.
Audit (18 cases): unchanged from round 1. Every term field except loadCredits (new) and capViolations is identical to the base in every case; credits is byte for byte the base value; loadCredits equals credits in every term with no exempt attempt. Differences: a01 above_maximum 24/22 gone; a02 33 -> 25; a03 new below_minimum 4/10; a04 8 -> 0; a06 (in_progress+exempt, dedupe keeps exempt) new below_minimum 8/10; a08 (exempt then pass) new below_minimum 8/10; a10 đại trà summer above_maximum 14/12 gone; a15 8 -> 4; a17 new below_minimum 4/10. All covered by answer 2 and the spec's "filter after deduplication ... by the row the dedupe keeps".
Planner (22 cases): every non-load issue (compared as a multiset, since an added load issue shifts positions) and the projected coverage are identical to the base in every case. Load changes only where every transcript row of the placed course in the placement term is exempt: p01, p07 (above_maximum 24/22 gone), p08 (summer 14/12 gone), p09, p10 (first term only), p13 (caps_not_checked 8 -> 4), p14 (catalog-only course), p19 (two exempt rows), p21 (exempt in the placement term plus a graded row in an earlier term: the placement term holds only the exempt row), p22 (with a slot), p05 (unknown credits: load_not_checked -> load_below_minimum 8/10, credits_not_recorded still reported). As at the base: other term (p02, p12, p20 same year other number), any mixed rows in the placement term (p03, p04, p15-p18), no exempt rows (p06, p11).

## 2/10. Contract
openapi.json: TermSummaryDto.loadCredits added (and in required), descriptions of TermSummaryDto.credits, PlanTermLoadDto.credits and SharedPlanTermDto.credits changed. Nothing removed. No migration or lockfile change (contract step PASS).

## 3. Tests
New commit changes only plan-issues.spec "counts it when the term keeps a graded row of it too, as the audit does" -> "counts it when the term holds another row of it beside the exempt one, in either order"; it covers 6 combinations (expect count 83 -> 84). Counts base/round1/head: plan-issues.spec it 31/35/35, expect 75/83/84; audit.spec 38/44/44, 130/144/144; credit-caps.spec 11/12/12, 27/28/28; audit.e2e 24/24/24, 78/78/78; AuditView.spec 23/24/24, 93/97/97; api.spec 3/3/3, 9/9/9. Changed assertions from round 1 unchanged (audit.e2e 2024-1 ['above_maximum 23/22'] -> [], citation check terms[0] -> terms[2]; AuditView.spec '9 TC' -> '5 TC', term-credits '9' -> '5'). Mutations run in cmp/head2 against plan-issues.spec.ts: rows.every -> rows.some fails 1 test (mixed rows); grouping the transcript by course only fails 2; looking the tile up by course only fails 2.

## 4-7. Completeness, structure, rules, scope
deduplicateTermRows is private again; nothing else retired. Full depgraph diff against the base: one new edge, rules/credit-caps.ts -> transcript/transcript-entry.ts (type only; rules already imported transcript), 772 -> 773 edges, no new cycle. No comments added, no dependency, .js suffixes. Commits: 4, all G, Conventional. One changeset (backend minor, frontend patch). No diff under dashboard/, ai/, advisor/, AdminView.vue, csv-file.ts.

## 8/9. Answers and must-stay-same
(a) a03/a04 newly below the minimum, a01/a10 no longer above the maximum. (b) credits identical. (c) dashboard no diff; AuditView Load column shows loadCredits, note only with an exempt attempt. (d) the planner rule covers exactly a placement term whose transcript rows of the course are all exempt; every other case is as at the base. Compared fields: passedCredits, attempts, average, accumulatedAverage, cumulative fields, failed/in-progress codes, caps, kind, top-level credits/gpa/groups/combinedMinimums/unmatched/graduation/warnings; plan non-load issues and coverage.

## 11. Wording and docs
VI "Không tính học phần được miễn (Điều 7.1.b)." EN "Exempt courses are not counted (Điều 7.1.b)." as the spec proposed. ADR 0013 now also says "and out of a plan term's load where every transcript row of the course in that term is exempt", which is what the code does. ADR 0012, GLOSSARY carry 29 November 2026 and #240/#309.

## 12. Coverage
src/rules statements 98.72 % (542/549).

## Verify
CV_OPENAPI_CHANGE=1 verify.sh typecheck lint unit-be unit-fe build e2e openapi contract browser: RESULT: ALL PASS; COUNTS unit-be=1326 unit-fe=1464 e2e=383 browser=76. Worktree clean afterwards.

## Findings
Blocking:
1. /tmp/claude-1000/-home-lamter-omnicourses/ee2891ec-152a-4592-ad64-6ac8f4460668/scratchpad/batches/47-r2-exempt-term-load/report.md: still missing. The open points a person must read are recorded nowhere a person will see: (i) a placement term holding an exempt row and another row of the same course counts the course, as at the base (planner), while the audit for the same transcript term follows its dedupe, so the audit and the planner can now disagree on that term (a06 vs p04: audit load 8 with below_minimum, plan load 12); (ii) the audit tie between a 'pass' row and an 'exempt' row of one course in one term, where row order decides the load and a below_minimum flag (a07 vs a08); (iii) the shared plan with transcript checks off counts a course the owner's transcript records exempt; (iv) an exempt course with unknown credits now gives load_below_minimum instead of load_not_checked. Also the changed assertions (file, test, old, new, why) and the VI/EN note marked "to be read by a person". Fix: write report.md with those sections, or the orchestrator confirms they are in the implementer's structured result.

Non-blocking:
1. sharing.dto.ts:95: with transcript checks off the shared load uses no transcript, so "except a course the transcript records as exempt" reads as if it applied to every shared plan. Optionally add "when the share shows transcript checks".
2. plan-issues.dto.ts:80, sharing.dto.ts:95: the description does not say that a term with another row of the course beside the exempt one still counts it; fine as long as open point (i) reaches a person.
