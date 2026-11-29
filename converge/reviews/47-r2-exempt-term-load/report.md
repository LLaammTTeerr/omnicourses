# 47-r2-exempt-term-load: report

Branch cvb/47-r2-exempt-term-load, base 47a3cba0, head 38399f83. Decision R2 (issue #240, answers in #309, 29 November 2026).

## Commits
- 8ecba78c feat(rules): leave exempt courses out of the term load. Adds countsInTermLoad in rules/credit-caps.ts (false only for result 'exempt'). The audit's termSummary filters the deduplicated rows with it before checkTermLoad. TermSummary keeps credits (every row) and adds loadCredits; caps and capViolations come from loadCredits, so one load serves both the maximum and the minimum (answer 2). The planner leaves out of a plan term's load a course the transcript records as exempt in that term (answer 3). DTO, openapi.json regenerated, changeset (backend minor, frontend patch), new tests.
- 88f7572f feat(audit): show the term load without exempt courses. The audit Load column shows loadCredits, with a short note on a term that has an exempt attempt. The dashboard is unchanged (answer 1).
- 33e5ba0c docs(rules): record that exempt courses are left out of the term load. ADR 0012, ADR 0013 and GLOSSARY, dated 29 November 2026, citing R2, #240 and #309.
- 38399f83 fix(rules): leave a plan course out of the load only when every row of it in that term is exempt (round-1 review). The planner no longer reuses the audit's dedupe; deduplicateTermRows is private again. A placement term holding an exempt row plus another row of the same course counts the course, as at the base. The plan load descriptions in plan-issues.dto.ts and sharing.dto.ts name the exemption; openapi.json regenerated.

## Changed assertions (they pinned the old answer)
- src/backend/test/audit.e2e-spec.ts, "summarises each term, with the APCS caps": a loadCredits column is added (2024-1: credits 23, loadCredits 19). 2024-1 violations ['above_maximum 23/22'] -> [], because the 4 exempt PH211 credits are out of the load (answer 2). The citation check moved from terms[0].capViolations[0] to terms[2].capViolations[0], because terms[0] has no violation now.
- src/frontend/src/audit/AuditView.spec.ts: '9 TC, dưới mức tối thiểu 10 TC' -> '5 TC, ...' and term-credits '9' -> '5', because the fixture now has loadCredits 5 (its 4-credit exempt row is out, answer 1).
- src/backend/src/rules/plan-issues.spec.ts: "counts it when the term keeps a graded row of it too, as the audit does" was replaced by "counts it when the term holds another row of it beside the exempt one, in either order" (round-1 review: the planner no longer follows the audit's dedupe). It now checks graded+exempt, in_progress+exempt and pass+exempt in both orders.
- src/backend/openapi.json drift test: file regenerated.

## Open points for a person (kept as at the base, or set by the spec's words; not decided by me)
1. Planner, mixed rows: a plan placement term holding an exempt row plus another row of the same course still counts the course, as at the base. The audit, by its dedupe, can leave the same course out. For in_progress+exempt rows in one term the audit shows load 8 with below_minimum 8/10, while the planner shows 12 for the same course placed in that term. Both follow their instruction, but the two screens disagree.
2. Audit tie: a 'pass' row and an 'exempt' row of one course in one term tie in deduplicateTermRows (attempts.ts severity), so row order decides the load and whether below_minimum appears (pass first: 12, no flag; exempt first: 8, flagged).
3. Shared plan: with transcript checks off, sharing.service.ts passes no transcript, so the shared load counts a course the owner's planner leaves out as exempt. (sharing.dto.ts:95 description reads as if the exemption applied to every shared plan.)
4. An exempt course with unknown credits in its exempt term now gives load_below_minimum instead of load_not_checked; credits_not_recorded is still reported.
5. An exempt row in a different term than the plan placement: the placement still counts, as at the base.

## Note wording, to be read by a person
- VI: "Không tính học phần được miễn (Điều 7.1.b)."
- EN: "Exempt courses are not counted (Điều 7.1.b)."

## Left out
Nothing of the objective. The dashboard is untouched by design (answer 1).

## Look twice
- plan-issues.ts exemptSittings (every row of the course in the term must be exempt).
- Open points 1 and 2 above: the audit and planner can disagree on a mixed term.

## Review round 2
Blocking finding (report.md missing): right; this file is the fix. No code change was needed, so no new commit. Non-blocking findings recorded as open points 1 and 3 above; the DTO wording was left as is so the code stays unchanged.

Last verify (head 38399f83, git status clean):
```
PASS lint (4s)
PASS typecheck-be (16s)
PASS typecheck-fe (22s)
PASS unit-be (32s)
PASS unit-fe (50s)
PASS build-fe (3s)
PASS build-be (6s)
PASS contract (0s)
PASS browser (12s)
PASS e2e (66s)
COUNTS unit-be=1326 unit-fe=1464 e2e=383 browser=76   (baseline 3c4da22: 1132 1246 364 68)
RESULT: ALL PASS (typecheck lint unit-be unit-fe build e2e contract browser)

PASS openapi (2s)
COUNTS unit-be=1326 unit-fe=1464 e2e=383 browser=76   (baseline 3c4da22: 1132 1246 364 68)
RESULT: ALL PASS (openapi)
```

