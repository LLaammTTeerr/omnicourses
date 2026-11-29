## Summary

This PR changes an academic rule on purpose. It is not a refactor. A person decided it: Dũng, on 29 November 2026, at the Project Lead's delegation (issue #308 holds the spec and the answers, #240 the record).

A course placed in a plan term that is over, with no transcript attempt in that term or later, no longer counts as passed for prerequisites or coverage. The plan shows a new `past_term_no_attempt` flag on that tile.

```
src/backend/src/rules/            plan-issues.ts, types.ts, rules.service.ts: new flag, input currentTerm, service reads the clock
src/backend/src/{plans,sharing}/  DTO text; the flag joins the transcript codes a share withholds
src/backend/openapi.json          one enum value in three places
src/frontend/src/{plans,sharing}/ code list, vi and en wording
scripts/layers.mjs                allows the edge rules -> config
docs/ (ADR 0010, 0013, 0014, class model, UC-09, design differences, test cases)   record the rule
src/backend/test/ + *.spec.ts     new tests, fixed clock for three e2e specs
```

This pull request carries a rule decision, not a refactor. It sits on top of the convergence stack only so that one chain of pull requests reaches `main`. It stays a draft until the PR below it has merged. Its base is `refactor/cv-47-r3-term-passed-credits`, so the diff shows only this PR.

Task: https://discord.com/channels/1556599748763320410/1576564947989823578

Closes #308.

## Why this design (required)

- **Decision:** Dũng's answers ("R1: B", then "defaults, but R1.2 (b), ..."): the issue is a flag; "no attempt" means none in the placement's term or later; an in-progress row in a past term is still assumed passed; a past slot still counts; "over" follows the ADR 0009 months through the server clock; the citation is Điều 11.4. The engine files stay pure. `RulesService` reads the clock and passes `currentTerm`, which adds one allowed import edge (rules to config) in `scripts/layers.mjs`.
- **Alternatives considered:** Leave it (rejected: the decision says to change it). A violation instead of a flag, "no attempt anywhere", or a grace period for late grades (all answered differently by the person).
- **Evidence:** Spec in #308; `past_term_no_attempt` is kind `flag` with `CITATIONS.passingGrade` (Điều 11.4); the code joins `TRANSCRIPT_ISSUE_CODES` so a share without transcript checks does not show it on every past tile.

## Evidence it works

- **Before:** A course placed in a past term with no transcript row got no issue and counted for prerequisites and coverage.
- **After:**
  - Changed assertions: the lists of codes withheld from a share without transcript checks go from four to five, in `shared-plan.spec.ts`, `sharing.service.spec.ts` and `plan-sharing.e2e-spec.ts`. No other assertion moved.
  - New tests: `plan-issues.spec.ts` (placements before, equal to and after the current term; attempts of every result; earlier fail only; later fail and in-progress; chains; worked example), `rules.service.spec.ts` (fixed clock, Vietnam day boundary 16:59Z / 17:00Z), `shared-plan.spec.ts`, `view.spec.ts`, `PlanEditorView.spec.ts`. Commit 0bb3f486 gives three end-to-end specs a fixed clock so they cannot change with the calendar.
  - Independent reviewer, high effort, two rounds: ran the engine at the base and at HEAD with a fixed current term for each of the six answers; ran mutation checks (five caught); found in round 1 that only a later pass was tested for "an attempt in that term or later", so commit 885cdde7 added a later fail and an in-progress row; round 2 reviews the fix. Reviews: `review-1.md`, `review-2.md` in the batch folder.
  - To be read by a person: the wording. The spec proposed "the transcript has no attempt of it, so it does not count as passed"; that is untrue when the transcript has an earlier attempt, so commit cd1b2895 changed it to VI "... nhưng bảng điểm không có lần học nào từ học kỳ đó trở đi, nên lần xếp này không được tính là đã đạt." and EN "... but the transcript has no attempt of it in that term or later, so this placement does not count as passed." Titles: "Học kỳ đã qua, chưa có kết quả" / "Past term, no result".
  - Counts on the integrated branch: unit-be=1345 unit-fe=1467 e2e=383 browser=76. For reference, main has backend 1132 unit and 364 e2e, frontend 1246 unit and 68 browser.

## Open points kept as they are

None of them is decided here; each needs a person.

- An exempt transcript row counts as an attempt, like any other row.
- A course placed twice with an unrecorded past copy: the later copy is the one assumed passed, so a course that needs it and sits between the two copies gets `prerequisite_not_met`.
- A course the transcript already passed, or has in progress, in an earlier term and that is placed again in a past term is flagged, while the transcript row still satisfies prerequisites and coverage.

## Merge danger

- **Door:** one-way for what students see: plans with untaken courses left in past terms now show the flag and can show `prerequisite_not_met` further down, and their coverage drops. The contract gains one enum value in three places, nothing is removed. No migration.
- **Blast radius:** medium. Rule engine, plan issue panel and status strip, shared plan view, OpenAPI contract. If "over" started too early, students would see false flags in the weeks before grades are posted.

## Checklist

- [x] Every commit is signed (`git log --show-signature`)
- [ ] CI is green
- [x] I can explain every line in this diff without the AI that wrote it
- [ ] Discord task moved to **Doing** and tagged with this PR number

🤖 Generated with [Claude Code](https://claude.com/claude-code)
