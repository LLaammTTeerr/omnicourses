# Review round 1: 47-r2-exempt-term-load (cvb/47-r2-exempt-term-load, 47a3cba0..33e5ba0c)

Verdict: changes requested (3 blocking findings, below).

## 1. Behaviour, base against HEAD
Ran the same synthetic inputs (ZZ codes only, zzCurriculum fixtures) through degreeAudit and checkPlan at the base (git archive) and at HEAD, in /tmp/claude-1000/-home-lamter-omnicourses/ee2891ec-152a-4592-ad64-6ac8f4460668/scratchpad/batches/47-r2-exempt-term-load/cmp. 18 audit cases, 14 plan cases.

Audit: every field of every term other than loadCredits (new) and capViolations is identical, and every top-level field (credits, gpa, groups, combinedMinimums, unmatched, graduation, warnings) is identical. Compared: credits, passedCredits, attempts, average, accumulatedAverage, cumulative* (accumulated credits, toward total, year level, classification, remaining, groups, combined minimums), failedCourseCodes, inProgressCourseCodes, caps, kind.
Differences, each covered by the decision:
- 16 graded + 8 exempt (Tiên tiến): above_maximum 24/22 -> none; loadCredits 16 (answer 2, spec worked example).
- 20+5 graded + 8 exempt: above_maximum 33 -> 25 (load without exempt).
- 4 graded + 8 exempt: none -> below_minimum 4/10 (answer 2: both caps).
- exempt only: below_minimum 8/10 -> 0/10 (answer 2).
- in_progress + exempt of one course in one term: the dedupe keeps the exempt row, so none -> below_minimum 8/10 ("filter after deduplication ... by the row the dedupe keeps").
- đại trà summer 10 graded + 4 exempt: above_maximum 14/12 -> none.
- exempt in 2024-1, graded retake in 2024-2: 2024-1 below_minimum 8 -> 4.
- unknown training type: only loadCredits added, no violations either way.
- No-exempt transcripts (graduating fixture, empty): only loadCredits added, equal to credits.
credits is byte for byte the base value in every term of every case (answer 1).

Planner: every non-load issue and the projected coverage are identical in every case. Load differences:
- course placed in the term the transcript records it exempt in: 12 -> 8, new load_below_minimum (answer 3, answer 2).
- 6 courses, one exempt in that term: load_above_maximum 24/22 -> 20, none.
- đại trà summer: above_maximum 14/12 -> 10, none.
- course placed twice, exempt in the first term only: only the first term's load drops.
- unknown training type: caps_not_checked credits 8 -> 4.
- catalog-only course exempt in the term: 7 -> 4.
- exempt course with unknown credits: load_not_checked -> load_below_minimum 8/10 (the course is out of the load, so its unknown credits no longer leave the load open; credits_not_recorded is still reported). A consequence of "left out of that plan term's load".
Unchanged, as at the base: exempt in another term than the placement (before or after), graded + exempt rows in the placement term (the dedupe keeps the graded row), no exempt rows.

## Findings
Blocking:
1. src/backend/src/rules/plan-issues.ts:117-121 (exemptSittings): the planner rule applies the audit's dedupe ("as the audit does"), which answer 3 does not say. The spec's "by the row the dedupe keeps" is written for the audit's termSummary only. Result: graded + exempt rows of the placed course in the placement term stay counted (as at base), but in_progress + exempt rows are now excluded (base: counted), and pass + exempt depends on row order. Under a literal reading both mixed cases are excluded; under the "unsettled, keep as today" rule both are counted. HEAD matches neither; the implementer chose. Fix: leave a placed course out only when every row of that course in the placement term is exempt; any term with an exempt row plus another row of that course behaves as at base and is listed as an open point. Drop the deduplicateTermRows export/import, and change the plan-issues.spec test "counts it when the term keeps a graded row of it too" to cover graded+exempt, in_progress+exempt and pass+exempt (both orders) as counted.
2. src/backend/src/plans/plan-issues.dto.ts:80 and src/backend/src/sharing/sharing.dto.ts:95 (openapi.json:9083 and :10052): the plan term load is still described as "Courses at their catalog credits plus slots at theirs", which is now false when the transcript records a placed course exempt in that term. Fix: add "except a course the transcript records as exempt in that term (Điều 7.1.b; decision R2)" to both descriptions and regenerate openapi.json.
3. /tmp/claude-1000/-home-lamter-omnicourses/ee2891ec-152a-4592-ad64-6ac8f4460668/scratchpad/batches/47-r2-exempt-term-load/report.md does not exist. The changed assertions (file, test, old, new, why), the open points (mixed-row cases, the audit pass/exempt tie, the shared-plan point below) and the note wording "to be read by a person" are nowhere listed. Fix: write the report (or confirm it went into the implementer's result).

Non-blocking:
1. src/backend/src/rules/audit.ts:152 with rules/attempts.ts severity: a term holding a 'pass' row and an 'exempt' row of one course ties, so the input order picks the row kept. loadCredits and a below_minimum flag now depend on that order (pass first: load 12, no flag; exempt first: load 8, below_minimum 8/10). Within the spec's words for the audit; flag it for a person as an open point.
2. Shared plan with transcript checks off: sharing.service.ts:102 calls issuesFor(plan, null), so the reader's load counts a course the owner's transcript records exempt, and the owner's planner does not. Privacy-preserving and probably right, but the two loads now differ; list as an open point. plan-sharing.e2e-spec.ts:419 (off.terms equal to ownReport.terms) does not exercise an exempt row.
3. Exempt course with unknown credits in its exempt term: load_not_checked becomes load_below_minimum (credits_not_recorded still reported). Follows from "left out of that plan term's load"; mention it in the report.
4. Nit: if blocking 1 keeps any dedupe, the helper belongs in attempts.ts beside resolve, not exported from audit.ts.

## 2/10. Contract
openapi.json: adds TermSummaryDto.loadCredits (and to required), changes the credits description; nothing removed. No migration or lockfile change. verify.sh (CV_OPENAPI_CHANGE=1) openapi and contract: PASS after build.

## 3. Tests
Changed assertions: audit.e2e-spec "summarises each term, with the APCS caps": loadCredits column added; 2024-1 ['above_maximum 23/22'] -> []; citation check moved from terms[0] to terms[2] (terms[0] has no violation now). AuditView.spec: '9 TC, dưới mức tối thiểu' -> '5 TC' and term-credits '9' -> '5' (fixture now has loadCredits 5, the fixture's 4-credit exempt row out). it/expect counts only grew (audit.spec 38/130 -> 44/144, credit-caps 11/27 -> 12/28, plan-issues 31/75 -> 35/83, AuditView 23/93 -> 24/97, e2e and api.spec equal). Mutations checked: filtering before the dedupe is caught (in_progress + exempt case); ignoring the term in the planner is caught (other-term case); skipping the planner dedupe is caught (graded + exempt case); showing credits instead of loadCredits is caught.

## 4. Completeness: nothing retired; credits keeps its meaning; no stale references.
## 5. Structure: one new file edge (rules/credit-caps -> transcript/transcript-entry, type only; rules already imports transcript). Folder cycles unchanged (depgraph).
## 6. Repo rules: no comments added; no dependency; .js suffixes; commits all G, Conventional; exactly one changeset (backend minor, frontend patch).
## 7. Scope: no diff under dashboard/, ai/, advisor/, AdminView.vue, csv-file.ts, migrations, lockfile.
## 8. (a) see above; (b) credits identical; (c) dashboard no diff, AuditView Load column shows loadCredits, note only with an exempt attempt; (d) planner rule matches the same-term case, other cases unchanged.
## 11. Wording: VI "Không tính học phần được miễn (Điều 7.1.b)." EN "Exempt courses are not counted (Điều 7.1.b)." exactly the spec's proposal; says what the engine does. ADR 0012, ADR 0013, GLOSSARY carry the date (29 November 2026) and source (decision R2, #240, #309).
## 12. Coverage src/rules 98.72 % statements.
Verify: typecheck, lint, unit-be (1326), unit-fe (1464), build, openapi, contract, e2e (383): ALL PASS. Worktree left clean.

## Other checks
Browser specs: no other selector uses term-credits. Planner screen loads come from the backend report (present.ts previewedLoad, board.ts attached.loads), not a client sum. Changeset matches the format of .changeset/42-service-field-errors.md. Worktree status clean after all runs.
