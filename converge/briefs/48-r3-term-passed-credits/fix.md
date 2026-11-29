You are finishing one refactor batch in the OmniCourse repo after an independent review. The batch and its rules:

You are implementing one batch of a whole-codebase architectural convergence of the OmniCourse repo. The aim of the mission: one change to a business concept lands in one place, and people and agents can work in parallel without colliding. This batch is different from the refactors before it: it changes one behaviour on purpose, exactly as a person decided, and nothing else. Every other answer of the system stays as it is.

## Where
- Worktree: /home/lamter/omnicourses/.claude/worktrees/cv-build-bd (branch cvb/48-r3-term-passed-credits is checked out; base commit ab3a64c7737d899ad351f00a9e76f03df96e4a3d). Work only there. Never touch another worktree or /home/lamter/omnicourses itself, never switch branches, never push, never open a pull request, never post to GitHub or Discord, never write a progress file. The orchestrator integrates your commits.
- npm: the machine's npm is 9 and rewrites the lockfile. Use `npx --yes npm@11.21.1 <command>` for every npm command. node_modules is installed.

## Objective: a term's passed credits are counted through the curriculum (rule decision R3)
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

## Boundaries
- The decision is the only behaviour that changes. AGENTS.md hard rule 1: a language model never decides an academic rule. Where the decision, its answers and the spec do not say what the engine should answer for a case, do not choose: keep that case as it is today and list it in your report as an open point. Routes, status and error codes, database columns and existing migration files stay. `src/backend/openapi.json` changes only as the objective says, regenerated, never edited by hand.
- Tests are the safety net. An assertion that pins the old answer changes to the new answer, and you list each one in the report (file, test name, old value, new value, why the decision makes it so). No other test or assertion may be deleted, skipped or weakened. Every new branch of the rule gets a test that fails when the rule is wrong, with synthetic data only (ZZ course codes, no real student data). The rule engine keeps at least 80 % statement coverage.
- Repo rules that bite: no code comments at all, no new dependency, no lockfile change, relative imports with a .js suffix in the backend, no magic numbers, English, Conventional Commits.
- Off limits (owned by an open pull request): everything under src/backend/src/advisor/ and src/backend/src/ai/ (PR #77). If the objective needs a one-line import-path change in one of these files because a module moved, make exactly that line and list it in your result.
- The survey findings named above are leads, not truth: confirm each claim in the code before acting on it. If a claim is wrong, or a step cannot be done without breaking a boundary, do not force it: leave that step out and say so in your result.
- Keep the diff to the objective: no drive-by renames, reformatting or unrelated cleanup.
- Docs: search docs/analysis-and-design, AGENTS.md, README.md, CONTRIBUTING.md and GLOSSARY.md for names or paths you moved or removed, and correct the lines that would now be wrong (not docs/test/**, not report/**: those are dated records).

## Verify
- The machine is shared with other jobs: run every test command at low priority and with few workers, like `cd src/backend && nice -n 10 npx vitest run --maxWorkers=4 <path>` or `cd src/frontend && nice -n 10 npx vitest run --maxWorkers=4 <path>`, never the whole suite in a loop. A test that fails with "Test timed out in 5000ms" while the machine is busy is load, not your change: run that file once more before you conclude anything.
- While working, run targeted checks as above, and `npx --yes npm@11.21.1 run typecheck -w src/backend` (or `-w src/frontend`), `npx --yes npm@11.21.1 run lint`.
- Before you finish: `/home/lamter/omnicourses/.claude/worktrees/converge/converge/tools/verify.sh /home/lamter/omnicourses/.claude/worktrees/cv-build-bd omnicourse_cv_bd typecheck lint unit-be unit-fe build e2e contract browser` must print `RESULT: ALL PASS`, and no number on its COUNTS line may be lower than the baseline it prints unless you can name the reason. It runs typecheck, lint, backend and frontend unit tests, build, e2e, the migration and lockfile diff, and the browser tests (the openapi step is run separately, see the objective) (a "-" on the COUNTS line is a suite it did not run; the orchestrator runs the rest); about 3 minutes, and it waits its turn if another run is active (allow up to 20 minutes). On failure, read the log path it prints and fix the cause; never the test.

## Commits
- Small commits, one coherent step each. Signing is configured: a plain `git commit` signs. Never pass --no-gpg-sign or change git config. If signing fails, stop and return status "blocked".
- Message: a Conventional Commit subject in English (`feat(audit): ...`), a body of one or two sentences that says why, and as the last line the Co-Authored-By trailer that your own session's attribution reminder gives for your model (if you have none: `Co-Authored-By: Claude Fable 5.2 <noreply@anthropic.com>`).
- In the last commit add `.changeset/48-r3-term-passed-credits.md`. Nothing here is visible to a user, so it is an empty changeset: the file holds exactly two lines, `---` and `---`.

## Result
- Write /tmp/claude-1000/-home-lamter-omnicourses/ee2891ec-152a-4592-ad64-6ac8f4460668/scratchpad/batches/48-r3-term-passed-credits/report.md (with a shell heredoc if the Write tool refuses a path outside the worktree; if that fails too, put the content in your result): what changed and why, commit by commit; every step of the objective you left out and why; what a reviewer should look at twice; the last lines of the verify output.
- Return the structured result: status "done" only when verify printed RESULT: ALL PASS on your final commit and `git status --short` is empty.

## Now
The batch is already implemented on this branch (see `git log --oneline ab3a64c7737d899ad351f00a9e76f03df96e4a3d..HEAD` and /tmp/claude-1000/-home-lamter-omnicourses/ee2891ec-152a-4592-ad64-6ac8f4460668/scratchpad/batches/48-r3-term-passed-credits/report.md). An independent reviewer found the problems listed below. For each blocking finding: check it against the code; if it is right, fix it in a new commit (do not amend or rebase); if it is wrong, say why in the report with evidence. Take a non-blocking finding only when it is cheap and clearly right. Then run the full verify again, append a "Review round" section to the report, and return the structured result (commits: only the new ones).

Findings:
