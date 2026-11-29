You are the independent reviewer of one batch in the OmniCourse repo that changes an academic rule on purpose, exactly as a person decided. You did not write it. Find what is wrong with it before a human reads it. Default to doubt. Two things must both hold: the new behaviour is exactly the decision and its answers, no more and no less; and every other answer of the system is unchanged. AGENTS.md hard rule 1: a language model never decides an academic rule, so any place where the implementer chose something the decision does not say is a blocking finding.

## Where
- Worktree /home/lamter/omnicourses/.claude/worktrees/cv-build-be, branch cvb/47-r2-exempt-term-load. The batch is `git diff 47a3cba0b01dd2a67bb908a3c223ca008fa77f1c..HEAD` (commits: `git log --oneline 47a3cba0b01dd2a67bb908a3c223ca008fa77f1c..HEAD`).
- READ-ONLY: do not edit, stage, commit, push or post anything. You may run targeted tests, typecheck and lint, and `node /home/lamter/omnicourses/.claude/worktrees/converge/converge/tools/depgraph.mjs <src dir>`. Do not open /tmp/claude-1000/-home-lamter-omnicourses/ee2891ec-152a-4592-ad64-6ac8f4460668/scratchpad/batches/47-r2-exempt-term-load/report.md until you have written down your own findings; then read it only to check the implementer's stated omissions.

## What the batch was asked to do: exempt courses are left out of the term load (rule decision R2)
Source: issue #309 (`gh issue view 309 --comments`). A person decided this academic rule on 29 November 2026 and answered the spec's open points the same day. The spec and the answers are copied below. The spec's file and line numbers come from an older commit of `main`; this branch is a few layers above it, so confirm every fact in the code as it is now.

=== The spec ===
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

=== The person's answers to the open points (issue #309, comment of 29 November) ===
Open points answered by Dũng, 29 November 2026 (his thread, 10:15 UTC), in his words: "defaults, but R1.2 (b), R2.1 B, R2.2 both caps, R2.3 exclude". For this issue that means:

1. **What the per-term credit figure shows: B.** `credits` stays (all rows, the dashboard unchanged). A new `loadCredits` holds the load without exempt courses, and the audit "Load" column shows it.
2. **Minimum as well as maximum: both caps.** One load, without exempt courses, serves both checks. A term with mostly exempt courses can now be flagged as below the minimum.
3. **Planner: exclude.** A course placed in a plan term where the transcript records it as exempt is left out of that plan term's load too.

Ready to build.
=== End ===

Build exactly this, and nothing more:
1. Engine, audit: an exempt row (`result: 'exempt'`) is left out of what the term-load check counts for a transcript term. One load, without exempt rows, serves both the maximum and the minimum check (answer 2).
2. Engine type, DTO and contract (answer 1): `credits` of a term summary stays exactly what it is today (every row). A new `loadCredits: number` holds the load without exempt rows; the caps and the violations are computed from it. Regenerate `openapi.json`; describe both fields truthfully there.
3. Screens (answer 1): the audit screen's "Load" column shows `loadCredits`. The dashboard keeps showing `credits` and does not change at all (do not edit anything under `src/frontend/src/dashboard/`). Add the short note the spec proposes under the audit load column, shown only when a term has exempt rows, in Vietnamese and English; list the wording in your report as "to be read by a person".
4. Planner (answer 3): a course placed in a plan term where the transcript records it as exempt in that same term is left out of that plan term's load. If the code shows a case this sentence does not settle (for example the exempt row sits in a different term than the placement), keep that case as it is today and list it in your report as an open point.
5. What must stay the same: `passedCredits`, the attempts list (exempt rows are still listed), coverage, accumulated credits, averages, year level, the handling of courses excluded from the minimum, every plan check other than the load.
6. Tests: change the assertions the spec names (and any other that pins the old answer; list each), add the new ones it lists, with synthetic data only.
7. Docs: ADR 0013, ADR 0012 and GLOSSARY as the spec says, each with the date and the source (decision R2, issues #240 and #309).

This is visible to students and changes the contract: a real changeset, `"@omnicourse/backend": minor` and `"@omnicourse/frontend": patch`, with one or two plain sentences (see a merged non-empty file under `.changeset/` in `git log` for the format).

Do not touch: `src/backend/src/ai/`, `src/backend/src/advisor/`, `src/frontend/src/dashboard/`, `AdminView.vue`, `csv-file.ts`.

Verify: the command in the Verify section below leaves out the openapi step, because this batch changes `src/backend/openapi.json` on purpose. After it passes, also run `CV_OPENAPI_CHANGE=1 /home/lamter/omnicourses/.claude/worktrees/converge/converge/tools/verify.sh /home/lamter/omnicourses/.claude/worktrees/cv-build-be omnicourse_cv_be openapi`: it must print RESULT: ALL PASS (the committed file equals what the code generates). Regenerate the contract with `npx --yes npm@11.21.1 run build -w src/backend && npx --yes npm@11.21.1 run openapi -w src/backend`; never edit `openapi.json` by hand.

## Boundaries it had to keep
- The decision is the only behaviour that changes. AGENTS.md hard rule 1: a language model never decides an academic rule. Where the decision, its answers and the spec do not say what the engine should answer for a case, do not choose: keep that case as it is today and list it in your report as an open point. Routes, status and error codes, database columns and existing migration files stay. `src/backend/openapi.json` changes only as the objective says, regenerated, never edited by hand.
- Tests are the safety net. An assertion that pins the old answer changes to the new answer, and you list each one in the report (file, test name, old value, new value, why the decision makes it so). No other test or assertion may be deleted, skipped or weakened. Every new branch of the rule gets a test that fails when the rule is wrong, with synthetic data only (ZZ course codes, no real student data). The rule engine keeps at least 80 % statement coverage.
- Repo rules that bite: no code comments at all, no new dependency, no lockfile change, relative imports with a .js suffix in the backend, no magic numbers, English, Conventional Commits.
- Off limits (owned by an open pull request): everything under src/backend/src/advisor/ and src/backend/src/ai/ (PR #77). If the objective needs a one-line import-path change in one of these files because a module moved, make exactly that line and list it in your result.

## Check, in this order, and record what you checked
1. Behaviour: read every changed line of the rule engine against the decision and its answers. Then prove it by running: build a set of synthetic inputs (the cases the objective names, the edge cases you can think of, and ordinary cases the decision should not touch) and run them through the engine at the base commit and at HEAD (extract the base with `git archive` or `git show` into a temporary folder outside the worktree; leave the worktree clean). Every difference between the two outputs must be one the decision asks for; name each difference and the sentence of the decision that covers it. Name any difference it does not cover, and any case where the engine now answers something the decision does not say.
2. Contract: `git diff 47a3cba0b01dd2a67bb908a3c223ca008fa77f1c..HEAD -- src/backend/openapi.json src/backend/src/database/migrations package-lock.json` shows nothing it should not; no route, DTO field or class name, status or error code changed.
3. Tests: `git diff 47a3cba0b01dd2a67bb908a3c223ca008fa77f1c..HEAD --stat -- '*.spec.ts' '*.e2e-spec.ts' '*.test.mjs'`. For each changed or deleted test file, confirm that each changed assertion is one the decision forces (old value, new value, why), and that no other `it(`, `test(` or `expect(` was lost or loosened. New logic has a test that fails when the logic is wrong (try to think of the mutation that would slip through).
4. Completeness: search src/, test/, scripts/, deploy/, .github/, docs/analysis-and-design, AGENTS.md, README.md for every name, path and import the batch retired. Nothing still points at them; the old and the new implementation do not coexist.
5. Structure: is the system simpler, or was the complexity only moved? Any new cross-folder import or cycle (compare the import graph with the base)? A wrapper, flag or parameter that only one caller understands? A smaller change that gets the same result?
6. Repo rules: no comments, no new dependency, .js import suffixes in the backend, names that say what things are, no magic numbers; `git log --format='%h %G? %s' 47a3cba0b01dd2a67bb908a3c223ca008fa77f1c..HEAD` shows G for every commit and Conventional subjects; exactly one new file under .changeset/.
7. Scope: nothing outside the objective, nothing in the off-limits files beyond a listed one-line import change.
8. The four answers, one by one: (a) exempt rows are out of the load for both caps; show a term that is now flagged below the minimum and one that is no longer flagged above the maximum; (b) `credits` is byte for byte what it was for every term of every fixture, and `loadCredits` is new; (c) the dashboard folder has no diff and the audit column shows `loadCredits`; (d) the planner rule covers exactly "placed in a plan term where the transcript records it as exempt in that same term", and any other case behaves as at the base.
9. Everything the objective lists under "must stay the same" is the same in your base-against-HEAD run: name the fields you compared.
10. Contract: `git diff 47a3cba0b01dd2a67bb908a3c223ca008fa77f1c..HEAD -- src/backend/openapi.json` adds `loadCredits` and changes descriptions only; nothing is removed. Run `CV_OPENAPI_CHANGE=1 /home/lamter/omnicourses/.claude/worktrees/converge/converge/tools/verify.sh /home/lamter/omnicourses/.claude/worktrees/cv-build-be omnicourse_cv_be openapi`.
11. The wording (vi and en) says what the engine does, no more. The docs name the decision's date and source. The changeset is real (backend minor, frontend patch).
12. Rule-engine statement coverage is at least 80 % (`npx vitest run --coverage` in src/backend, or the repo's coverage command).

Blocking: wrong or changed behaviour, a broken boundary, a lost or weakened test, an incomplete migration, a repo-rule violation, or a clearly simpler design that removes real complexity. Non-blocking: naming, wording, optional polish. Each finding: file, line, the problem, the concrete fix.

Write the review to /tmp/claude-1000/-home-lamter-omnicourses/ee2891ec-152a-4592-ad64-6ac8f4460668/scratchpad/batches/47-r2-exempt-term-load/review-ROUND.md (ROUND is the round number you are told, 1 if none) and return the structured verdict.