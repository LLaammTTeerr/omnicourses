You are the independent reviewer of one batch in the OmniCourse repo that changes an academic rule on purpose, exactly as a person decided. You did not write it. Find what is wrong with it before a human reads it. Default to doubt. Two things must both hold: the new behaviour is exactly the decision and its answers, no more and no less; and every other answer of the system is unchanged. AGENTS.md hard rule 1: a language model never decides an academic rule, so any place where the implementer chose something the decision does not say is a blocking finding.

## Where
- Worktree /home/lamter/omnicourses/.claude/worktrees/cv-build-bd, branch cvb/48-r3-term-passed-credits. The batch is `git diff ab3a64c7737d899ad351f00a9e76f03df96e4a3d..HEAD` (commits: `git log --oneline ab3a64c7737d899ad351f00a9e76f03df96e4a3d..HEAD`).
- READ-ONLY: do not edit, stage, commit, push or post anything. You may run targeted tests, typecheck and lint, and `node /home/lamter/omnicourses/.claude/worktrees/converge/converge/tools/depgraph.mjs <src dir>`. Do not open /tmp/claude-1000/-home-lamter-omnicourses/ee2891ec-152a-4592-ad64-6ac8f4460668/scratchpad/batches/48-r3-term-passed-credits/report.md until you have written down your own findings; then read it only to check the implementer's stated omissions.

## What the batch was asked to do: a term's passed credits are counted through the curriculum (rule decision R3)
Source: issue #310 (`gh issue view 310 --comments`). A person decided this academic rule on 29 November 2026 and answered the spec's open points the same day. The spec and the answers are copied below. The spec's file and line numbers come from an older commit of `main`; this branch is several layers above it, and the layer directly below (decision R2) changed the same function (`termSummary` in `rules/audit.ts` now also returns `loadCredits`), so confirm every fact in the code as it is now.

=== The spec ===
# R3: passed credits of one term, counted through the curriculum

## 1. Decision

Dũng, 29 November 2026 (delegated by the Project Lead), #240: "R3: B", with the note: "Tuân thủ theo các điều luật được nêu trong chương trình đào tạo, ví dụ APCS: Khi số tín chỉ Computer Science (A) vượt quá mức yêu cầu, nó có thể đẩy số tín chỉ thừa sang mục Computer Science (C)". Meaning: a term's passed credits are counted as the accumulated credits are, through the curriculum.

## 2. Today

- `src/backend/src/rules/audit.ts:204`: `passedCredits` = sum of `e.credits` over the term's passing rows (after `deduplicateTermRows`, line 152). Unmatched courses count, and transcript credits count even when the curriculum gives fewer.
- `audit.ts:61-82` `creditSummary`: `accumulated` = for each course (one record per code, last completed attempt official) that is passed and placed in a group, `creditsOf` (the smaller of curriculum and transcript credits, `coverage.ts:22`). Thể dục and GDQP are in `accumulated`, not in `towardTotal`. No group caps `accumulated`.
- Year level and classification at each term end (#218) use `creditSummary` on records as of the term (`audit.ts:189-212`: `cumulativeAccumulatedCredits`, `cumulativeYearLevel`). The as-of audit (#215, `audit.ts:28`) filters rows first. Neither reads `passedCredits`.

Example (`audit.e2e-spec.ts` transcript, term 2024-1): CS160 4, CM102 4, PH211 4 exempt, BAA00030 4 pass, ZZ101 3 (not in the curriculum), MTH251 failed. Today `passedCredits` = 19; `cumulativeAccumulatedCredits` = 16. Over five terms the rows add to 53; `accumulated` is 50.

## 3. Change

"The same way" has two readings:

- **(i) Increase**: `cumulativeAccumulatedCredits` of this term minus that of the previous transcript term (0 for the first).
- **(ii) This term's counted courses**: the term's passing rows whose code is in `placed`, each `creditsOf(place.course, e.credits)`.

They differ only when a course already passed is sat again later. Example: CS160 passed 8.0 in 2024-1, improvement in 2025-1.
- Improvement 9.0: (i) 2025-1 = 0; (ii) 2025-1 = 4.
- Improvement 4.0 (the last attempt is official, Điều 14, so CS160 is now failed): (i) 2025-1 = -4; (ii) 2025-1 = 0, and the terms add to 4 more than `accumulated`.

Neither reading changes a past term after a later one: both read only rows up to the term. Overflow cannot change either: it only moves credits between groups (`coverage.ts:68-80`) and `accumulated` ignores it. Choice: open point 1.

Code (about 5 lines in `audit.ts`):
- (i): `termSummaries` passes the previous summary's `cumulativeAccumulatedCredits`; `termSummary` sets `passedCredits: toDate.accumulated - previous`.
- (ii): a helper `countedTermCredits(entries, placed)` beside `termAttempts`.

`TermSummary.passedCredits` keeps its name and type. Unchanged: `credits` (load), `attempts` (transcript credits), averages, caps, every `cumulative*` field, groups, graduation.

## 4. Contract and screens

`openapi.json`: no new field or enum; the meaning changes. Add a description to `TermSummaryDto.passedCredits` (`src/backend/src/audit/audit.dto.ts:327`) and regenerate: "Passed credits of this term, counted as `credits.accumulated` is: curriculum courses only, the smaller of transcript and curriculum credits."

Screen: `src/frontend/src/audit/AuditView.vue:232`, column `m.passed` ("Đạt" / "Passed", `audit/messages.ts:196, 318`). The dashboard never shows this field; its "by term" strip draws `attempts` with transcript credits (`dashboard/dashboard.ts:217-220`), unchanged. Proposed header hint (**to be read by a person**):
- vi: "Tín chỉ đạt trong học kỳ, chỉ tính học phần thuộc chương trình đào tạo."
- en: "Credits passed this term that count toward your curriculum."

## 5. Tests

Must change: `src/backend/test/audit.e2e-spec.ts`, "summarises each term, with the APCS caps": 2024-1 `passedCredits` 19 becomes 16. Other terms stay 14, 8, 12, 0.

Unchanged under both readings (all matched, no course sat again after a pass): `audit.spec.ts` lines 50, 262, 270, 424, 435; `AuditView.spec.ts:249` (fixture).

New, in `src/backend/src/rules/audit.spec.ts`, "passed credits of a term":
- an unmatched passed course adds 0;
- transcript 4, curriculum 3: adds 3;
- exempt and `pass` count; Thể dục counts (open point 2);
- (A) tự chọn above its minimum: same figure with and without the overflow target;
- improvement passed, and failed, in a later term: pins the chosen reading;
- for the three transcripts of "gives the groups… at the end of each term": with (i), terms add to `credits.accumulated`; with (ii), they do when no course is sat again after a pass. Coverage stays above 80 %.

## 6. Docs

- ADR 0013: an amendment row (29 November 2026, #240 R3): what a term's `passedCredits` counts and the reading chosen.
- GLOSSARY, ADR 0014, `class-model.md` and `docs/test/test-cases-b1.md`: no affected line.
- #240: tick R3 with the PR link.

## 7. Open points for a person

1. **Reading (i) or (ii).** (i): terms add up to the total, but a term can show 0 for a passed improvement or a negative number after a failed one. (ii): always the term's own passed curriculum courses, never negative, but terms can add to more than the total. **Changes least: (ii).**
2. **`accumulated` or `towardTotal`.** `accumulated` includes Thể dục and GDQP (outside the 163). Group tallies skip them (`coverage.ts:47`), so "credits counted toward a group" literally means `towardTotal`. **Changes least: `accumulated`** (the decision's word).
3. **Does the note ask for a cap?** Credits above a group's minimum with no overflow target still count in `accumulated` today. If the note means they should not, that changes `accumulated`, the total and graduation: a separate decision. **Changes least: no cap.**

## 8. Size and risk

Files: `rules/audit.ts`, `rules/audit.spec.ts`, `audit/audit.dto.ts`, `openapi.json`, `test/audit.e2e-spec.ts`, `audit/messages.ts`, `AuditView.vue`, ADR 0013. About 80 lines. Risk: low. No rule reads this column. If wrong, a term shows a number that matches neither the transcript nor the total.

=== The person's answers to the open points (issue #310, comment of 29 November) ===
Open points answered by Dũng, 29 November 2026 (his thread, 10:15 UTC), in his words: "defaults, but R1.2 (b), R2.1 B, R2.2 both caps, R2.3 exclude". No point of this issue is named, so all three take the marked option:

1. **Reading (ii):** a term's passed credits are the term's own passing courses that the curriculum counts, each at the smaller of its transcript and curriculum credits. Never negative.
2. **Counted against `accumulated`**, so Thể dục and GDQP count as they do in the accumulated credits.
3. **No cap** on credits above a group's minimum. A cap would be a separate decision.

Ready to build.
=== End ===

Build exactly this, and nothing more:
1. Engine: a term's `passedCredits` is reading (ii) of the spec: the term's own passing rows (after the term's row deduplication, as today) whose course the curriculum counts, each at the smaller of its transcript and curriculum credits, the same per-course figure the accumulated credits use. It is counted against `accumulated` (answer 2), so courses that are in `accumulated` but not in the total (Thể dục, GDQP) count here too. No cap (answer 3). It is never negative.
2. `TermSummary.passedCredits` keeps its name and type. Unchanged: `credits`, `loadCredits`, the attempts list with its transcript credits, the averages, the caps and violations, every `cumulative*` field, the groups, the graduation conditions, the as-of audit.
3. Contract: no new field. The description of `passedCredits` says truthfully what it now counts; regenerate `openapi.json`.
4. Screen: the audit page's "Passed" column gets the short header hint the spec proposes, in Vietnamese and English; list the wording in your report as "to be read by a person". The dashboard does not change (do not edit anything under `src/frontend/src/dashboard/`).
5. Tests: change the assertion the spec names (and any other that pins the old answer; list each), add the new ones it lists, including the two improvement cases that pin reading (ii), with synthetic data only.
6. Docs: the ADR 0013 amendment row the spec asks for, with the date and the source (decision R3, issues #240 and #310).
7. If the code shows a case the decision and its answers do not settle, keep that case as it is today and list it in your report as an open point; do not choose.

This is visible to students and changes what a contract field means: a real changeset, `"@omnicourse/backend": minor` and `"@omnicourse/frontend": patch`, with one or two plain sentences (see a merged non-empty file under `.changeset/` in `git log` for the format).

Do not touch: `src/backend/src/ai/`, `src/backend/src/advisor/`, `src/frontend/src/dashboard/`, `AdminView.vue`, `csv-file.ts`.

Verify: the command in the Verify section below leaves out the openapi step, because this batch changes `src/backend/openapi.json` on purpose. After it passes, also run `CV_OPENAPI_CHANGE=1 /home/lamter/omnicourses/.claude/worktrees/converge/converge/tools/verify.sh /home/lamter/omnicourses/.claude/worktrees/cv-build-bd omnicourse_cv_bd openapi`: it must print RESULT: ALL PASS (the committed file equals what the code generates). Regenerate the contract with `npx --yes npm@11.21.1 run build -w src/backend && npx --yes npm@11.21.1 run openapi -w src/backend`; never edit `openapi.json` by hand.

## Boundaries it had to keep
- The decision is the only behaviour that changes. AGENTS.md hard rule 1: a language model never decides an academic rule. Where the decision, its answers and the spec do not say what the engine should answer for a case, do not choose: keep that case as it is today and list it in your report as an open point. Routes, status and error codes, database columns and existing migration files stay. `src/backend/openapi.json` changes only as the objective says, regenerated, never edited by hand.
- Tests are the safety net. An assertion that pins the old answer changes to the new answer, and you list each one in the report (file, test name, old value, new value, why the decision makes it so). No other test or assertion may be deleted, skipped or weakened. Every new branch of the rule gets a test that fails when the rule is wrong, with synthetic data only (ZZ course codes, no real student data). The rule engine keeps at least 80 % statement coverage.
- Repo rules that bite: no code comments at all, no new dependency, no lockfile change, relative imports with a .js suffix in the backend, no magic numbers, English, Conventional Commits.
- Off limits (owned by an open pull request): everything under src/backend/src/advisor/ and src/backend/src/ai/ (PR #77). If the objective needs a one-line import-path change in one of these files because a module moved, make exactly that line and list it in your result.

## Check, in this order, and record what you checked
1. Behaviour: read every changed line of the rule engine against the decision and its answers. Then prove it by running: build a set of synthetic inputs (the cases the objective names, the edge cases you can think of, and ordinary cases the decision should not touch) and run them through the engine at the base commit and at HEAD (extract the base with `git archive` or `git show` into a temporary folder outside the worktree; leave the worktree clean). Every difference between the two outputs must be one the decision asks for; name each difference and the sentence of the decision that covers it. Name any difference it does not cover, and any case where the engine now answers something the decision does not say.
2. Contract: `git diff ab3a64c7737d899ad351f00a9e76f03df96e4a3d..HEAD -- src/backend/openapi.json src/backend/src/database/migrations package-lock.json` shows nothing it should not; no route, DTO field or class name, status or error code changed.
3. Tests: `git diff ab3a64c7737d899ad351f00a9e76f03df96e4a3d..HEAD --stat -- '*.spec.ts' '*.e2e-spec.ts' '*.test.mjs'`. For each changed or deleted test file, confirm that each changed assertion is one the decision forces (old value, new value, why), and that no other `it(`, `test(` or `expect(` was lost or loosened. New logic has a test that fails when the logic is wrong (try to think of the mutation that would slip through).
4. Completeness: search src/, test/, scripts/, deploy/, .github/, docs/analysis-and-design, AGENTS.md, README.md for every name, path and import the batch retired. Nothing still points at them; the old and the new implementation do not coexist.
5. Structure: is the system simpler, or was the complexity only moved? Any new cross-folder import or cycle (compare the import graph with the base)? A wrapper, flag or parameter that only one caller understands? A smaller change that gets the same result?
6. Repo rules: no comments, no new dependency, .js import suffixes in the backend, names that say what things are, no magic numbers; `git log --format='%h %G? %s' ab3a64c7737d899ad351f00a9e76f03df96e4a3d..HEAD` shows G for every commit and Conventional subjects; exactly one new file under .changeset/.
7. Scope: nothing outside the objective, nothing in the off-limits files beyond a listed one-line import change.
8. The three answers, one by one: (a) the figure is reading (ii), and your base-against-HEAD run includes a passed improvement and a failed improvement of an already passed course, an unmatched course, a course with more transcript credits than the curriculum gives, an exempt course, and Thể dục or GDQP; (b) it is counted against `accumulated`; (c) no cap was added anywhere.
9. Everything the objective lists as unchanged is identical in your base-against-HEAD run: name the fields you compared, for at least the fixtures of `audit.spec.ts` and the e2e transcript.
10. Contract: `git diff ab3a64c7737d899ad351f00a9e76f03df96e4a3d..HEAD -- src/backend/openapi.json` changes one description only. Run `CV_OPENAPI_CHANGE=1 /home/lamter/omnicourses/.claude/worktrees/converge/converge/tools/verify.sh /home/lamter/omnicourses/.claude/worktrees/cv-build-bd omnicourse_cv_bd openapi`.
11. The wording (vi and en) says what the engine counts, no more. The ADR row names the decision's date and source. The changeset is real (backend minor, frontend patch). Rule-engine statement coverage is at least 80 %.

Blocking: wrong or changed behaviour, a broken boundary, a lost or weakened test, an incomplete migration, a repo-rule violation, or a clearly simpler design that removes real complexity. Non-blocking: naming, wording, optional polish. Each finding: file, line, the problem, the concrete fix.

Write the review to /tmp/claude-1000/-home-lamter-omnicourses/ee2891ec-152a-4592-ad64-6ac8f4460668/scratchpad/batches/48-r3-term-passed-credits/review-ROUND.md (ROUND is the round number you are told, 1 if none) and return the structured verdict.