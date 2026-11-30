# Review round 1: batch 51-r24-audit-every-row-exempt

Branch cvb/51-r24-audit-every-row-exempt, base 03da1c56..HEAD 0b3b3fe7 (3 commits). Worktree clean before and after the review.

## Verdict: approve. No blocking finding.

## 0. Source of the decision
`gh issue view 309 --json comments --jq '.comments[-1].body'`: "Answered by Dũng, 30 November 2026 ... 'R2.4 A / R1.7 A'. R2.4 A: a course is left out of a term's load only when every row of it in that term is exempt. This is the rule the planner already uses, so the audit and the planner always agree and the order of the rows stops mattering." Matches the brief's quote; no added condition.

## 1. Behaviour (base against HEAD)
Changed engine lines: audit.ts termSummary now builds `exemptCodes` from all of the term's rows grouped by course code, keeps a course out of the load only when `everyRowExempt(courseRows)`, and otherwise counts the row the deduplication keeps, at that row's credits. credit-caps.ts gains `everyRowExempt` (defined through `countsInTermLoad`); plan-issues.ts `exemptSittings` now calls it instead of its inline copy.

(First run used a wrong training-type literal for the đại trà cases; rerun with 'standard', the real value, at base and HEAD.)

Probe: a vitest probe in copies of src/backend at the base and at HEAD (scratchpad r51probe/, not in the worktree), 26 synthetic transcripts (ZZ codes), full `degreeAudit` output plus `checkPlan` for every transcript term with its courses placed. Diffs found:

| case | base load | HEAD load | planner HEAD | covered by |
|---|---|---|---|---|
| graded + exempt, both orders | 12 | 12 | 12 | item 1, unchanged |
| failing graded + exempt | 12 | 12 | 12 | unchanged |
| in_progress + exempt, both orders | 8 (below_minimum) | 12 (no violation) | 12 | item 1, "only when every row is exempt" |
| pass + exempt | 12 | 12 | 12 | item 1 |
| exempt + pass | 8 (below_minimum) | 12 | 12 | item 1, "row order stops mattering" |
| fail + exempt, both orders | 12 | 12 | 12 | unchanged |
| exempt + exempt / exempt only | 8 | 8 | 8 | item 1, left out at both |
| exempt + exempt + pass | 8 | 12 | 12 | item 1 |
| graded + graded (same term) | 12 | 12 | 12 | unchanged |
| exempt T1, graded T2 / graded T1, exempt T2 | unchanged per term | | agrees | per-term rule |
| unmatched course in_progress + exempt | 8 | 12 | 8 | item 1 (planner differs: see open point B) |
| đại trà (standard) main term, GDTC course (countsTowardTotal false) in_progress + exempt | 12, below_minimum 12/14 | 14, below_minimum 12/14 (GDTC still out of the minimum) | 14, load_below_minimum | item 1 |
| đại trà summer term, in_progress + exempt | 8 | 12 | 12 | item 1 |
| đại trà summer term, mixed course pushes load over 12 | 12, no violation | 16, above_maximum 16/12 | 16, load_above_maximum | item 1 ("the caps check for the minimum and the maximum") |
| đại trà main term, exempt + in_progress plus a GDTC pass | 10, below_minimum 8/14 | 14, below_minimum 12/14 | 14, load_below_minimum | item 1 |
| graduating transcript | identical | | | item 3 |
| graduating + mixed term | 14 | 18 | 18 | item 1 |
| empty transcript | identical | | | |

Every difference is in `loadCredits` and `capViolations` of a term holding a course with an exempt row and a non-exempt row, and every one is the change item 1 asks for. `credits`, `attempts`, `passedCredits`, averages, cumulative figures, groups, graduation, and the whole planner report are byte-identical in every case. Terms with no mixed course are identical in every field.

## 2. Contract
openapi.json: one description string (loadCredits) changed; no route, field, class, status or error code. No migration, lockfile, .changeset, frontend, ai/ or advisor/ change. `CV_OPENAPI_CHANGE=1 verify.sh ... openapi` printed `RESULT: ALL PASS (openapi)`.

## 3. Tests
One existing assertion changes, forced by the decision: src/backend/src/rules/audit.spec.ts, test "counts a course with a graded and an exempt row in one term once, by the row the term keeps" (renamed "counts a course with a graded or an in-progress row beside an exempt row in one term once (answer R2.4)"): `exemptKept` (in_progress + exempt) `loadCredits` 12 -> 16. The graded-kept half is kept as it was. No it/expect lost or loosened. New tests: pass + exempt in both orders; exempt-only; `everyRowExempt` for every result beside exempt (credit-caps.spec.ts); audit-equals-planner for the five cases (plan-issues.spec.ts). Mutations checked by reasoning: grouping `entries` instead of `rows` (the base behaviour) fails the in-progress and exempt+pass tests; `some` instead of `every` fails credit-caps.spec and audit.spec; never excluding fails the exempt-only tests. src/rules: 10 files, 159 tests pass; statement coverage 98.74 % (threshold 80 %). Typecheck and lint pass.

## 4. Completeness
The planner's inline `rows.every((e) => !countsInTermLoad(e))` is gone; audit.ts no longer imports `countsInTermLoad`. ADR 0012, ADR 0013 and GLOSSARY carry answer R2.4 with date and issues; no other doc line describes the exempt load.

Grep of src/backend/src and src/frontend/src for countsInTermLoad, everyRowExempt, === 'exempt', !== 'exempt': countsInTermLoad is now used only by everyRowExempt (and its spec); everyRowExempt is called by audit.ts and plan-issues.ts only. No other term-load computation exists.

## 5. Structure
No new cross-folder import or cycle (depgraph identical apart from audit.ts loc +3). plan-issues.spec.ts newly imports `./audit.js` (same folder; plan-issues.ts already imports it).

## 6. Repo rules
No comments, no dependency, .js suffixes, Conventional subjects, all 3 commits signed (G), Co-Authored-By trailer present.

## 7. Scope
Nothing outside the objective.

## 8-9. Answer case by case, one definition
As in the table: graded + exempt counted at both; in-progress + exempt left out at base, counted at HEAD; pass + exempt order-dependent at base, counted at HEAD in both orders; only exempt left out at both. Planner load equals audit load at HEAD for each (with equal row and curriculum credits). Audit and planner both call `everyRowExempt`; no second copy.

## 10-11
Unchanged fields identical (see 1). No new changeset; the existing sentence ("a plan term leaves out a course the transcript records as exempt in that term") is still true, if loose.

## Non-blocking
1. src/backend/src/rules/audit.ts:186 groups the term's rows by course a second time (deduplicateTermRows already groups them). Optional: compute the exempt flag inside one grouping. Not worth a push to an approved PR.
2. Commit 83d93739 body and ADR 0012 say the screens "agree" and "row order no longer matters"; this holds only when a course's rows in a term carry equal credits (open point A) and the course has curriculum credits equal to its row credits (open point B).

3. Frontend note, src/frontend/src/audit/AuditView.vue:233 with present.ts:40 (`hasExemptAttempt`): the note "Exempt courses are not counted (Điều 7.1.b)." shows when the term's deduplicated attempts contain an exempt row. For in_progress + exempt the kept attempt is the exempt row (probe: attempts ZZA1:exempt), so the screen now shows a course marked Exempt, that note, and a Load that counts it. The note was consistent at the base. The brief keeps the attempts list unchanged and expects no frontend change, so the batch is within its brief; a follow-up could show the note only when `loadCredits < credits` (a presentation choice, not a rule). Flag it to the orchestrator.
4. The implementer's report.md is missing (see the end); the orchestrator must supply it.

## Open points for the person who decides (not settled by R2.4; the batch keeps them as they were)
A. A course with an exempt row and a pass row of different credits in one term: the load counts the course at the credits of the row the deduplication keeps, which depends on row order (pass 5 then exempt 3 -> load 13; exempt 3 then pass 5 -> load 11). The brief explicitly says "at the credits of the row the term keeps", and `credits` already behaves this way, so the batch is right to keep it; but "row order stops mattering" from option A is not fully true for this case.
B. The audit counts a row's transcript credits; the planner counts the curriculum credits and leaves a course not in the curriculum out of the load (with a credits-not-recorded issue). So audit and planner loads still differ for an unmatched course (probe: audit 12, planner 8) or a course whose transcript credits differ from the curriculum. Pre-existing and independent of the exempt predicate.

## Implementer's report
/tmp/.../batches/51-r24-audit-every-row-exempt/report.md does not exist (the directory is empty), so the implementer's stated omissions and its list of changed assertions could not be checked against this review. The orchestrator should obtain it.
