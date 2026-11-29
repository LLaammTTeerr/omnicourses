# Review round 3: 47-r2-exempt-term-load (cvb/47-r2-exempt-term-load, 47a3cba0..38399f83)

Verdict: approve. No blocking finding.

## Round-2 fix
1. report.md: FIXED. /tmp/claude-1000/-home-lamter-omnicourses/ee2891ec-152a-4592-ad64-6ac8f4460668/scratchpad/batches/47-r2-exempt-term-load/report.md now exists (written 17:49, after round 2). It holds every section round 2 asked for:
   - (1) the four commits 8ecba78c, 88f7572f, 33e5ba0c, 38399f83 and what each did;
   - (2) the changed assertions: audit.e2e-spec "summarises each term, with the APCS caps" (loadCredits column, 2024-1 23/19, ['above_maximum 23/22'] -> [], citation check terms[0] -> terms[2]); AuditView.spec '9 TC' -> '5 TC' and term-credits '9' -> '5'; the plan-issues.spec test replaced by "counts it when the term holds another row of it beside the exempt one, in either order"; the openapi drift test regenerated;
   - (3) the open points for a person: (i) planner mixed rows vs the audit dedupe (audit 8 with below_minimum 8/10, planner 12), (ii) the pass/exempt tie in the audit where row order decides the load and the flag, (iii) the shared plan with transcript checks off, (iv) unknown credits now giving load_below_minimum instead of load_not_checked with credits_not_recorded still reported, plus (v) an exempt row in a different term than the placement still counts, as at the base;
   - (4) the note wording marked "to be read by a person": VI "Không tính học phần được miễn (Điều 7.1.b)." EN "Exempt courses are not counted (Điều 7.1.b).";
   - (5) the last verify lines (RESULT: ALL PASS for the main run and the openapi step).
   Each statement in it matches what rounds 1 and 2 measured (base-against-HEAD runs in cmp/).

## New commits
None. HEAD is still 38399f8375aca1b6a36f9c187037a894a76a5598, the commit reviewed in round 2; the worktree is clean. So the round-2 checks 1-12 (behaviour base against HEAD, contract, tests, completeness, structure, repo rules, scope, the four answers, must-stay-same fields, wording and docs, coverage 98.72 %) still hold unchanged.

## Verify (this round)
CV_OPENAPI_CHANGE=1 verify.sh cv-build-be omnicourse_cv_be openapi: PASS openapi, RESULT: ALL PASS (openapi). git status clean afterwards.

## Findings
Blocking: none.

Non-blocking (carried from round 2, now recorded as open points 1 and 3 in report.md):
1. sharing.dto.ts:95: with transcript checks off the shared load uses no transcript, so "except a course the transcript records as exempt" reads as if it applied to every shared plan. Optionally add "when the share shows transcript checks".
2. plan-issues.dto.ts:80, sharing.dto.ts:95: the description does not say that a term holding another row of the course beside the exempt one still counts it.
