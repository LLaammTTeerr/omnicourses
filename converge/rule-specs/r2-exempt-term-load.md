# R2: leave exempt courses out of the term load

## 1. Decision
Person's words (29 Nov 2026, issue #240): "R2: B". Exempt (miễn) courses are left out of a term's load. QĐ 1175 Điều 7.1.b counts "đăng ký mới, học lại và học cải thiện"; exempt is not in that list. So the credit-cap check of a transcript term sums only the courses the student took that term. An exempt course still passes and still counts toward accumulated credits (ADR 0013, Điều 13).

## 2. Today
- An exempt row is `result: 'exempt'` (`src/backend/src/transcript/transcript-entry.ts`, `TRANSCRIPT_RESULTS`; DB CHECK in migration `1793159431000`). No flag, no grade. The paste parser maps "M", "Miễn", "EXEMPT" to it (`src/frontend/src/transcript/paste.ts:24, 139`).
- `rules/audit.ts:175` `termSummary` dedupes the term's rows (`deduplicateTermRows`, :152), then passes **every** entry to `checkTermLoad` (:195-199). `TermSummary.credits` (:203), `caps` and `capViolations` (:218-219) come from that.
- `rules/credit-caps.ts:64` `checkTermLoad` sums every `LoadCourse` given. It knows nothing of results.
- Planner: `rules/plan-issues.ts:87` `checkTerm` builds the load from plan placements only, never from transcript rows.
- **A test does pin today's answer**, contrary to #240: `src/backend/test/audit.e2e-spec.ts` "summarises each term, with the APCS caps" expects 2024-1 at 23 credits with `above_maximum 23/22`; 4 of those 23 are the exempt PH211.

Worked example (APCS, Tiên tiến, caps 10-22): term 2024-1 holds 16 graded credits and 8 exempt. Today: load 24, flag "24 credits, above the maximum of 22". After: load 16, no flag. Reverse case: 4 graded + 8 exempt is 12 today (fine) and 4 after (below the minimum of 10).

## 3. Change
- `credit-caps.ts`: add `export const countsInTermLoad = (e: TranscriptEntry) => e.result !== 'exempt'`. `checkTermLoad` and `LoadCourse` stay as they are.
- `audit.ts` `termSummary`: pass `entries.filter(countsInTermLoad)` to `checkTermLoad`. Filter after deduplication, so a course with a graded and an exempt row in one term counts once, by the row the dedupe keeps.
- `TermSummary`: depends on open point 1 (either `credits` drops the exempt credits, or a new `loadCredits: number` is added).
- Must stay the same: `passedCredits`, `attempts` (exempt rows still listed), coverage, accumulated credits, GPA, year level, `excludedFromMinimum` handling for đại trà, the plan checker (unless open point 3 says otherwise).
- Other users of the term load: dashboard (shows `t.credits`, below), shared plan and planner (plan loads, not transcript). The advisor does not read term loads.

## 4. Contract and screens
- `openapi.json` (:10248) `TermSummaryDto.credits` description "Every course of the term, retakes included (Điều 7.1.b)" changes meaning. With open point 1 option B a new field `loadCredits` appears. No enum changes. Rebuild with `npm run openapi -w src/backend`. Also fix `TermAttemptDto.credits` "they add up to the term credits" if `credits` changes.
- Screens: `src/frontend/src/audit/AuditView.vue:231` (column "Khối lượng" / "Load"), :237 (violations); `src/frontend/src/dashboard/DashboardView.vue:578, 605, 651` (term heading, `termMeta`, `termAria`: "N tín chỉ"); `src/frontend/src/audit/api.ts` type.
- Proposed note under the audit load column when a term has exempt rows (to be read by a person): VI "Không tính học phần được miễn (Điều 7.1.b)." EN "Exempt courses are not counted (Điều 7.1.b)."

## 5. Tests
Change:
- `src/backend/test/audit.e2e-spec.ts` "summarises each term, with the APCS caps": 2024-1 violations become `[]`; `credits` 23 becomes 19 (option A) or stays 23 with `loadCredits` 19 (option B).
- `src/backend/openapi.json` drift unit test: regenerate.
New (`audit.spec.ts`, Vitest, synthetic ZZ codes):
- 16 graded + 8 exempt in a Tiên tiến term: load 16, no violation.
- 4 graded + 8 exempt: `below_minimum 4/10` (or none, per open point 2).
- A term of only exempt rows: load 0; result per open point 2.
- Same course graded and exempt in one term: counted once.
- Đại trà summer: exempt rows do not push over 12.
- Exempt row still in `attempts` and in `passedCredits`.
- `credit-caps.spec.ts`: `countsInTermLoad` is false only for `exempt` (graded, in_progress, pass, fail true).
- Frontend: `AuditView.spec.ts` / `DashboardView.spec.ts` for the figure shown, and the note if adopted.
Coverage of `src/rules` stays above 98 %.

## 6. Docs
- ADR 0013 line 69 ("The audit reports each transcript term's load the same way"): add "Exempt rows are left out of a transcript term's load (Điều 7.1.b; decision R2, #240)."- ADR 0012 Điều 7.1.b bullet: add "Exempt courses are not in the list, so they are not counted (R2)."
- GLOSSARY "Credit cap": add "The load counts new, retaken and improvement courses, not exempt ones."

## 7. Open points for a person
1. **What the per-term credit figure shows.** A: `credits` becomes the load without exempt; audit and dashboard show the lower number, which no longer equals the sum of the term's listed courses. B: keep `credits` (all rows, the dashboard unchanged), add `loadCredits` shown in the audit "Load" column. C: keep `credits`, change only the violations; the audit can show "24" beside caps 10-22 with no flag. **C changes least** on screen; B is clearest.
2. **Minimum as well as maximum.** One load serves both caps, so excluding exempt can create new `below_minimum` flags (an exempt-heavy first term). Option 1: both caps (literal reading of Điều 7.1.b). Option 2: maximum only (**changes least**: no new flags).
3. **Planner.** A course placed in a plan term where the transcript has it exempt still counts in the plan load. Leave (**changes least**) or exclude it too.

## 8. Size and risk
Files: about 12 (engine, DTO, `openapi.json`, specs, two views if B, two ADRs, GLOSSARY). About 60-120 lines without `openapi.json`. Risk if wrong: a student whose real load is over the maximum is told it is fine, or one with exempt courses gets a new below-minimum flag and thinks they need a petition. Advice only, never a block. R3 (`passedCredits`) is separate.
