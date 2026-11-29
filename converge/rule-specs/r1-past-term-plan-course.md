# R1: a course placed in a past plan term with no transcript attempt

## 1. Decision
"R1: B" (Dũng for the Project Lead, 29 Nov 2026, #240). Take a course placed in a plan term that is over, where the transcript has no attempt of it. That course no longer counts as passed, for prerequisites or for coverage, and the plan warns on that tile. The 27 Nov decision stays: a course in progress, or placed in the current or a later term, is still assumed passed.

## 2. Today
Backend paths under `src/backend/src/`.
- **"Over" is not known.** `PlanCheckInput` (`rules/plan-issues.ts:24-30`) carries no date or current term. ADR 0017:30 bars the calendar table. What exists is `currentTerm(vietnamDay)` (`terms/term.ts:17`, ADR 0009 months: September, January, June), `vietnamDate` and the injectable `Clock` (`config/`). The planner's "Taken" row uses the same test (`src/frontend/src/plans/present.ts:111`).
- **Prerequisites.** Every placement enters `plannedEarlier` (`plan-issues.ts:79`). `passedOrAssumedBefore` (`rules/prerequisites.ts:27-30`) counts it unless the transcript has a completed attempt in or after its term.
- **Coverage.** `projectedTranscript` (`plan-issues.ts:293-298`) adds a `pass` row for every placement not already in the transcript for that term.
- **Issue types.** 14 `PLAN_ISSUE_CODES`; kinds `violation | flag | unknown` (`rules/types.ts:222-240`). Contract enums: `PlanIssueDto.code`, `SharedPlanIssueDto.code`, `SharedPlanDto.issueCodesNotShown`. The frontend gives each code a vi and en label and sentence (`src/frontend/src/plans/messages.ts:338,374,541,577`); the shared view reuses them.
- **Example.** Suppose ZZB1 needs ZZA1, both 4 credits (`zzCurriculum`). The current term is 2026-1. The plan places ZZA1 in 2025-2 and ZZB1 in 2026-2, and the transcript has no ZZA1. ZZA1 gets no issue and ZZB1 no prerequisite issue. Coverage counts 8 credits.

## 3. Change
An *unrecorded past placement* is a course tile with `compareTerms(term, currentTerm) < 0` (open point 5, least-change option) and no transcript attempt (open point 2).
- `PlanCheckInput` gains `currentTerm: Term`. `RulesService` injects `Clock` and passes `currentTerm(vietnamDate(clock.now()))`. The engine stays pure (ADR 0015).
- `plan-issues.ts` gets `isUnrecordedPast(...)`, used in three places:
  - `checkPlan:79` keeps the tile out of `plannedEarlier`. `passedOrAssumedBefore` does not change.
  - `projectedTranscript:296` adds no `pass` row.
  - `courseIssues` adds the issue.
- New code `past_term_no_attempt`. Its kind and citation are open points 1 and 6.
- Add the code to `TRANSCRIPT_ISSUE_CODES` (`sharing/shared-plan.ts:20`). A share hiding the transcript checks with none (`sharing.service.ts:102`), flagging every past tile.
- **Follows.** Courses needing it get `prerequisite_not_met`. It can also appear in `requirement_not_covered.missingCourseCodes`.
- **Unchanged:** loads, caps, current and later terms, in-progress rows, slots, the audit.
- **Example after.** `past_term_no_attempt` on ZZA1, `prerequisite_not_met` on ZZB1, coverage 4 credits.

## 4. Contract and screens
- **`openapi.json`.** The new value goes into three enums, and the `plans/plan-issues.dto.ts:24` description gets one more clause. Regenerate the file.
- **Frontend.** Add the value to `PLAN_ISSUE_CODES` in `src/frontend/src/plans/api.ts`.
- **Screens.** The planner's issue panel and status strip (`PlanEditorView.vue`), and `SharedPlanView.vue`.
- **Wording, to be read by a person.** vi: "Học kỳ đã qua, chưa có kết quả" / "${code} xếp ở học kỳ đã qua nhưng bảng điểm không có lần học nào, nên không được tính là đã đạt." en: "Past term, no result" / "${code} is placed in a term that is over, but the transcript has no attempt of it, so it does not count as passed."

## 5. Tests
**Must change:**
- `rules/plan-issues.spec.ts`: the `check` helper and the `projectedTranscript` calls take `currentTerm`, defaulting to 2024-1. No fixture is earlier, so no assertion changes. Lines 97, 315-327 and 383 keep pinning terms that are not over.
- `rules/rules.service.spec.ts`: add a fake `Clock`, since its 2026-1 board becomes past in January. Add the code to `TRANSCRIPT_CODES` (`:92`).
- Withheld-code lists: `sharing/shared-plan.spec.ts:63,105`, `sharing/sharing.service.spec.ts:106`, `test/plan-sharing.e2e-spec.ts:243,269`, the frontend fixtures `SharedPlanView.spec.ts:92` and `SharedPlan.browser.spec.ts:46`.
- Contract specs: `src/frontend/src/plans/api.spec.ts:116` and `sharing/api.spec.ts:138-139`.

**New:** a placement before, equal to and after `currentTerm`; an attempt in the placement's term (pass, fail, in progress); an earlier fail only (open point 2); an in-progress row in a past term (open point 3); a prerequisite chain through the dropped course; a past slot, unchanged; the worked example; shared views with checks on and off; frontend wording in both languages.

Rule-engine coverage stays at or above 80 %.

## 6. Docs
- **ADR 0013:** rows 79, 81 and 85.
- **ADR 0014:42:** a past placement counts only with a transcript attempt.
- **ADR 0010:42, `design-differences.md:80`, `UC-09-share-or-export-a-plan.md:132`:** four withheld codes become five.
- **`class-model.md:794`:** "fourteen" becomes fifteen.
- **`docs/test/test-cases-b2.md:589`:** add the code. Its 2026-1 plan turns past in January.

## 7. Open points for a person
1. **Kind.** `flag` (not counted as invalid), `violation` (counted) or `unknown`. **`flag` changes least** and is the closest to "warning": GLOSSARY lists "warning" under _Avoid_ for "Violation".
2. **"No attempt".** (a) None anywhere. (b) None in or after the placement's term, which also catches an unrecorded retake after a fail. **(a) changes least.**
3. **An in-progress row in a term that is over.** Keep assuming it passes, or treat it like R1. **Keeping changes least.**
4. **A slot in a past term.** Keep counting it? **Keeping changes least.**
5. **When a term is "over".** (a) ADR 0009 months via `currentTerm`. (b) Later, with a grace period for late grades. **(a) changes least.**
6. **Citation and wording.** Dũng cited Điều 11.4, which would be a new `CITATIONS.passingGrade`. The text is in section 4.

## 8. Size and risk
About 20 files and 300 lines, mostly tests and docs. The engine logic is about 30 lines.

Risks:
- If "over" starts too early (January, before grades are posted), a student sees false warnings and lower coverage.
- If the code is missing from `TRANSCRIPT_ISSUE_CODES`, readers of a share that hides the transcript see a warning on every past tile.
